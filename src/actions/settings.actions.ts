"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { ChampionshipStatus, EscrowStatus } from "@/generated/prisma/client";
import { AuthError, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  updatePrivacySettingsSchema,
  type UpdatePrivacySettingsInput,
} from "@/validations/settings.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    return {
      success: false,
      error: error.issues[0]?.message ?? "Configurações inválidas.",
    };
  }
  if (error instanceof AuthError) {
    return { success: false, error: error.message };
  }
  if (error instanceof Error) {
    return { success: false, error: error.message };
  }
  return { success: false, error: "Erro inesperado ao salvar configurações." };
}

export async function updatePrivacySettingsAction(
  rawInput: UpdatePrivacySettingsInput
): Promise<ActionResult<{ updated: boolean }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const input = updatePrivacySettingsSchema.parse(rawInput);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        profileVisibility: input.profileVisibility,
        allowMessagesFrom: input.allowMessagesFrom,
        showStatsPublicly: input.showStatsPublicly,
      },
    });

    revalidatePath("/settings");
    revalidatePath(`/profile/${user.id}`);
    revalidatePath("/users");

    return { success: true, data: { updated: true } };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function exportPersonalDataAction(): Promise<
  ActionResult<string>
> {
  try {
    const user = await requireUser({ mode: "throw" });

    const [profile, messages, payments, tickets, verifications] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: user.id },
          include: {
            sportProfiles: { include: { sport: { select: { name: true } } } },
            teamMemberships: {
              include: { team: { select: { id: true, name: true } } },
            },
            badges: { include: { badge: { select: { name: true } } } },
          },
        }),
        prisma.directMessage.findMany({
          where: { OR: [{ senderId: user.id }, { receiverId: user.id }] },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
        prisma.paymentTransaction.findMany({
          where: { OR: [{ payerId: user.id }, { recipientUserId: user.id }] },
          orderBy: { createdAt: "desc" },
        }),
        prisma.supportTicket.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
        }),
        prisma.verificationRequest.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
        }),
      ]);

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      lgpdNotice:
        "Exportação fornecida conforme Art. 18 da Lei nº 13.709/2018 (LGPD).",
      profile,
      directMessages: messages,
      payments,
      supportTickets: tickets,
      verificationRequests: verifications,
    };

    return {
      success: true,
      data: JSON.stringify(exportPayload, null, 2),
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function deleteOwnAccountAction(): Promise<
  ActionResult<{ anonymized: boolean }>
> {
  try {
    const user = await requireUser({ mode: "throw" });

    const [activeChamps, pendingEscrow] = await Promise.all([
      prisma.championship.count({
        where: {
          organizerId: user.id,
          status: {
            in: [
              ChampionshipStatus.OPEN_REGISTRATION,
              ChampionshipStatus.IN_PROGRESS,
            ],
          },
        },
      }),
      prisma.paymentTransaction.count({
        where: {
          OR: [{ payerId: user.id }, { recipientUserId: user.id }],
          escrowStatus: {
            in: [EscrowStatus.HELD_IN_ESCROW, EscrowStatus.DISPUTED],
          },
        },
      }),
    ]);

    if (activeChamps > 0) {
      return {
        success: false,
        error:
          "Você possui campeonatos abertos ou em andamento como organizador. Conclua ou cancele os torneios antes de encerrar sua conta.",
      };
    }

    if (pendingEscrow > 0) {
      return {
        success: false,
        error:
          "Existem pagamentos em custódia ou em disputa vinculados à sua conta. Aguarde a conclusão ou liberação antes da exclusão.",
      };
    }

    const anonymizedSuffix = user.id.slice(0, 8);

    await prisma.$transaction(async (tx) => {
      await tx.friendship.deleteMany({
        where: {
          OR: [{ requesterId: user.id }, { addresseeId: user.id }],
        },
      });
      await tx.directMessage.deleteMany({
        where: {
          OR: [{ senderId: user.id }, { receiverId: user.id }],
        },
      });
      await tx.feedPost.deleteMany({
        where: { authorId: user.id },
      });

      await tx.user.update({
        where: { id: user.id },
        data: {
          fullName: "Usuário Removido (LGPD)",
          username: `removido_${anonymizedSuffix}`,
          email: `removido_${user.id}@anonimizado.local`,
          bio: null,
          avatarUrl: null,
          isBanned: true,
        },
      });
    });

    try {
      const supabaseAdmin = createSupabaseAdminClient();
      await supabaseAdmin.auth.admin.deleteUser(user.id);
    } catch {
      // Se service role não estiver disponível em dev, o registro já foi anonimizado e bloqueado no Prisma
    }

    return { success: true, data: { anonymized: true } };
  } catch (error) {
    return handleActionError(error);
  }
}
