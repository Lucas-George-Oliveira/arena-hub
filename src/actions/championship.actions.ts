"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  ChampionshipScope,
  ChampionshipStatus,
  EscrowStatus,
  FeedPostType,
  RegistrationStatus,
  TransactionStatus,
  TransactionType,
  UserRole,
  type Championship,
  type ChampionshipRegistration,
} from "@/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth/rbac";
import {
  BRAZIL_REGIONS,
  BRAZIL_STATES,
  formatCityState,
  getStatesByRegions,
  resolveOfficialCityName,
  type RegionCode,
} from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import {
  advanceGroupStageToKnockout,
  assertChampionshipOrganizer,
  assertTeamChampionshipGeographicEligibility,
  createChampionship,
  finalizeChampionship,
  generateChampionshipSchedule,
  recordChampionshipMatchResult,
} from "@/services/championship.service";
import { assertTeamMembersNoChampionshipConflict } from "@/services/matchmaking.service";
import {
  advanceToKnockoutStageSchema,
  createChampionshipSchema,
  finalizeChampionshipSchema,
  generateChampionshipScheduleSchema,
  recordChampionshipMatchResultSchema,
  reviewRegistrationSchema,
  updateChampionshipSchema,
  type AdvanceToKnockoutStageInput,
  type CreateChampionshipInput,
  type FinalizeChampionshipInput,
  type GenerateChampionshipScheduleInput,
  type RecordChampionshipMatchResultInput,
  type ReviewRegistrationInput,
  type UpdateChampionshipInput,
} from "@/validations/championship.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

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
      error: "Verifique os campos destacados e tente novamente.",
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
    error: "Erro inesperado ao processar operação do campeonato.",
  };
}

/**
 * Cria um novo campeonato com regras, formato e critérios de desempate personalizados.
 */
export async function createChampionshipAction(
  rawInput: CreateChampionshipInput
): Promise<ActionResult<Championship>> {
  try {
    const currentUser = await requireRole(UserRole.ORGANIZER, { mode: "throw" });
    const input = createChampionshipSchema.parse(rawInput);

    const resolvedHostLocation = await resolveOfficialCityName(
      input.city,
      input.state
    );
    const normalizedCity = resolvedHostLocation.city;
    const normalizedState = resolvedHostLocation.state;
    const resolvedScope = input.scope as ChampionshipScope;
    const normalizedTargetCities = input.targetCities
      .map((item) => item.trim())
      .filter(Boolean);
    const normalizedTargetStates = input.targetStates
      .map((uf) => uf.trim().toUpperCase())
      .filter(Boolean);
    const normalizedTargetRegions = input.targetRegions
      .map((region) => region.trim().toUpperCase())
      .filter(Boolean);

    let resolvedTargetCities = normalizedTargetCities;
    let resolvedTargetStates = normalizedTargetStates;
    let resolvedTargetRegions = normalizedTargetRegions;

    if (resolvedScope === ChampionshipScope.MUNICIPAL) {
      if (resolvedTargetCities.length === 0) {
        resolvedTargetCities = [formatCityState(normalizedCity, normalizedState)];
      }
      if (resolvedTargetStates.length === 0) {
        resolvedTargetStates = [normalizedState];
      }
    } else if (resolvedScope === ChampionshipScope.INTERMUNICIPAL) {
      const hostCityFormatted = formatCityState(normalizedCity, normalizedState);
      resolvedTargetCities = Array.from(
        new Set([hostCityFormatted, ...normalizedTargetCities])
      );
      if (resolvedTargetStates.length === 0) {
        resolvedTargetStates = Array.from(
          new Set(
            resolvedTargetCities.map(
              (item) => item.split(" - ").pop()?.trim().toUpperCase() || normalizedState
            )
          )
        );
      }
    } else if (resolvedScope === ChampionshipScope.STATE) {
      if (resolvedTargetStates.length === 0) {
        resolvedTargetStates = [normalizedState];
      }
    } else if (resolvedScope === ChampionshipScope.REGIONAL) {
      if (resolvedTargetStates.length === 0 && resolvedTargetRegions.length > 0) {
        resolvedTargetStates = getStatesByRegions(
          resolvedTargetRegions as RegionCode[]
        );
      }
    } else if (resolvedScope === ChampionshipScope.NATIONAL) {
      if (resolvedTargetRegions.length === 0) {
        resolvedTargetRegions = BRAZIL_REGIONS.map((r) => r.code);
      }
      if (resolvedTargetStates.length === 0) {
        resolvedTargetStates = BRAZIL_STATES.map((s) => s.uf);
      }
    }

    const championship = await createChampionship({
      organizerId: currentUser.id,
      name: input.name,
      sportId: input.sportId,
      venueId: input.venueId ?? null,
      description: input.description ?? null,
      rulesText: input.rulesText ?? null,
      bannerUrl: input.bannerUrl ?? null,
      city: normalizedCity,
      state: normalizedState,
      scope: resolvedScope,
      targetCities: resolvedTargetCities,
      targetStates: resolvedTargetStates,
      targetRegions: resolvedTargetRegions,
      format: input.format,
      minTeams: input.minTeams,
      maxTeams: input.maxTeams,
      registrationFeeCents: input.registrationFeeCents,
      prizePoolDescription: input.prizePoolDescription ?? null,
      registrationDeadline: input.registrationDeadline,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      tiebreakerOrder: input.tiebreakerOrder,
      pointsWin: input.pointsWin,
      pointsDraw: input.pointsDraw,
      pointsLoss: input.pointsLoss,
      publishImmediately: input.publishImmediately,
    });

    revalidatePath("/championships");
    revalidatePath("/explore");
    revalidatePath("/feed");
    revalidatePath("/rankings");

    return {
      success: true,
      data: championship,
    };
  } catch (error) {
    return handleActionError<Championship>(error);
  }
}

/**
 * Atualiza configurações gerais, regulamento, arena sede ou status de abertura do torneio.
 */
export async function updateChampionshipAction(
  rawInput: UpdateChampionshipInput
): Promise<ActionResult<Championship>> {
  try {
    const currentUser = await requireRole(UserRole.ORGANIZER, { mode: "throw" });
    const input = updateChampionshipSchema.parse(rawInput);

    const existing = await assertChampionshipOrganizer(
      input.championshipId,
      currentUser
    );

    if (
      existing.status === ChampionshipStatus.FINISHED ||
      existing.status === ChampionshipStatus.CANCELLED
    ) {
      return {
        success: false,
        error:
          "Campeonatos já encerrados ou cancelados não podem ser editados.",
      };
    }

    if (input.venueId) {
      const venue = await prisma.venue.findUnique({
        where: { id: input.venueId },
        select: { id: true },
      });

      if (!venue) {
        return {
          success: false,
          error: "A arena/quadra selecionada não foi encontrada.",
        };
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextStatus = input.status ?? existing.status;

      const champ = await tx.championship.update({
        where: { id: existing.id },
        data: {
          name: input.name ?? existing.name,
          venueId:
            input.venueId !== undefined ? input.venueId : existing.venueId,
          description:
            input.description !== undefined
              ? input.description
              : existing.description,
          rulesText:
            input.rulesText !== undefined
              ? input.rulesText
              : existing.rulesText,
          bannerUrl:
            input.bannerUrl !== undefined
              ? input.bannerUrl
              : existing.bannerUrl,
          prizePoolDescription:
            input.prizePoolDescription !== undefined
              ? input.prizePoolDescription
              : existing.prizePoolDescription,
          status: nextStatus,
          tiebreakerOrder:
            input.tiebreakerOrder !== undefined
              ? input.tiebreakerOrder
              : (existing.tiebreakerOrder as string[]),
        },
        include: {
          sport: { select: { name: true } },
        },
      });

      // Se o campeonato foi cancelado antes da conclusão, estorna custódias ativas e cancela inscrições
      if (nextStatus === ChampionshipStatus.CANCELLED) {
        await tx.paymentTransaction.updateMany({
          where: {
            championshipId: champ.id,
            type: TransactionType.CHAMPIONSHIP_REGISTRATION,
            status: TransactionStatus.PAID,
            escrowStatus: EscrowStatus.HELD_IN_ESCROW,
          },
          data: {
            status: TransactionStatus.REFUNDED,
            escrowStatus: EscrowStatus.REFUNDED,
            refundReason:
              "Campeonato cancelado antes da conclusão — estorno automático previsto na política de custódia.",
          },
        });

        await tx.championshipRegistration.updateMany({
          where: {
            championshipId: champ.id,
            status: {
              in: [
                RegistrationStatus.APPROVED,
                RegistrationStatus.PENDING_APPROVAL,
                RegistrationStatus.PENDING_PAYMENT,
              ],
            },
          },
          data: {
            status: RegistrationStatus.CANCELLED,
            notes:
              "Inscrição cancelada devido ao cancelamento do campeonato.",
          },
        });
      }

      // Publica automaticamente no feed ao abrir inscrições de um rascunho pela primeira vez
      if (
        existing.status === ChampionshipStatus.DRAFT &&
        nextStatus === ChampionshipStatus.OPEN_REGISTRATION
      ) {
        const alreadyAnnounced = await tx.feedPost.findFirst({
          where: {
            championshipId: champ.id,
            type: FeedPostType.CHAMPIONSHIP_OPEN,
          },
          select: { id: true },
        });

        if (!alreadyAnnounced) {
          await tx.feedPost.create({
            data: {
              authorId: existing.organizerId,
              type: FeedPostType.CHAMPIONSHIP_OPEN,
              title: `Inscrições Abertas: ${champ.name} (${champ.sport.name})`,
              content:
                champ.description?.trim() ||
                `Torneio oficial de ${champ.sport.name} em ${champ.city}/${champ.state}. Garanta a vaga da sua equipe!`,
              imageUrl: champ.bannerUrl,
              city: champ.city,
              state: champ.state,
              sportId: champ.sportId,
              championshipId: champ.id,
              venueId: champ.venueId,
            },
          });
        }
      }

      return champ;
    });

    revalidatePath("/championships");
    revalidatePath(`/championships/${updated.id}`);
    revalidatePath(`/championships/${updated.id}/manage`);
    revalidatePath("/feed");

    return {
      success: true,
      data: updated,
    };
  } catch (error) {
    return handleActionError<Championship>(error);
  }
}

/**
 * Aprova ou rejeita a inscrição de uma equipe no campeonato, respeitando
 * o limite máximo de vagas e o status financeiro da inscrição.
 */
export async function reviewChampionshipRegistrationAction(
  rawInput: ReviewRegistrationInput
): Promise<ActionResult<ChampionshipRegistration>> {
  try {
    const currentUser = await requireRole(UserRole.ORGANIZER, { mode: "throw" });
    const input = reviewRegistrationSchema.parse(rawInput);

    const registration = await prisma.championshipRegistration.findUnique({
      where: { id: input.registrationId },
      include: {
        championship: true,
        team: {
          select: {
            id: true,
            city: true,
            state: true,
          },
        },
      },
    });

    if (!registration) {
      return {
        success: false,
        error: "Inscrição não encontrada.",
      };
    }

    await assertChampionshipOrganizer(registration.championshipId, currentUser);

    if (registration.status === RegistrationStatus.PENDING_PAYMENT) {
      return {
        success: false,
        error:
          "Esta inscrição ainda aguarda a confirmação do pagamento da taxa antes da aprovação.",
      };
    }

    if (registration.status !== RegistrationStatus.PENDING_APPROVAL) {
      return {
        success: false,
        error: "Esta inscrição já foi analisada anteriormente.",
      };
    }

    if (input.decision === "APPROVE") {
      assertTeamChampionshipGeographicEligibility(
        registration.team,
        registration.championship
      );

      await assertTeamMembersNoChampionshipConflict(
        registration.team.id,
        registration.championshipId
      );

      const approvedCount = await prisma.championshipRegistration.count({
        where: {
          championshipId: registration.championshipId,
          status: RegistrationStatus.APPROVED,
        },
      });

      if (approvedCount >= registration.championship.maxTeams) {
        return {
          success: false,
          error: `O limite máximo de ${registration.championship.maxTeams} equipes aprovadas já foi atingido.`,
        };
      }
    }

    const updatedRegistration = await prisma.championshipRegistration.update({
      where: { id: registration.id },
      data: {
        status:
          input.decision === "APPROVE"
            ? RegistrationStatus.APPROVED
            : RegistrationStatus.REJECTED,
        notes:
          input.notes !== undefined ? input.notes : registration.notes,
      },
    });

    revalidatePath(`/championships/${registration.championshipId}`);
    revalidatePath(`/championships/${registration.championshipId}/manage`);

    return {
      success: true,
      data: updatedRegistration,
    };
  } catch (error) {
    return handleActionError<ChampionshipRegistration>(error);
  }
}

/**
 * Gera automaticamente grupos, tabela de classificação e confrontos/chaveamento
 * a partir das equipes aprovadas e inicia o campeonato.
 */
export async function generateChampionshipScheduleAction(
  rawInput: GenerateChampionshipScheduleInput
): Promise<ActionResult<Championship>> {
  try {
    const currentUser = await requireRole(UserRole.ORGANIZER, { mode: "throw" });
    const input = generateChampionshipScheduleSchema.parse(rawInput);

    const startedChampionship = await generateChampionshipSchedule({
      championshipId: input.championshipId,
      actor: currentUser,
      groupCount: input.groupCount,
      roundRobinLegs: input.roundRobinLegs,
      includeThirdPlaceMatch: input.includeThirdPlaceMatch,
      shuffleTeams: input.shuffleTeams,
    });

    revalidatePath("/championships");
    revalidatePath(`/championships/${input.championshipId}`);
    revalidatePath(`/championships/${input.championshipId}/manage`);

    return {
      success: true,
      data: startedChampionship,
    };
  } catch (error) {
    return handleActionError<Championship>(error);
  }
}

/**
 * Conclui a fase de grupos e gera as chaves eliminatórias com cruzamento olímpico.
 */
export async function advanceGroupStageToKnockoutAction(
  rawInput: AdvanceToKnockoutStageInput
): Promise<ActionResult<{ qualifiedCount: number }>> {
  try {
    const currentUser = await requireRole(UserRole.ORGANIZER, { mode: "throw" });
    const input = advanceToKnockoutStageSchema.parse(rawInput);

    const result = await advanceGroupStageToKnockout({
      championshipId: input.championshipId,
      actor: currentUser,
      qualifiersPerGroup: input.qualifiersPerGroup,
      includeThirdPlaceMatch: input.includeThirdPlaceMatch,
    });

    revalidatePath(`/championships/${input.championshipId}`);
    revalidatePath(`/championships/${input.championshipId}/manage`);

    return {
      success: true,
      data: result,
    };
  } catch (error) {
    return handleActionError<{ qualifiedCount: number }>(error);
  }
}

/**
 * Lança a súmula digital de uma partida do campeonato, atualizando classificação,
 * avançando vencedores no mata-mata e registrando estatísticas individuais e MVP.
 */
export async function recordChampionshipMatchResultAction(
  rawInput: RecordChampionshipMatchResultInput
) {
  try {
    const currentUser = await requireRole(UserRole.ORGANIZER, { mode: "throw" });
    const input = recordChampionshipMatchResultSchema.parse(rawInput);

    const result = await recordChampionshipMatchResult({
      actor: currentUser,
      matchId: input.matchId,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      homePenaltyScore: input.homePenaltyScore ?? null,
      awayPenaltyScore: input.awayPenaltyScore ?? null,
      isWalkover: input.isWalkover,
      venueId: input.venueId,
      mvpPlayerId: input.mvpPlayerId ?? null,
      scoresheetNotes: input.scoresheetNotes ?? null,
      playerStats: input.playerStats,
    });

    revalidatePath(`/matches/${input.matchId}`);
    revalidatePath("/championships");
    revalidatePath("/feed");
    revalidatePath("/rankings");

    return {
      success: true as const,
      data: result,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof recordChampionshipMatchResult>>
    >(error);
  }
}

/**
 * Encerra oficialmente o campeonato, consagra o campeão e o MVP do torneio
 * e atribui os distintivos (Campeão / Campeão Invicto) ao elenco vencedor.
 */
export async function finalizeChampionshipAction(
  rawInput: FinalizeChampionshipInput
) {
  try {
    const currentUser = await requireRole(UserRole.ORGANIZER, { mode: "throw" });
    const input = finalizeChampionshipSchema.parse(rawInput);

    const result = await finalizeChampionship({
      championshipId: input.championshipId,
      actor: currentUser,
      mvpPlayerId: input.mvpPlayerId ?? null,
    });

    revalidatePath("/championships");
    revalidatePath(`/championships/${input.championshipId}`);
    revalidatePath(`/championships/${input.championshipId}/manage`);
    revalidatePath("/feed");
    revalidatePath("/rankings");

    return {
      success: true as const,
      data: result,
    };
  } catch (error) {
    return handleActionError<Awaited<ReturnType<typeof finalizeChampionship>>>(
      error
    );
  }
}