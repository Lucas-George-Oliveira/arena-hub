"use server";

import { revalidatePath } from "next/cache";
import { z, ZodError } from "zod";
import {
  BadgeCategory,
  BoostStatus,
  BoostTargetType,
  ChampionshipStatus,
  EscrowStatus,
  FeedPostType,
  MatchStatus,
  SupportTicketStatus,
  TransactionStatus,
  TransactionType,
  UserRole,
  VerificationStatus,
  VerificationType,
} from "@/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth/rbac";
import { getPaymentProvider } from "@/lib/payments/payment-provider";
import { prisma } from "@/lib/prisma";
import { activateBoostCampaign } from "@/services/feed-boost.service";
import { settlePaymentTransactionStatus } from "@/services/registration-billing.service";
import {
  moderateSupportTicketSchema,
  resolveVerificationRequestSchema,
  type ModerateSupportTicketInput,
  type ResolveVerificationRequestInput,
} from "@/validations/verification-review.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

const moderateUserBanSchema = z.object({
  targetUserId: z.string().uuid("ID de usuário inválido."),
  isBanned: z.boolean(),
});

const verifyVenueSchema = z.object({
  venueId: z.string().trim().min(1, "ID da arena obrigatório."),
  isVerified: z.boolean(),
});

const moderateBoostCampaignSchema = z.object({
  boostCampaignId: z.string().trim().min(1, "ID da campanha obrigatório."),
  decision: z.enum(["APPROVE", "REJECT"]),
});

const updatePlatformConfigSchema = z.object({
  registrationFeePercent: z
    .number()
    .min(0, "O percentual não pode ser negativo.")
    .max(50, "O percentual máximo permitido é de 50%."),
  minRegistrationFeeCents: z
    .number()
    .int()
    .min(0, "A taxa mínima não pode ser negativa.")
    .max(100000),
  boostDailyPriceCents: z
    .number()
    .int()
    .min(100, "O valor diário mínimo do Boost é R$ 1,00 (100 centavos).")
    .max(500000),
});

const refundTransactionSchema = z.object({
  transactionId: z.string().trim().min(1, "ID da transação obrigatório."),
});

export type ModerateUserBanInput = z.infer<typeof moderateUserBanSchema>;
export type VerifyVenueInput = z.infer<typeof verifyVenueSchema>;
export type ModerateBoostCampaignInput = z.infer<
  typeof moderateBoostCampaignSchema
>;
export type UpdatePlatformConfigInput = z.infer<
  typeof updatePlatformConfigSchema
>;
export type RefundTransactionInput = z.infer<typeof refundTransactionSchema>;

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
    error: "Erro inesperado ao executar ação administrativa.",
  };
}

/**
 * Carrega os indicadores consolidados de engajamento, operação e receita
 * para o painel do Super Admin.
 */
export async function getAdminDashboardMetricsAction() {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });

    const [
      totalUsers,
      bannedUsers,
      totalTeams,
      totalVenues,
      unverifiedVenues,
      activeChampionships,
      finishedMatches,
      paidTransactionsAgg,
      registrationFeesAgg,
      boostRevenueAgg,
      activeBoostsCount,
      platformConfig,
      recentTransactions,
      boostCampaigns,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isBanned: true } }),
      prisma.team.count(),
      prisma.venue.count(),
      prisma.venue.count({ where: { isVerified: false } }),
      prisma.championship.count({
        where: {
          status: {
            in: [
              ChampionshipStatus.OPEN_REGISTRATION,
              ChampionshipStatus.IN_PROGRESS,
            ],
          },
        },
      }),
      prisma.match.count({
        where: { status: MatchStatus.FINISHED },
      }),
      prisma.paymentTransaction.aggregate({
        where: { status: TransactionStatus.PAID },
        _sum: {
          grossAmountCents: true,
          platformFeeCents: true,
          netAmountCents: true,
        },
        _count: { id: true },
      }),
      prisma.paymentTransaction.aggregate({
        where: {
          status: TransactionStatus.PAID,
          type: TransactionType.CHAMPIONSHIP_REGISTRATION,
        },
        _sum: {
          grossAmountCents: true,
          platformFeeCents: true,
        },
        _count: { id: true },
      }),
      prisma.paymentTransaction.aggregate({
        where: {
          status: TransactionStatus.PAID,
          type: TransactionType.BOOST_CAMPAIGN,
        },
        _sum: {
          grossAmountCents: true,
        },
        _count: { id: true },
      }),
      prisma.boostCampaign.count({
        where: {
          status: BoostStatus.ACTIVE,
          endsAt: { gt: new Date() },
        },
      }),
      prisma.platformConfig.upsert({
        where: { id: "global" },
        update: {},
        create: {
          id: "global",
          registrationFeePercent: 8.0,
          minRegistrationFeeCents: 200,
          boostDailyPriceCents: 1990,
        },
      }),
      prisma.paymentTransaction.findMany({
        include: {
          payer: {
            select: { id: true, fullName: true, username: true, email: true },
          },
          recipientUser: {
            select: { id: true, fullName: true, username: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.boostCampaign.findMany({
        include: {
          user: {
            select: { id: true, fullName: true, username: true },
          },
          championship: {
            select: { id: true, name: true, city: true, state: true },
          },
          venue: {
            select: { id: true, name: true, city: true, state: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return {
      success: true as const,
      data: {
        engagement: {
          totalUsers,
          bannedUsers,
          totalTeams,
          totalVenues,
          unverifiedVenues,
          activeChampionships,
          finishedMatches,
          activeBoostsCount,
        },
        financials: {
          totalPaidTransactions: paidTransactionsAgg._count.id,
          grossVolumeCents: paidTransactionsAgg._sum.grossAmountCents ?? 0,
          totalPlatformRevenueCents:
            paidTransactionsAgg._sum.platformFeeCents ?? 0,
          organizerPayoutsCents: paidTransactionsAgg._sum.netAmountCents ?? 0,
          registrationFeesRevenueCents:
            registrationFeesAgg._sum.platformFeeCents ?? 0,
          boostsRevenueCents: boostRevenueAgg._sum.grossAmountCents ?? 0,
        },
        platformConfig,
        recentTransactions,
        boostCampaigns,
      },
    };
  } catch (error) {
    return handleActionError<unknown>(error);
  }
}

/**
 * Suspende (bane) ou reativa a conta de um usuário da plataforma.
 */
export async function moderateUserBanAction(
  rawInput: ModerateUserBanInput
): Promise<ActionResult<{ userId: string; isBanned: boolean }>> {
  try {
    const adminUser = await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = moderateUserBanSchema.parse(rawInput);

    if (input.targetUserId === adminUser.id) {
      return {
        success: false,
        error: "Você não pode suspender a sua própria conta administrativa.",
      };
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true, role: true },
    });

    if (!targetUser) {
      return {
        success: false,
        error: "Usuário não encontrado.",
      };
    }

    const updated = await prisma.user.update({
      where: { id: targetUser.id },
      data: { isBanned: input.isBanned },
      select: { id: true, isBanned: true },
    });

    revalidatePath("/admin");
    revalidatePath("/rankings");
    revalidatePath(`/profile/${targetUser.id}`);

    return {
      success: true,
      data: {
        userId: updated.id,
        isBanned: updated.isBanned,
      },
    };
  } catch (error) {
    return handleActionError<{ userId: string; isBanned: boolean }>(error);
  }
}

/**
 * Concede ou revoga o selo de verificação oficial de uma arena/local de jogos.
 */
export async function verifyVenueAction(
  rawInput: VerifyVenueInput
): Promise<ActionResult<{ venueId: string; isVerified: boolean }>> {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = verifyVenueSchema.parse(rawInput);

    const updated = await prisma.venue.update({
      where: { id: input.venueId },
      data: { isVerified: input.isVerified },
      select: { id: true, isVerified: true },
    });

    revalidatePath("/admin");
    revalidatePath("/venues");
    revalidatePath(`/venues/${updated.id}`);

    return {
      success: true,
      data: {
        venueId: updated.id,
        isVerified: updated.isVerified,
      },
    };
  } catch (error) {
    return handleActionError<{ venueId: string; isVerified: boolean }>(error);
  }
}

/**
 * Aprova/ativa manualmente ou rejeita/revoga uma campanha de Boost.
 */
export async function moderateBoostCampaignAction(
  rawInput: ModerateBoostCampaignInput
): Promise<ActionResult<{ boostCampaignId: string; status: BoostStatus }>> {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = moderateBoostCampaignSchema.parse(rawInput);

    const campaign = await prisma.boostCampaign.findUnique({
      where: { id: input.boostCampaignId },
    });

    if (!campaign) {
      return {
        success: false,
        error: "Campanha de Boost não encontrada.",
      };
    }

    if (input.decision === "APPROVE") {
      const activated = await prisma.$transaction(async (tx) =>
        activateBoostCampaign(campaign.id, tx)
      );

      revalidatePath("/admin");
      revalidatePath("/feed");
      revalidatePath("/championships");
      revalidatePath("/venues");

      return {
        success: true,
        data: {
          boostCampaignId: activated.id,
          status: activated.status,
        },
      };
    }

    // Rejeição ou revogação administrativa do destaque
    await prisma.$transaction(async (tx) => {
      await tx.boostCampaign.update({
        where: { id: campaign.id },
        data: {
          status: BoostStatus.REJECTED_BY_ADMIN,
          endsAt: new Date(),
        },
      });

      if (
        campaign.targetType === BoostTargetType.CHAMPIONSHIP &&
        campaign.championshipId
      ) {
        await tx.championship.update({
          where: { id: campaign.championshipId },
          data: {
            isBoosted: false,
            boostedUntil: null,
          },
        });

        await tx.feedPost.updateMany({
          where: { championshipId: campaign.championshipId },
          data: {
            isPinnedBoost: false,
            boostedUntil: null,
          },
        });
      }

      if (campaign.targetType === BoostTargetType.VENUE && campaign.venueId) {
        await tx.venue.update({
          where: { id: campaign.venueId },
          data: {
            isBoosted: false,
            boostedUntil: null,
          },
        });

        await tx.feedPost.updateMany({
          where: { venueId: campaign.venueId },
          data: {
            isPinnedBoost: false,
            boostedUntil: null,
          },
        });
      }
    });

    revalidatePath("/admin");
    revalidatePath("/feed");
    revalidatePath("/championships");
    revalidatePath("/venues");

    return {
      success: true,
      data: {
        boostCampaignId: campaign.id,
        status: BoostStatus.REJECTED_BY_ADMIN,
      },
    };
  } catch (error) {
    return handleActionError<{ boostCampaignId: string; status: BoostStatus }>(
      error
    );
  }
}

/**
 * Atualiza os parâmetros globais de monetização da plataforma:
 * percentual de taxa sobre inscrições, taxa mínima fixa e preço diário do Boost.
 */
export async function updatePlatformConfigAction(
  rawInput: UpdatePlatformConfigInput
) {
  try {
    const adminUser = await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = updatePlatformConfigSchema.parse(rawInput);

    const updatedConfig = await prisma.platformConfig.upsert({
      where: { id: "global" },
      update: {
        registrationFeePercent: input.registrationFeePercent,
        minRegistrationFeeCents: input.minRegistrationFeeCents,
        boostDailyPriceCents: input.boostDailyPriceCents,
        updatedByAdminId: adminUser.id,
      },
      create: {
        id: "global",
        registrationFeePercent: input.registrationFeePercent,
        minRegistrationFeeCents: input.minRegistrationFeeCents,
        boostDailyPriceCents: input.boostDailyPriceCents,
        updatedByAdminId: adminUser.id,
      },
    });

    revalidatePath("/admin");
    revalidatePath("/championships");
    revalidatePath("/venues");

    return {
      success: true as const,
      data: {
        ...updatedConfig,
        registrationFeePercent: Number(updatedConfig.registrationFeePercent),
      },
    };
  } catch (error) {
    return handleActionError<{
      id: string;
      registrationFeePercent: number;
      minRegistrationFeeCents: number;
      boostDailyPriceCents: number;
      updatedByAdminId: string | null;
      updatedAt: Date;
    }>(error);
  }
}

/**
 * Estorna uma transação paga junto ao provedor de pagamentos e atualiza
 * automaticamente o status da inscrição ou campanha de Boost vinculada.
 */
export async function refundTransactionAction(
  rawInput: RefundTransactionInput
) {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = refundTransactionSchema.parse(rawInput);

    const transaction = await prisma.paymentTransaction.findUnique({
      where: { id: input.transactionId },
      select: {
        id: true,
        status: true,
        providerTxId: true,
      },
    });

    if (!transaction) {
      return {
        success: false,
        error: "Transação não encontrada.",
      };
    }

    if (transaction.status !== TransactionStatus.PAID) {
      return {
        success: false,
        error: "Somente transações com status PAID podem ser estornadas.",
      };
    }

    if (transaction.providerTxId) {
      const provider = getPaymentProvider();
      await provider.refundTransaction(transaction.providerTxId);
    }

    const settled = await settlePaymentTransactionStatus({
      transactionId: transaction.id,
      targetStatus: TransactionStatus.REFUNDED,
    });

    revalidatePath("/admin");
    revalidatePath("/championships");
    revalidatePath("/venues");
    revalidatePath("/feed");

    return {
      success: true as const,
      data: settled,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof settlePaymentTransactionStatus>>
    >(error);
  }
}

export async function releaseEscrowTransactionAction(transactionId: string) {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });

    const txRecord = await prisma.paymentTransaction.findUnique({
      where: { id: transactionId },
      select: { id: true, status: true, escrowStatus: true },
    });

    if (!txRecord || txRecord.status !== TransactionStatus.PAID) {
      return {
        success: false as const,
        error: "Apenas transações pagas podem ter custódia liberada.",
      };
    }

    if (
      txRecord.escrowStatus !== EscrowStatus.HELD_IN_ESCROW &&
      txRecord.escrowStatus !== EscrowStatus.DISPUTED
    ) {
      return {
        success: false as const,
        error: "Esta transação não possui saldo retido em custódia.",
      };
    }

    await prisma.paymentTransaction.update({
      where: { id: txRecord.id },
      data: {
        escrowStatus: EscrowStatus.RELEASED,
        releasedAt: new Date(),
      },
    });

    revalidatePath("/admin");
    revalidatePath("/championships");
    return { success: true as const, data: { released: true } };
  } catch (error) {
    return handleActionError<{ released: boolean }>(error);
  }
}

export async function resolveVerificationRequestAction(
  rawInput: ResolveVerificationRequestInput
) {
  try {
    const adminUser = await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = resolveVerificationRequestSchema.parse(rawInput);

    const request = await prisma.verificationRequest.findUnique({
      where: { id: input.requestId },
      include: {
        user: {
          select: { id: true, role: true, roles: true },
        },
      },
    });

    if (!request) {
      return {
        success: false as const,
        error: "Solicitação de credenciamento não encontrada.",
      };
    }

    if (request.status !== VerificationStatus.PENDING) {
      return {
        success: false as const,
        error: "Esta solicitação já foi analisada anteriormente.",
      };
    }

    if (input.decision === "REJECT" && !input.rejectionReason?.trim()) {
      return {
        success: false as const,
        error: "Informe o motivo da recusa para orientar o usuário.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.verificationRequest.update({
        where: { id: request.id },
        data: {
          status:
            input.decision === "APPROVE"
              ? VerificationStatus.APPROVED
              : VerificationStatus.REJECTED,
          rejectionReason:
            input.decision === "REJECT"
              ? (input.rejectionReason?.trim() ?? null)
              : null,
          reviewedByAdminId: adminUser.id,
          reviewedAt: new Date(),
        },
      });

      if (input.decision === "APPROVE") {
        const grantedRole =
          request.type === VerificationType.ORGANIZER
            ? UserRole.ORGANIZER
            : UserRole.VENUE_OWNER;
        const nextRoles = Array.from(
          new Set<UserRole>([request.user.role, ...request.user.roles, grantedRole])
        );

        await tx.user.update({
          where: { id: request.userId },
          data: {
            roles: nextRoles,
            ...(request.type === VerificationType.ORGANIZER
              ? { isVerifiedOrganizer: true }
              : {}),
          },
        });
      }
    });

    revalidatePath("/admin");
    revalidatePath(`/profile/${request.userId}`);
    revalidatePath("/championships");
    revalidatePath("/venues");

    return {
      success: true as const,
      data: { decision: input.decision },
    };
  } catch (error) {
    return handleActionError<{ decision: string }>(error);
  }
}

export async function moderateSupportTicketAction(
  rawInput: ModerateSupportTicketInput
) {
  try {
    const adminUser = await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = moderateSupportTicketSchema.parse(rawInput);

    const existing = await prisma.supportTicket.findUnique({
      where: { id: input.ticketId },
      select: { id: true, userId: true },
    });

    if (!existing) {
      return { success: false as const, error: "Chamado não encontrado." };
    }

    const isDone =
      input.status === SupportTicketStatus.RESOLVED ||
      input.status === SupportTicketStatus.CLOSED;

    await prisma.supportTicket.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        adminResponse: input.adminResponse,
        resolvedByAdminId: isDone ? adminUser.id : null,
        resolvedAt: isDone ? new Date() : null,
      },
    });

    revalidatePath("/admin");
    revalidatePath("/support");

    return { success: true as const, data: { updated: true } };
  } catch (error) {
    return handleActionError<{ updated: boolean }>(error);
  }
}

const resolveFederationVerificationSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
  rejectionReason: z.string().trim().max(500).optional().nullable(),
});

export async function resolveFederationVerificationAction(
  rawInput: z.infer<typeof resolveFederationVerificationSchema>
) {
  try {
    const adminUser = await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = resolveFederationVerificationSchema.parse(rawInput);

    const req = await prisma.federationVerificationRequest.findUnique({
      where: { id: input.requestId },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            city: true,
            state: true,
          },
        },
      },
    });

    if (!req) {
      return {
        success: false as const,
        error: "Solicitação de atleta federado não encontrada.",
      };
    }

    if (req.status !== VerificationStatus.PENDING) {
      return {
        success: false as const,
        error: "Esta solicitação já foi analisada anteriormente.",
      };
    }

    if (input.decision === "REJECT" && !input.rejectionReason?.trim()) {
      return {
        success: false as const,
        error: "Informe o motivo da recusa.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.federationVerificationRequest.update({
        where: { id: req.id },
        data: {
          status:
            input.decision === "APPROVE"
              ? VerificationStatus.APPROVED
              : VerificationStatus.REJECTED,
          rejectionReason:
            input.decision === "REJECT"
              ? (input.rejectionReason?.trim() ?? null)
              : null,
          reviewedById: adminUser.id,
          reviewedAt: new Date(),
        },
      });

      if (input.decision === "APPROVE") {
        await tx.user.update({
          where: { id: req.userId },
          data: {
            isFederated: true,
            federationName: req.federationName,
            federationCode: req.federationCode,
          },
        });

        const federatedBadge = await tx.badge.upsert({
          where: { slug: "atleta-federado" },
          update: {},
          create: {
            slug: "atleta-federado",
            name: "Atleta Federado",
            description:
              "Atleta com registro oficial verificado pela administração junto à entidade esportiva.",
            iconUrl: "/placeholders/badges/federated.svg",
            category: BadgeCategory.MILESTONE,
            criteriaType: "FEDERATED_VERIFIED",
            criteriaThreshold: 1,
          },
        });

        const alreadyHasBadge = await tx.userBadge.findFirst({
          where: {
            userId: req.userId,
            badgeId: federatedBadge.id,
          },
          select: { id: true },
        });

        if (!alreadyHasBadge) {
          await tx.userBadge.create({
            data: {
              userId: req.userId,
              badgeId: federatedBadge.id,
            },
          });

          await tx.feedPost.create({
            data: {
              authorId: req.userId,
              type: FeedPostType.BADGE_EARNED,
              title: `${req.user.fullName} recebeu o selo oficial "Atleta Federado"!`,
              content: `Registro confirmado em ${req.federationName} (${req.federationCode}).`,
              city: req.user.city,
              state: req.user.state,
              sportId: req.sportId,
              badgeId: federatedBadge.id,
            },
          });
        }
      }
    });

    revalidatePath("/admin");
    revalidatePath(`/profile/${req.userId}`);
    revalidatePath("/teams");
    revalidatePath("/feed");

    return {
      success: true as const,
      data: { decision: input.decision },
    };
  } catch (error) {
    return handleActionError<{ decision: string }>(error);
  }
}

export async function adminDeleteFeedPostAction(postId: string) {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });

    await prisma.feedPost.delete({
      where: { id: postId },
    });

    revalidatePath("/admin");
    revalidatePath("/feed");
    return { success: true as const, data: { deleted: true } };
  } catch (error) {
    return handleActionError<{ deleted: boolean }>(error);
  }
}

const BADGE_CRITERIA_TYPES = [
  "MATCHES_PLAYED",
  "WINS_TOTAL",
  "FRIENDLIES_PLAYED",
  "GOALS_OR_POINTS_TOTAL",
  "ASSISTS_TOTAL",
  "SAVES_OR_BLOCKS_TOTAL",
  "MVP_COUNT",
  "CHAMPIONSHIP_TITLE",
] as const;

const createBadgeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Informe o nome da conquista (mínimo 3 caracteres).")
    .max(80, "Nome muito longo."),
  description: z
    .string()
    .trim()
    .min(5, "Informe uma descrição para a conquista.")
    .max(300, "Descrição muito longa."),
  category: z.nativeEnum(BadgeCategory),
  sportId: z.string().trim().optional().nullable(),
  criteriaType: z.enum(BADGE_CRITERIA_TYPES),
  criteriaThreshold: z
    .number()
    .int()
    .min(1, "A meta numérica mínima é 1.")
    .max(10000),
  iconUrl: z
    .string()
    .trim()
    .min(1, "Informe ou envie um ícone para a badge.")
    .max(500),
});

function slugifyBadge(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "conquista"
  );
}

export async function createBadgeAction(
  rawInput: z.infer<typeof createBadgeSchema>
) {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });
    const input = createBadgeSchema.parse(rawInput);

    const baseSlug = slugifyBadge(input.name);
    let slug = baseSlug;
    let suffix = 2;
    while (await prisma.badge.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const created = await prisma.badge.create({
      data: {
        slug,
        name: input.name,
        description: input.description,
        category: input.category,
        sportId: input.sportId?.trim() || null,
        criteriaType: input.criteriaType,
        criteriaThreshold: input.criteriaThreshold,
        iconUrl: input.iconUrl,
      },
      select: { id: true, slug: true },
    });

    revalidatePath("/admin");
    revalidatePath("/profile");

    return {
      success: true as const,
      data: created,
    };
  } catch (error) {
    return handleActionError<{ id: string; slug: string }>(error);
  }
}

export async function deleteBadgeAction(badgeId: string) {
  try {
    await requireRole(UserRole.ADMIN, {
      mode: "throw",
      allowAdminOverride: false,
    });

    await prisma.badge.delete({
      where: { id: badgeId },
    });

    revalidatePath("/admin");
    revalidatePath("/profile");
    revalidatePath("/feed");

    return { success: true as const, data: { deleted: true } };
  } catch (error) {
    return handleActionError<{ deleted: boolean }>(error);
  }
}