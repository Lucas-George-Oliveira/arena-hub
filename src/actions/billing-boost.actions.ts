"use server";

import { revalidatePath } from "next/cache";
import { z, ZodError } from "zod";
import { BoostTargetType, UserRole } from "@/generated/prisma/client";
import { AuthError, requireRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { initiateBoostCheckout } from "@/services/feed-boost.service";
import {
  calculateRegistrationFeeBreakdown,
  confirmMockCheckoutPayment,
  registerTeamInChampionship,
} from "@/services/registration-billing.service";
import {
  createBoostCampaignSchema,
  type CreateBoostCampaignInput,
} from "@/validations/venue-boost.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

const registerTeamSchema = z.object({
  championshipId: z.string().trim().min(1, "Selecione um campeonato válido."),
  teamId: z.string().trim().min(1, "Selecione a equipe para inscrição."),
  notes: z
    .string()
    .trim()
    .max(300, "As observações devem ter no máximo 300 caracteres.")
    .nullable()
    .optional(),
  paymentMethod: z.enum(["PIX", "CREDIT_CARD"]).default("PIX"),
});

const confirmMockPaymentSchema = z.object({
  transactionId: z
    .string()
    .trim()
    .min(1, "Identificador da transação obrigatório."),
});

export type RegisterTeamInChampionshipInput = z.infer<
  typeof registerTeamSchema
>;
export type ConfirmMockPaymentInput = z.infer<typeof confirmMockPaymentSchema>;

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const path = issue.path.join(".") || "form";
      if (!fieldErrors[path]) {
        fieldErrors[path] = [];
      }
      fieldErrors[path].push(issue.message);
    }
    return {
      success: false,
      error: "Verifique os dados informados e tente novamente.",
      fieldErrors,
    };
  }

  if (error instanceof AuthError) {
    return {
      success: false,
      error: error.message,
    };
  }

  if (error instanceof Error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: false,
    error: "Erro inesperado ao processar transação financeira.",
  };
}

/**
 * Simula previamente o detalhamento da taxa da plataforma (split) para exibição
 * transparente no modal de inscrição ou contratação de Boost.
 */
export async function previewRegistrationFeeAction(
  championshipId: string
): Promise<
  ActionResult<{
    championshipId: string;
    grossAmountCents: number;
    platformFeeCents: number;
    netAmountCents: number;
    feePercent: number;
  }>
> {
  try {
    await requireUser({ mode: "throw" });

    const championship = await prisma.championship.findUnique({
      where: { id: championshipId },
      select: { id: true, registrationFeeCents: true },
    });

    if (!championship) {
      return {
        success: false,
        error: "Campeonato não encontrado.",
      };
    }

    const breakdown = await calculateRegistrationFeeBreakdown(
      championship.registrationFeeCents
    );

    return {
      success: true,
      data: {
        championshipId: championship.id,
        ...breakdown,
      },
    };
  } catch (error) {
    return handleActionError<{
      championshipId: string;
      grossAmountCents: number;
      platformFeeCents: number;
      netAmountCents: number;
      feePercent: number;
    }>(error);
  }
}

/**
 * Inscreve uma equipe em um campeonato aberto.
 * Retorna imediatamente a confirmação se o torneio for gratuito ou os dados
 * de checkout (Pix / Cartão) com cálculo automático da taxa de serviço.
 */
export async function registerTeamInChampionshipAction(
  rawInput: RegisterTeamInChampionshipInput
) {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = registerTeamSchema.parse(rawInput);

    const result = await registerTeamInChampionship({
      actor: {
        id: currentUser.id,
        fullName: currentUser.fullName,
        email: currentUser.email,
      },
      championshipId: input.championshipId,
      teamId: input.teamId,
      notes: input.notes ?? null,
      paymentMethod: input.paymentMethod,
    });

    revalidatePath(`/championships/${input.championshipId}`);
    revalidatePath(`/championships/${input.championshipId}/manage`);
    revalidatePath(`/teams/${input.teamId}`);

    return {
      success: true as const,
      data: result,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof registerTeamInChampionship>>
    >(error);
  }
}

/**
 * Inicia uma campanha de impulsionamento local (Boost) para um campeonato
 * (papel ORGANIZER) ou arena/quadra (papel VENUE_OWNER).
 */
export async function createBoostCampaignAction(
  rawInput: CreateBoostCampaignInput
) {
  try {
    const input = createBoostCampaignSchema.parse(rawInput);

    const requiredRole =
      input.targetType === "CHAMPIONSHIP"
        ? UserRole.ORGANIZER
        : UserRole.VENUE_OWNER;

    const currentUser = await requireRole(requiredRole, { mode: "throw" });

    const result = await initiateBoostCheckout({
      user: {
        id: currentUser.id,
        fullName: currentUser.fullName,
        email: currentUser.email,
        role: currentUser.role,
        roles: currentUser.roles,
      },
      targetType: input.targetType as BoostTargetType,
      championshipId: input.championshipId ?? null,
      venueId: input.venueId ?? null,
      durationDays: input.durationDays,
      paymentMethod: input.paymentMethod,
    });

    revalidatePath("/feed");
    if (input.championshipId) {
      revalidatePath(`/championships/${input.championshipId}`);
      revalidatePath(`/championships/${input.championshipId}/manage`);
    }
    if (input.venueId) {
      revalidatePath("/venues");
      revalidatePath(`/venues/${input.venueId}`);
    }

    return {
      success: true as const,
      data: result,
    };
  } catch (error) {
    return handleActionError<Awaited<ReturnType<typeof initiateBoostCheckout>>>(
      error
    );
  }
}

/**
 * Confirma o pagamento de um checkout em ambiente de desenvolvimento/homologação
 * quando PAYMENT_PROVIDER="mock", ativando a inscrição ou o Boost imediatamente.
 */
export async function confirmMockPaymentAction(
  rawInput: ConfirmMockPaymentInput
) {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = confirmMockPaymentSchema.parse(rawInput);

    const result = await confirmMockCheckoutPayment({
      transactionId: input.transactionId,
      actor: {
        id: currentUser.id,
        role: currentUser.role,
        roles: currentUser.roles,
      },
    });

    revalidatePath("/feed");
    revalidatePath("/championships");
    revalidatePath("/venues");
    revalidatePath("/explore");
    revalidatePath("/admin");

    return {
      success: true as const,
      data: result,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof confirmMockCheckoutPayment>>
    >(error);
  }
}

/**
 * Lista o histórico financeiro do usuário autenticado (pagamentos realizados
 * e repasses líquidos a receber como organizador de campeonatos).
 */
export async function getUserBillingHistoryAction() {
  try {
    const currentUser = await requireUser({ mode: "throw" });

    const [paymentsMade, payoutsReceived, activeBoosts] = await Promise.all([
      prisma.paymentTransaction.findMany({
        where: { payerId: currentUser.id },
        include: {
          registration: {
            include: {
              championship: { select: { id: true, name: true, slug: true } },
              team: { select: { id: true, name: true } },
            },
          },
          boostCampaign: {
            include: {
              championship: { select: { id: true, name: true } },
              venue: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.paymentTransaction.findMany({
        where: { recipientUserId: currentUser.id },
        include: {
          payer: {
            select: { id: true, fullName: true, username: true },
          },
          registration: {
            include: {
              championship: { select: { id: true, name: true } },
              team: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.boostCampaign.findMany({
        where: { userId: currentUser.id },
        include: {
          championship: { select: { id: true, name: true } },
          venue: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    return {
      success: true as const,
      data: {
        paymentsMade,
        payoutsReceived,
        activeBoosts,
      },
    };
  } catch (error) {
    return handleActionError<{
      paymentsMade: unknown[];
      payoutsReceived: unknown[];
      activeBoosts: unknown[];
    }>(error);
  }
}