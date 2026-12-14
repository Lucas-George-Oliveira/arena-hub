"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  FriendlyStatus,
  TeamMemberStatus,
  type SkillLevel,
} from "@/generated/prisma/client";
import { AuthError, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import {
  acceptFriendlyChallenge,
  assertTeamManager,
  createFriendlyChallenge,
  finalizeFriendlyMatchResult,
  findCompatibleOpponents,
  listFriendlyChallenges,
} from "@/services/matchmaking.service";
import {
  acceptFriendlyChallengeSchema,
  cancelOrDeclineChallengeSchema,
  createFriendlyChallengeSchema,
  recordFriendlyResultSchema,
  searchFriendlyChallengesSchema,
  type AcceptFriendlyChallengeInput,
  type CancelOrDeclineChallengeInput,
  type CreateFriendlyChallengeInput,
  type RecordFriendlyResultInput,
  type SearchFriendlyChallengesInput,
} from "@/validations/team-match.schema";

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
    error: "Erro inesperado ao processar o amistoso.",
  };
}

/**
 * Busca equipes e atléticas compatíveis na região para convite direto de amistoso.
 */
export async function findCompatibleOpponentsAction(params: {
  requestingTeamId: string;
  city?: string;
  state?: string;
  skillLevel?: SkillLevel;
  onlyUniversityAthletics?: boolean;
  limit?: number;
}) {
  try {
    const currentUser = await requireUser({ mode: "throw" });

    const membership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId: params.requestingTeamId,
          userId: currentUser.id,
        },
      },
      select: { status: true },
    });

    if (!membership || membership.status !== TeamMemberStatus.ACTIVE) {
      return {
        success: false as const,
        error:
          "Você precisa ser membro ativo da equipe para buscar adversários para ela.",
      };
    }

    const opponents = await findCompatibleOpponents(params);

    return {
      success: true as const,
      data: opponents,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof findCompatibleOpponents>>
    >(error);
  }
}

/**
 * Lista desafios de amistosos abertos no mural da cidade/modalidade
 * e convites direcionados às equipes do usuário logado.
 */
export async function searchFriendlyChallengesAction(
  rawQuery: SearchFriendlyChallengesInput
) {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const query = searchFriendlyChallengesSchema.parse(rawQuery);

    const activeMemberships = await prisma.teamMember.findMany({
      where: {
        userId: currentUser.id,
        status: TeamMemberStatus.ACTIVE,
      },
      select: { teamId: true },
    });

    const userTeamIds = activeMemberships.map((m) => m.teamId);

    const challenges = await listFriendlyChallenges({
      city: query.city,
      state: query.state,
      sportId: query.sportId,
      skillLevel: query.skillLevel,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      userTeamIds,
      limit: query.limit,
    });

    return {
      success: true as const,
      data: challenges,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof listFriendlyChallenges>>
    >(error);
  }
}

/**
 * Cria uma proposta de partida amistosa aberta no mural ou direcionada a um adversário.
 */
export async function createFriendlyChallengeAction(
  rawInput: CreateFriendlyChallengeInput
) {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = createFriendlyChallengeSchema.parse(rawInput);

    const challenge = await createFriendlyChallenge({
      actorUserId: currentUser.id,
      challengerTeamId: input.challengerTeamId,
      challengedTeamId: input.challengedTeamId ?? null,
      proposedVenueId: input.proposedVenueId ?? null,
      city: input.city,
      state: input.state,
      proposedDate: input.proposedDate,
      skillLevel: input.skillLevel,
      notes: input.notes ?? null,
    });

    revalidatePath("/explore");
    revalidatePath(`/teams/${input.challengerTeamId}`);
    if (input.challengedTeamId) {
      revalidatePath(`/teams/${input.challengedTeamId}`);
    }

    return {
      success: true as const,
      data: challenge,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof createFriendlyChallenge>>
    >(error);
  }
}

/**
 * Aceita um desafio amistoso e cria a partida agendada correspondente.
 */
export async function acceptFriendlyChallengeAction(
  rawInput: AcceptFriendlyChallengeInput
) {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = acceptFriendlyChallengeSchema.parse(rawInput);

    const accepted = await acceptFriendlyChallenge({
      actorUserId: currentUser.id,
      challengeId: input.challengeId,
      acceptingTeamId: input.acceptingTeamId,
      confirmedVenueId: input.confirmedVenueId,
      confirmedDate: input.confirmedDate,
    });

    revalidatePath("/explore");
    revalidatePath(`/teams/${accepted.challengerTeamId}`);
    revalidatePath(`/teams/${input.acceptingTeamId}`);
    if (accepted.matchId) {
      revalidatePath(`/matches/${accepted.matchId}`);
    }

    return {
      success: true as const,
      data: accepted,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof acceptFriendlyChallenge>>
    >(error);
  }
}

/**
 * Permite que a equipe desafiante cancele sua proposta ou que a equipe desafiada recuse um convite direto.
 */
export async function cancelOrDeclineChallengeAction(
  rawInput: CancelOrDeclineChallengeInput
): Promise<ActionResult<{ id: string; status: FriendlyStatus }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = cancelOrDeclineChallengeSchema.parse(rawInput);

    const challenge = await prisma.friendlyChallenge.findUnique({
      where: { id: input.challengeId },
    });

    if (!challenge) {
      return {
        success: false,
        error: "Desafio amistoso não encontrado.",
      };
    }

    if (
      challenge.status !== FriendlyStatus.OPEN &&
      challenge.status !== FriendlyStatus.PENDING_ACCEPTANCE
    ) {
      return {
        success: false,
        error: "Este desafio já foi encerrado e não pode ser alterado.",
      };
    }

    if (input.action === "CANCEL") {
      await assertTeamManager(challenge.challengerTeamId, currentUser.id);

      const updated = await prisma.friendlyChallenge.update({
        where: { id: challenge.id },
        data: { status: FriendlyStatus.CANCELLED },
        select: { id: true, status: true },
      });

      revalidatePath("/explore");
      revalidatePath(`/teams/${challenge.challengerTeamId}`);
      return {
        success: true,
        data: updated,
      };
    }

    if (!challenge.challengedTeamId) {
      return {
        success: false,
        error: "Desafios abertos no mural não podem ser recusados individualmente.",
      };
    }

    await assertTeamManager(challenge.challengedTeamId, currentUser.id);

    const updated = await prisma.friendlyChallenge.update({
      where: { id: challenge.id },
      data: { status: FriendlyStatus.DECLINED },
      select: { id: true, status: true },
    });

    revalidatePath("/explore");
    revalidatePath(`/teams/${challenge.challengedTeamId}`);

    return {
      success: true,
      data: updated,
    };
  } catch (error) {
    return handleActionError<{ id: string; status: FriendlyStatus }>(error);
  }
}

/**
 * Registra o placar final e a súmula individual de um amistoso,
 * atualizando estatísticas, badges e publicando no feed local.
 */
export async function recordFriendlyResultAction(
  rawInput: RecordFriendlyResultInput
) {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = recordFriendlyResultSchema.parse(rawInput);

    const result = await finalizeFriendlyMatchResult({
      actorUserId: currentUser.id,
      matchId: input.matchId,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      venueId: input.venueId,
      mvpPlayerId: input.mvpPlayerId ?? null,
      scoresheetNotes: input.scoresheetNotes ?? null,
      playerStats: input.playerStats,
    });

    revalidatePath(`/matches/${input.matchId}`);
    revalidatePath("/feed");
    revalidatePath("/rankings");

    return {
      success: true as const,
      data: result,
    };
  } catch (error) {
    return handleActionError<
      Awaited<ReturnType<typeof finalizeFriendlyMatchResult>>
    >(error);
  }
}