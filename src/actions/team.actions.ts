"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  ChampionshipStatus,
  FriendlyStatus,
  MatchStatus,
  RegistrationStatus,
  TeamMemberRole,
  TeamMemberStatus,
  UserRole,
  type Team,
  type TeamMember,
} from "@/generated/prisma/client";
import { AuthError, hasRole, requireUser } from "@/lib/auth/rbac";
import { resolveOfficialCityName } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import { getFormationsForSport } from "@/lib/sports/formations";
import { ensurePlayerSportProfile } from "@/services/gamification.service";
import {
  assertTeamLineupManager,
  assertTeamManager,
  assertUserCanJoinTeamInSportAndChampionships,
  createTeamWithCaptain,
} from "@/services/matchmaking.service";
import {
  createTeamSchema,
  deleteTeamSchema,
  inviteTeamMemberSchema,
  requestJoinTeamSchema,
  respondTeamMembershipSchema,
  updateTeamLineupSchema,
  updateTeamMemberSchema,
  updateTeamSchema,
  type CreateTeamInput,
  type DeleteTeamInput,
  type InviteTeamMemberInput,
  type RequestJoinTeamInput,
  type RespondTeamMembershipInput,
  type UpdateTeamInput,
  type UpdateTeamLineupInput,
  type UpdateTeamMemberInput,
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
    error: "Erro inesperado ao processar operação da equipe.",
  };
}

/**
 * Cria uma nova equipe ou atlética universitária com o usuário autenticado como capitão.
 */
export async function createTeamAction(
  rawInput: CreateTeamInput
): Promise<ActionResult<Team>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = createTeamSchema.parse(rawInput);

    const resolvedLocation = await resolveOfficialCityName(
      input.city,
      input.state
    );

    const team = await createTeamWithCaptain({
      captainId: currentUser.id,
      name: input.name,
      sportId: input.sportId,
      city: resolvedLocation.city,
      state: resolvedLocation.state,
      skillLevel: input.skillLevel,
      description: input.description ?? null,
      logoUrl: input.logoUrl ?? null,
      isUniversityAthletic: input.isUniversityAthletic,
      universityName: input.universityName ?? null,
      publishRecruitingPost: input.publishRecruitingPost,
    });

    revalidatePath("/teams");
    revalidatePath("/feed");
    revalidatePath("/rankings");

    return {
      success: true,
      data: team,
    };
  } catch (error) {
    return handleActionError<Team>(error);
  }
}

/**
 * Atualiza informações cadastrais, escudo ou nível competitivo da equipe.
 */
export async function updateTeamAction(
  rawInput: UpdateTeamInput
): Promise<ActionResult<Team>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = updateTeamSchema.parse(rawInput);

    const existingTeam = await assertTeamManager(input.teamId, currentUser.id);

    const resolvedLocation = await resolveOfficialCityName(
      input.city,
      input.state
    );

    const updatedTeam = await prisma.team.update({
      where: { id: existingTeam.id },
      data: {
        name: input.name,
        city: resolvedLocation.city,
        state: resolvedLocation.state,
        skillLevel: input.skillLevel,
        description: input.description ?? null,
        logoUrl:
          input.logoUrl !== undefined ? input.logoUrl : existingTeam.logoUrl,
        isUniversityAthletic: input.isUniversityAthletic,
        universityName: input.isUniversityAthletic
          ? input.universityName ?? null
          : null,
      },
    });

    revalidatePath("/teams");
    revalidatePath(`/teams/${updatedTeam.id}`);
    revalidatePath("/rankings");

    return {
      success: true,
      data: updatedTeam,
    };
  } catch (error) {
    return handleActionError<Team>(error);
  }
}

/**
 * Envia um convite oficial de entrada no elenco para um jogador via @username ou e-mail.
 */
export async function inviteTeamMemberAction(
  rawInput: InviteTeamMemberInput
): Promise<ActionResult<TeamMember>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = inviteTeamMemberSchema.parse(rawInput);

    const team = await assertTeamManager(input.teamId, currentUser.id);

    const normalizedIdentifier = input.targetUsernameOrEmail
      .replace(/^@/, "")
      .trim()
      .toLowerCase();

    const targetUser = await prisma.user.findFirst({
      where: {
        isBanned: false,
        OR: [
          { username: { equals: normalizedIdentifier, mode: "insensitive" } },
          { email: { equals: normalizedIdentifier, mode: "insensitive" } },
        ],
      },
      select: { id: true, fullName: true },
    });

    if (!targetUser) {
      return {
        success: false,
        error: "Nenhum atleta ativo encontrado com este @username ou e-mail.",
        fieldErrors: {
          targetUsernameOrEmail: ["Atleta não encontrado na plataforma."],
        },
      };
    }

    await assertUserCanJoinTeamInSportAndChampionships({
      userId: targetUser.id,
      teamId: team.id,
      sportId: team.sportId,
      role: input.role as TeamMemberRole,
    });

    const existingMembership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId: team.id,
          userId: targetUser.id,
        },
      },
    });

    if (existingMembership) {
      if (existingMembership.status === TeamMemberStatus.ACTIVE) {
        return {
          success: false,
          error: "Este atleta já faz parte do elenco ativo da equipe.",
        };
      }

      if (existingMembership.status === TeamMemberStatus.PENDING_INVITE) {
        return {
          success: false,
          error: "Já existe um convite pendente para este atleta.",
        };
      }

      // Se havia uma solicitação pendente do próprio atleta ou vínculo anterior (LEFT), reativa como convite
      const updatedInvite = await prisma.teamMember.update({
        where: { id: existingMembership.id },
        data: {
          role: input.role as TeamMemberRole,
          jerseyNumber: input.jerseyNumber ?? null,
          position: input.position ?? null,
          status: TeamMemberStatus.PENDING_INVITE,
        },
      });

      revalidatePath(`/teams/${team.id}`);
      return {
        success: true,
        data: updatedInvite,
      };
    }

    const membership = await prisma.teamMember.create({
      data: {
        teamId: team.id,
        userId: targetUser.id,
        role: input.role as TeamMemberRole,
        jerseyNumber: input.jerseyNumber ?? null,
        position: input.position ?? null,
        status: TeamMemberStatus.PENDING_INVITE,
      },
    });

    revalidatePath(`/teams/${team.id}`);

    return {
      success: true,
      data: membership,
    };
  } catch (error) {
    return handleActionError<TeamMember>(error);
  }
}

/**
 * Permite que um jogador solicite ingresso em uma equipe existente.
 */
export async function requestJoinTeamAction(
  rawInput: RequestJoinTeamInput
): Promise<ActionResult<TeamMember>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = requestJoinTeamSchema.parse(rawInput);

    const team = await prisma.team.findUnique({
      where: { id: input.teamId },
      select: { id: true, sportId: true },
    });

    if (!team) {
      return {
        success: false,
        error: "Equipe não encontrada.",
      };
    }

    await assertUserCanJoinTeamInSportAndChampionships({
      userId: currentUser.id,
      teamId: team.id,
      sportId: team.sportId,
      role: input.role as TeamMemberRole,
    });

    const existingMembership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId: team.id,
          userId: currentUser.id,
        },
      },
    });

    if (existingMembership) {
      if (existingMembership.status === TeamMemberStatus.ACTIVE) {
        return {
          success: false,
          error: "Você já é membro ativo desta equipe.",
        };
      }

      if (existingMembership.status === TeamMemberStatus.PENDING_REQUEST) {
        return {
          success: false,
          error: "Você já enviou uma solicitação de entrada para esta equipe.",
        };
      }

      if (existingMembership.status === TeamMemberStatus.PENDING_INVITE) {
        return {
          success: false,
          error:
            "Você já possui um convite pendente desta equipe. Basta aceitá-lo.",
        };
      }

      const renewedRequest = await prisma.teamMember.update({
        where: { id: existingMembership.id },
        data: {
          role: input.role as TeamMemberRole,
          position: input.position ?? null,
          jerseyNumber: input.jerseyNumber ?? null,
          status: TeamMemberStatus.PENDING_REQUEST,
        },
      });

      revalidatePath(`/teams/${team.id}`);
      revalidatePath("/teams");
      return {
        success: true,
        data: renewedRequest,
      };
    }

    const membership = await prisma.teamMember.create({
      data: {
        teamId: team.id,
        userId: currentUser.id,
        role: input.role as TeamMemberRole,
        position: input.position ?? null,
        jerseyNumber: input.jerseyNumber ?? null,
        status: TeamMemberStatus.PENDING_REQUEST,
      },
    });

    revalidatePath(`/teams/${team.id}`);
    revalidatePath("/teams");

    return {
      success: true,
      data: membership,
    };
  } catch (error) {
    return handleActionError<TeamMember>(error);
  }
}

/**
 * Responde a um convite de equipe (pelo jogador convidado)
 * ou aprova/recusa uma solicitação de entrada (pelo capitão/co-capitão).
 */
export async function respondTeamMembershipAction(
  rawInput: RespondTeamMembershipInput
): Promise<ActionResult<{ membershipId: string; status: string }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = respondTeamMembershipSchema.parse(rawInput);

    const membership = await prisma.teamMember.findUnique({
      where: { id: input.membershipId },
      include: {
        team: {
          select: {
            id: true,
            sportId: true,
          },
        },
      },
    });

    if (!membership) {
      return {
        success: false,
        error: "Convite ou solicitação não encontrado.",
      };
    }

    if (membership.status === TeamMemberStatus.PENDING_INVITE) {
      if (membership.userId !== currentUser.id) {
        throw new AuthError(
          "FORBIDDEN",
          "Apenas o jogador convidado pode responder a este convite."
        );
      }
    } else if (membership.status === TeamMemberStatus.PENDING_REQUEST) {
      await assertTeamManager(membership.teamId, currentUser.id);
    } else {
      return {
        success: false,
        error: "Este vínculo não está pendente de resposta.",
      };
    }

    if (input.decision === "DECLINE") {
      await prisma.teamMember.delete({
        where: { id: membership.id },
      });

      revalidatePath("/teams");
      revalidatePath(`/teams/${membership.teamId}`);

      return {
        success: true,
        data: {
          membershipId: membership.id,
          status: "DECLINED",
        },
      };
    }

    await assertUserCanJoinTeamInSportAndChampionships({
      userId: membership.userId,
      teamId: membership.team.id,
      sportId: membership.team.sportId,
      role: membership.role,
    });

    await prisma.$transaction(async (tx) => {
      await tx.teamMember.update({
        where: { id: membership.id },
        data: {
          status: TeamMemberStatus.ACTIVE,
          joinedAt: new Date(),
        },
      });

      if (membership.role !== TeamMemberRole.COACH) {
        await ensurePlayerSportProfile(
          membership.userId,
          membership.team.sportId,
          tx
        );
      }
    });

    revalidatePath("/teams");
    revalidatePath(`/teams/${membership.teamId}`);
    revalidatePath(`/profile/${membership.userId}`);

    return {
      success: true,
      data: {
        membershipId: membership.id,
        status: TeamMemberStatus.ACTIVE,
      },
    };
  } catch (error) {
    return handleActionError<{ membershipId: string; status: string }>(error);
  }
}

/**
 * Atualiza função (Capitão, Co-Capitão, Membro), número de camisa, posição ou remove membro do elenco.
 */
export async function updateTeamMemberAction(
  rawInput: UpdateTeamMemberInput
): Promise<ActionResult<{ membershipId: string }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = updateTeamMemberSchema.parse(rawInput);

    const membership = await prisma.teamMember.findUnique({
      where: { id: input.membershipId },
      include: {
        team: true,
      },
    });

    if (!membership || membership.status !== TeamMemberStatus.ACTIVE) {
      return {
        success: false,
        error: "Membro ativo não encontrado nesta equipe.",
      };
    }

    await assertTeamManager(membership.teamId, currentUser.id);

    const isTargetPrimaryCaptain =
      membership.userId === membership.team.captainId;
    const isActorPrimaryCaptain = currentUser.id === membership.team.captainId;

    if (input.removeMember) {
      if (isTargetPrimaryCaptain) {
        return {
          success: false,
          error:
            "O capitão principal não pode ser removido. Transfira a braçadeira antes.",
        };
      }

      if (
        membership.role === TeamMemberRole.CO_CAPTAIN &&
        !isActorPrimaryCaptain
      ) {
        return {
          success: false,
          error: "Apenas o capitão principal pode remover um co-capitão.",
        };
      }

      if (
      input.role &&
      input.role !== TeamMemberRole.COACH &&
      membership.role === TeamMemberRole.COACH
    ) {
      await assertUserCanJoinTeamInSportAndChampionships({
        userId: membership.userId,
        teamId: membership.teamId,
        sportId: membership.team.sportId,
        role: input.role as TeamMemberRole,
      });
    }

    await prisma.teamMember.update({
        where: { id: membership.id },
        data: {
          status: TeamMemberStatus.LEFT,
          role: TeamMemberRole.MEMBER,
        },
      });

      revalidatePath(`/teams/${membership.teamId}`);
      revalidatePath("/teams");
      return {
        success: true,
        data: { membershipId: membership.id },
      };
    }

    // Transferência de capitania principal
    if (input.role === TeamMemberRole.CAPTAIN && !isTargetPrimaryCaptain) {
      if (!isActorPrimaryCaptain) {
        return {
          success: false,
          error:
            "Apenas o atual capitão principal pode transferir a capitania da equipe.",
        };
      }

      await prisma.$transaction(async (tx) => {
        await tx.team.update({
          where: { id: membership.teamId },
          data: { captainId: membership.userId },
        });

        await tx.teamMember.update({
          where: {
            teamId_userId: {
              teamId: membership.teamId,
              userId: currentUser.id,
            },
          },
          data: {
            role: TeamMemberRole.CO_CAPTAIN,
          },
        });

        await tx.teamMember.update({
          where: { id: membership.id },
          data: {
            role: TeamMemberRole.CAPTAIN,
            jerseyNumber:
              input.jerseyNumber !== undefined
                ? input.jerseyNumber
                : membership.jerseyNumber,
            position:
              input.position !== undefined
                ? input.position
                : membership.position,
          },
        });
      });

      revalidatePath(`/teams/${membership.teamId}`);
      return {
        success: true,
        data: { membershipId: membership.id },
      };
    }

    if (
      isTargetPrimaryCaptain &&
      input.role &&
      input.role !== TeamMemberRole.CAPTAIN
    ) {
      return {
        success: false,
        error:
          "Para alterar sua própria função, transfira a capitania para outro membro ativo.",
      };
    }

    if (
      input.role &&
      input.role !== TeamMemberRole.COACH &&
      membership.role === TeamMemberRole.COACH
    ) {
      await assertUserCanJoinTeamInSportAndChampionships({
        userId: membership.userId,
        teamId: membership.teamId,
        sportId: membership.team.sportId,
        role: input.role as TeamMemberRole,
      });
    }

    await prisma.teamMember.update({
      where: { id: membership.id },
      data: {
        role: input.role ? (input.role as TeamMemberRole) : membership.role,
        jerseyNumber:
          input.jerseyNumber !== undefined
            ? input.jerseyNumber
            : membership.jerseyNumber,
        position:
          input.position !== undefined ? input.position : membership.position,
      },
    });

    revalidatePath(`/teams/${membership.teamId}`);

    return {
      success: true,
      data: { membershipId: membership.id },
    };
  } catch (error) {
    return handleActionError<{ membershipId: string }>(error);
  }
}

/**
 * Permite que um atleta saia voluntariamente de uma equipe.
 */
export async function leaveTeamAction(
  teamId: string
): Promise<ActionResult<{ teamId: string }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, captainId: true },
    });

    if (!team) {
      return {
        success: false,
        error: "Equipe não encontrada.",
      };
    }

    if (team.captainId === currentUser.id) {
      return {
        success: false,
        error:
          "Você é o capitão principal desta equipe. Transfira a capitania para outro jogador antes de sair.",
      };
    }

    const membership = await prisma.teamMember.findUnique({
      where: {
        teamId_userId: {
          teamId: team.id,
          userId: currentUser.id,
        },
      },
    });

    if (!membership || membership.status !== TeamMemberStatus.ACTIVE) {
      return {
        success: false,
        error: "Você não é um membro ativo desta equipe.",
      };
    }

    await prisma.teamMember.update({
      where: { id: membership.id },
      data: {
        status: TeamMemberStatus.LEFT,
        role: TeamMemberRole.MEMBER,
      },
    });

    revalidatePath("/teams");
    revalidatePath(`/teams/${team.id}`);

    return {
      success: true,
      data: { teamId: team.id },
    };
  } catch (error) {
    return handleActionError<{ teamId: string }>(error);
  }
}

/**
 * Exclui definitivamente uma equipe (permitido ao capitão principal ou administrador)
 * caso não haja campeonatos em andamento ou partidas agendadas/ao vivo.
 */
export async function deleteTeamAction(
  rawInput: DeleteTeamInput
): Promise<ActionResult<{ teamId: string }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = deleteTeamSchema.parse(rawInput);

    const team = await prisma.team.findUnique({
      where: { id: input.teamId },
      select: {
        id: true,
        name: true,
        captainId: true,
      },
    });

    if (!team) {
      return {
        success: false,
        error: "Equipe não encontrada.",
      };
    }

    const isAdmin = hasRole(currentUser, UserRole.ADMIN, {
      allowAdminOverride: false,
    });

    if (team.captainId !== currentUser.id && !isAdmin) {
      throw new AuthError(
        "FORBIDDEN",
        "Apenas o capitão principal ou um administrador pode excluir esta equipe."
      );
    }

    const [activeRegCount, openMatchCount] = await Promise.all([
      prisma.championshipRegistration.count({
        where: {
          teamId: team.id,
          status: {
            in: [
              RegistrationStatus.APPROVED,
              RegistrationStatus.PENDING_APPROVAL,
              RegistrationStatus.PENDING_PAYMENT,
            ],
          },
          championship: {
            status: {
              in: [
                ChampionshipStatus.OPEN_REGISTRATION,
                ChampionshipStatus.IN_PROGRESS,
              ],
            },
          },
        },
      }),
      prisma.match.count({
        where: {
          OR: [{ homeTeamId: team.id }, { awayTeamId: team.id }],
          status: { in: [MatchStatus.SCHEDULED, MatchStatus.IN_PROGRESS] },
        },
      }),
    ]);

    if (activeRegCount > 0) {
      return {
        success: false,
        error:
          "Não é possível excluir uma equipe com inscrição ativa em campeonato aberto ou em andamento.",
      };
    }

    if (openMatchCount > 0) {
      return {
        success: false,
        error:
          "Não é possível excluir uma equipe com partidas agendadas ou em andamento.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.friendlyChallenge.updateMany({
        where: {
          OR: [{ challengerTeamId: team.id }, { challengedTeamId: team.id }],
          status: {
            in: [FriendlyStatus.OPEN, FriendlyStatus.PENDING_ACCEPTANCE],
          },
        },
        data: { status: FriendlyStatus.CANCELLED },
      });

      await tx.team.delete({
        where: { id: team.id },
      });
    });

    revalidatePath("/teams");
    revalidatePath("/feed");
    revalidatePath("/rankings");
    revalidatePath("/explore");

    return {
      success: true,
      data: { teamId: team.id },
    };
  } catch (error) {
    return handleActionError<{ teamId: string }>(error);
  }
}

/**
 * Atualiza o esquema tático (formação) e a lista de atletas titulares da equipe.
 */
export async function updateTeamLineupAction(
  rawInput: UpdateTeamLineupInput
): Promise<ActionResult<{ formation: string; startersCount: number }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = updateTeamLineupSchema.parse(rawInput);

    const team = await assertTeamLineupManager(input.teamId, currentUser.id);

    const allowedFormations = getFormationsForSport({
      sportSlug: team.sport.slug,
      teamSizeMin: team.sport.teamSizeMin,
      scoringType: team.sport.scoringType,
    });

    const selectedFormation = allowedFormations.find(
      (f) => f.code === input.formation
    );

    if (!selectedFormation) {
      return {
        success: false,
        error: "Esquema tático inválido para a modalidade desta equipe.",
      };
    }

    const validSlotSet = new Set(
      selectedFormation.slots.map((s) => s.slotIndex)
    );
    for (const starter of input.starters) {
      if (!validSlotSet.has(starter.lineupSlot)) {
        return {
          success: false,
          error: "Um dos slots informados não pertence à formação escolhida.",
        };
      }
    }

    if (input.starters.length > 0) {
      const starterMemberIds = input.starters.map((s) => s.memberId);
      const validMembers = await prisma.teamMember.findMany({
        where: {
          id: { in: starterMemberIds },
          teamId: team.id,
          status: TeamMemberStatus.ACTIVE,
          role: { not: TeamMemberRole.COACH },
        },
        select: { id: true },
      });

      if (validMembers.length !== starterMemberIds.length) {
        return {
          success: false,
          error:
            "Todos os titulares precisam ser atletas ativos desta equipe (técnicos não podem ocupar slots em campo).",
        };
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.team.update({
        where: { id: team.id },
        data: { formation: selectedFormation.code },
      });

      await tx.teamMember.updateMany({
        where: { teamId: team.id },
        data: {
          isStarter: false,
          lineupSlot: null,
        },
      });

      for (const starter of input.starters) {
        await tx.teamMember.update({
          where: { id: starter.memberId },
          data: {
            isStarter: true,
            lineupSlot: starter.lineupSlot,
          },
        });
      }
    });

    revalidatePath(`/teams/${team.id}`);

    return {
      success: true,
      data: {
        formation: selectedFormation.code,
        startersCount: input.starters.length,
      },
    };
  } catch (error) {
    return handleActionError<{ formation: string; startersCount: number }>(
      error
    );
  }
}