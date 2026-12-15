import {
  BoostStatus,
  ChampionshipStatus,
  EscrowStatus,
  Prisma,
  RegistrationStatus,
  TeamMemberStatus,
  TransactionStatus,
  TransactionType,
  UserRole,
} from "@/generated/prisma/client";
import { AuthError, hasRole } from "@/lib/auth/rbac";
import {
  getPaymentProvider,
  type PaymentMethod,
} from "@/lib/payments/payment-provider";
import { prisma } from "@/lib/prisma";
import { assertTeamChampionshipGeographicEligibility } from "@/services/championship.service";
import { activateBoostCampaign } from "@/services/feed-boost.service";
import {
  assertTeamManager,
  assertTeamMembersNoChampionshipConflict,
} from "@/services/matchmaking.service";

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface FeeBreakdown {
  grossAmountCents: number;
  platformFeeCents: number;
  netAmountCents: number;
  feePercent: number;
}

/**
 * Calcula o detalhamento financeiro (valor bruto, taxa retida pela plataforma
 * e repasse líquido ao organizador) com base nas configurações globais vigentes.
 */
export async function calculateRegistrationFeeBreakdown(
  grossAmountCents: number,
  db: DbClient = prisma
): Promise<FeeBreakdown> {
  if (grossAmountCents <= 0) {
    return {
      grossAmountCents: 0,
      platformFeeCents: 0,
      netAmountCents: 0,
      feePercent: 0,
    };
  }

  const config = await db.platformConfig.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      registrationFeePercent: 8.0,
      minRegistrationFeeCents: 200,
      boostDailyPriceCents: 1990,
    },
  });

  const feePercent = Number(config.registrationFeePercent);
  const percentageFeeCents = Math.round((grossAmountCents * feePercent) / 100);
  const rawPlatformFee = Math.max(
    percentageFeeCents,
    config.minRegistrationFeeCents
  );

  const platformFeeCents = Math.min(grossAmountCents, rawPlatformFee);
  const netAmountCents = Math.max(0, grossAmountCents - platformFeeCents);

  return {
    grossAmountCents,
    platformFeeCents,
    netAmountCents,
    feePercent,
  };
}

/**
 * Inscreve uma equipe em um campeonato aberto.
 * - Se o torneio for gratuito: cria a inscrição diretamente como PENDING_APPROVAL.
 * - Se houver taxa de inscrição: calcula o split da plataforma, gera a transação
 *   e retorna os dados de checkout (Pix / Cartão) para pagamento.
 */
export async function registerTeamInChampionship(params: {
  actor: {
    id: string;
    fullName: string;
    email: string;
  };
  championshipId: string;
  teamId: string;
  notes?: string | null;
  paymentMethod?: PaymentMethod;
}) {
  const {
    actor,
    championshipId,
    teamId,
    notes,
    paymentMethod = "PIX",
  } = params;

  const team = await assertTeamManager(teamId, actor.id);

  const [championship, activeMembersCount, existingRegistration, occupiedSlots] =
    await Promise.all([
      prisma.championship.findUnique({
        where: { id: championshipId },
        include: {
          sport: { select: { id: true, name: true, teamSizeMin: true } },
        },
      }),
      prisma.teamMember.count({
        where: {
          teamId: team.id,
          status: TeamMemberStatus.ACTIVE,
        },
      }),
      prisma.championshipRegistration.findUnique({
        where: {
          championshipId_teamId: {
            championshipId,
            teamId: team.id,
          },
        },
      }),
      prisma.championshipRegistration.count({
        where: {
          championshipId,
          status: {
            in: [
              RegistrationStatus.APPROVED,
              RegistrationStatus.PENDING_APPROVAL,
              RegistrationStatus.PENDING_PAYMENT,
            ],
          },
        },
      }),
    ]);

  if (!championship) {
    throw new Error("Campeonato não encontrado.");
  }

  if (championship.status !== ChampionshipStatus.OPEN_REGISTRATION) {
    throw new Error(
      "As inscrições para este campeonato não estão abertas no momento."
    );
  }

  if (new Date() > championship.registrationDeadline) {
    throw new Error(
      "O prazo limite para inscrições neste campeonato já foi encerrado."
    );
  }

  if (team.sportId !== championship.sportId) {
    throw new Error(
      `Esta equipe pertence a outra modalidade. O campeonato exige equipes de ${championship.sport.name}.`
    );
  }

  assertTeamChampionshipGeographicEligibility(team, championship);

  await assertTeamMembersNoChampionshipConflict(team.id, championship.id);

  if (activeMembersCount < 1) {
    throw new Error(
      "A equipe precisa ter pelo menos 1 atleta ativo no elenco para realizar inscrição."
    );
  }

  if (existingRegistration) {
    if (
      existingRegistration.status === RegistrationStatus.APPROVED ||
      existingRegistration.status === RegistrationStatus.PENDING_APPROVAL ||
      existingRegistration.status === RegistrationStatus.PENDING_PAYMENT
    ) {
      throw new Error(
        "Esta equipe já possui uma inscrição ativa ou pendente neste campeonato."
      );
    }
  }

  if (occupiedSlots >= championship.maxTeams) {
    throw new Error(
      `Todas as ${championship.maxTeams} vagas deste campeonato já estão preenchidas ou reservadas.`
    );
  }

  // Caso 1: Torneio gratuito
  if (championship.registrationFeeCents <= 0) {
    const registration = existingRegistration
      ? await prisma.championshipRegistration.update({
          where: { id: existingRegistration.id },
          data: {
            registeredByUserId: actor.id,
            status: RegistrationStatus.PENDING_APPROVAL,
            paymentTransactionId: null,
            notes: notes ?? null,
          },
        })
      : await prisma.championshipRegistration.create({
          data: {
            championshipId: championship.id,
            teamId: team.id,
            registeredByUserId: actor.id,
            status: RegistrationStatus.PENDING_APPROVAL,
            notes: notes ?? null,
          },
        });

    return {
      registration,
      requiresPayment: false,
      feeBreakdown: {
        grossAmountCents: 0,
        platformFeeCents: 0,
        netAmountCents: 0,
        feePercent: 0,
      },
      transaction: null,
      checkout: null,
    };
  }

  // Caso 2: Torneio pago com retenção automática de taxa da plataforma
  const feeBreakdown = await calculateRegistrationFeeBreakdown(
    championship.registrationFeeCents
  );

  const { registration, transaction } = await prisma.$transaction(async (tx) => {
    const createdTx = await tx.paymentTransaction.create({
      data: {
        payerId: actor.id,
        recipientUserId: championship.organizerId,
        championshipId: championship.id,
        type: TransactionType.CHAMPIONSHIP_REGISTRATION,
        status: TransactionStatus.PENDING,
        escrowStatus: EscrowStatus.NONE,
        provider: process.env.PAYMENT_PROVIDER ?? "mock",
        grossAmountCents: feeBreakdown.grossAmountCents,
        platformFeeCents: feeBreakdown.platformFeeCents,
        netAmountCents: feeBreakdown.netAmountCents,
        metadata: {
          championshipId: championship.id,
          teamId: team.id,
          feePercent: feeBreakdown.feePercent,
        },
      },
    });

    const savedRegistration = existingRegistration
      ? await tx.championshipRegistration.update({
          where: { id: existingRegistration.id },
          data: {
            registeredByUserId: actor.id,
            status: RegistrationStatus.PENDING_PAYMENT,
            paymentTransactionId: createdTx.id,
            notes: notes ?? null,
          },
        })
      : await tx.championshipRegistration.create({
          data: {
            championshipId: championship.id,
            teamId: team.id,
            registeredByUserId: actor.id,
            status: RegistrationStatus.PENDING_PAYMENT,
            paymentTransactionId: createdTx.id,
            notes: notes ?? null,
          },
        });

    return {
      registration: savedRegistration,
      transaction: createdTx,
    };
  });

  const provider = getPaymentProvider();
  const checkout = await provider.createCheckout({
    internalTransactionId: transaction.id,
    category: "CHAMPIONSHIP_REGISTRATION",
    description: `Inscrição: ${team.name} — ${championship.name}`,
    grossAmountCents: feeBreakdown.grossAmountCents,
    platformFeeCents: feeBreakdown.platformFeeCents,
    netAmountCents: feeBreakdown.netAmountCents,
    paymentMethod,
    payer: {
      userId: actor.id,
      fullName: actor.fullName,
      email: actor.email,
    },
    metadata: {
      championshipId: championship.id,
      teamId: team.id,
      registrationId: registration.id,
    },
  });

  const updatedTransaction = await prisma.paymentTransaction.update({
    where: { id: transaction.id },
    data: {
      provider: checkout.provider,
      providerTxId: checkout.providerTxId,
      checkoutUrl: checkout.checkoutUrl,
      pixCopyPaste: checkout.pixCopyPaste,
    },
  });

  return {
    registration,
    requiresPayment: true,
    feeBreakdown,
    transaction: updatedTransaction,
    checkout,
  };
}

/**
 * Aplica de forma idempotente a mudança de status de uma transação financeira
 * (utilizado tanto pelo receptor de webhooks quanto pela confirmação sandbox).
 */
export async function settlePaymentTransactionStatus(params: {
  transactionId: string;
  targetStatus: TransactionStatus;
  paidAt?: Date;
}) {
  const { transactionId, targetStatus, paidAt } = params;

  return prisma.$transaction(async (tx) => {
    const transaction = await tx.paymentTransaction.findUnique({
      where: { id: transactionId },
      include: {
        registration: true,
        boostCampaign: true,
      },
    });

    if (!transaction) {
      throw new Error("Transação financeira não encontrada.");
    }

    // Idempotência: se o estado final já foi processado anteriormente, retorna sem efeitos colaterais
    if (transaction.status === targetStatus) {
      return {
        transaction,
        alreadyProcessed: true,
      };
    }

    const nextEscrowStatus =
      transaction.type === TransactionType.CHAMPIONSHIP_REGISTRATION
        ? targetStatus === TransactionStatus.PAID
          ? EscrowStatus.HELD_IN_ESCROW
          : targetStatus === TransactionStatus.REFUNDED
            ? EscrowStatus.REFUNDED
            : transaction.escrowStatus
        : transaction.escrowStatus;

    const updatedTx = await tx.paymentTransaction.update({
      where: { id: transaction.id },
      data: {
        status: targetStatus,
        escrowStatus: nextEscrowStatus,
        paidAt:
          targetStatus === TransactionStatus.PAID
            ? (paidAt ?? new Date())
            : transaction.paidAt,
      },
    });

    if (transaction.type === TransactionType.CHAMPIONSHIP_REGISTRATION) {
      const registration = transaction.registration;

      if (registration) {
        if (targetStatus === TransactionStatus.PAID) {
          if (registration.status === RegistrationStatus.PENDING_PAYMENT) {
            await tx.championshipRegistration.update({
              where: { id: registration.id },
              data: {
                status: RegistrationStatus.PENDING_APPROVAL,
              },
            });
          }
        } else if (
          targetStatus === TransactionStatus.FAILED ||
          targetStatus === TransactionStatus.REFUNDED
        ) {
          await tx.championshipRegistration.update({
            where: { id: registration.id },
            data: {
              status: RegistrationStatus.CANCELLED,
              notes:
                targetStatus === TransactionStatus.REFUNDED
                  ? "Inscrição cancelada automaticamente após estorno do pagamento."
                  : "Inscrição cancelada por falha na confirmação do pagamento.",
            },
          });
        }
      }
    } else if (transaction.type === TransactionType.BOOST_CAMPAIGN) {
      const campaign = transaction.boostCampaign;

      if (campaign) {
        if (targetStatus === TransactionStatus.PAID) {
          await activateBoostCampaign(campaign.id, tx);
        } else if (
          targetStatus === TransactionStatus.FAILED ||
          targetStatus === TransactionStatus.REFUNDED
        ) {
          await tx.boostCampaign.update({
            where: { id: campaign.id },
            data: {
              status: BoostStatus.EXPIRED,
            },
          });

          if (campaign.championshipId) {
            await tx.championship.update({
              where: { id: campaign.championshipId },
              data: {
                isBoosted: false,
                boostedUntil: null,
              },
            });
          }

          if (campaign.venueId) {
            await tx.venue.update({
              where: { id: campaign.venueId },
              data: {
                isBoosted: false,
                boostedUntil: null,
              },
            });
          }
        }
      }
    }

    return {
      transaction: updatedTx,
      alreadyProcessed: false,
    };
  });
}

/**
 * Valida a assinatura do webhook recebido do gateway de pagamento
 * e reconcilia a transação correspondente no banco de dados.
 */
export async function processPaymentWebhookEvent(params: {
  rawBody: string;
  signatureHeader: string | null;
}) {
  const provider = getPaymentProvider();
  const event = await provider.parseAndVerifyWebhook(params);

  const transaction = await prisma.paymentTransaction.findFirst({
    where: {
      OR: [
        { providerTxId: event.providerTxId },
        ...(event.internalTransactionId
          ? [{ id: event.internalTransactionId }]
          : []),
      ],
    },
    select: { id: true },
  });

  if (!transaction) {
    throw new Error(
      `Transação não localizada para providerTxId="${event.providerTxId}".`
    );
  }

  const targetStatus = event.status as TransactionStatus;
  const result = await settlePaymentTransactionStatus({
    transactionId: transaction.id,
    targetStatus,
    paidAt: event.paidAt,
  });

  return {
    eventId: event.eventId,
    providerTxId: event.providerTxId,
    status: targetStatus,
    ...result,
  };
}

/**
 * Confirma o pagamento de uma transação em ambiente de desenvolvimento/homologação
 * quando PAYMENT_PROVIDER="mock", acionando todo o fluxo real de ativação.
 */
export async function confirmMockCheckoutPayment(params: {
  transactionId: string;
  actor: { id: string; role: UserRole; roles: UserRole[] };
}) {
  const activeProvider = (process.env.PAYMENT_PROVIDER ?? "mock").toLowerCase();
  if (activeProvider !== "mock") {
    throw new Error(
      "A confirmação simulada só está disponível quando PAYMENT_PROVIDER=mock."
    );
  }

  const transaction = await prisma.paymentTransaction.findUnique({
    where: { id: params.transactionId },
    select: { id: true, payerId: true },
  });

  if (!transaction) {
    throw new Error("Transação não encontrada.");
  }

  const isPayer = transaction.payerId === params.actor.id;
  const isAdmin = hasRole(params.actor, UserRole.ADMIN, {
    allowAdminOverride: false,
  });

  if (!isPayer && !isAdmin) {
    throw new AuthError(
      "FORBIDDEN",
      "Você não tem permissão para confirmar esta transação."
    );
  }

  return settlePaymentTransactionStatus({
    transactionId: transaction.id,
    targetStatus: TransactionStatus.PAID,
    paidAt: new Date(),
  });
}