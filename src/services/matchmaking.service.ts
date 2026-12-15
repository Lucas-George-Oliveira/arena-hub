import {
  ChampionshipStatus,
  FeedPostType,
  FriendlyStatus,
  MatchStatus,
  MatchType,
  Prisma,
  RegistrationStatus,
  SkillLevel,
  TeamMemberRole,
  TeamMemberStatus,
} from "@/generated/prisma/client";
import { resolveOfficialCityName } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import {
  applyMatchStatsToPlayers,
  ensurePlayerSportProfile,
  type MatchPlayerContribution,
} from "@/services/gamification.service";

type DbClient = Prisma.TransactionClient | typeof prisma;

const SKILL_RANK: Record<SkillLevel, number> = {
  BEGINNER: 1,
  INTERMEDIATE: 2,
  ADVANCED: 3,
  COMPETITIVE: 4,
};

function slugifyBase(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

export async function generateUniqueTeamSlug(
  name: string,
  db: DbClient = prisma
): Promise<string> {
  const base = slugifyBase(name) || "equipe";
  let candidate = base;
  let suffix = 2;

  while (true) {
    const existing = await db.team.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }

    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

/**
 * Verifica se o usuário possui autoridade de gestão (Capitão ou Co-Capitão ativo) na equipe.
 */
export async function assertTeamManager(
  teamId: string,
  userId: string,
  db: DbClient = prisma
) {
  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      members: {
        where: {
          userId,
          status: TeamMemberStatus.ACTIVE,
        },
        select: {
          role: true,
        },
      },
    },
  });

  if (!team) {
    throw new Error("Equipe não encontrada.");
  }

  const isCaptain = team.captainId === userId;
  const isCoCaptain = team.members.some(
    (m) =>
      m.role === TeamMemberRole.CAPTAIN || m.role === TeamMemberRole.CO_CAPTAIN
  );

  if (!isCaptain && !isCoCaptain) {
    throw new Error(
      "Apenas o capitão ou co-capitão ativo desta equipe pode realizar esta operação."
    );
  }

  return team;
}

/**
 * Verifica autoridade para edição da prancheta tática e escalação (Capitão, Co-Capitão ou Técnico).
 */
export async function assertTeamLineupManager(
  teamId: string,
  userId: string,
  db: DbClient = prisma
) {
  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      sport: {
        select: {
          slug: true,
          teamSizeMin: true,
          scoringType: true,
        },
      },
      members: {
        where: {
          userId,
          status: TeamMemberStatus.ACTIVE,
        },
        select: {
          role: true,
        },
      },
    },
  });

  if (!team) {
    throw new Error("Equipe não encontrada.");
  }

  const isCaptain = team.captainId === userId;
  const hasTacticalRole = team.members.some(
    (m) =>
      m.role === TeamMemberRole.CAPTAIN ||
      m.role === TeamMemberRole.CO_CAPTAIN ||
      m.role === TeamMemberRole.COACH
  );

  if (!isCaptain && !hasTacticalRole) {
    throw new Error(
      "Apenas o capitão, co-capitão ou técnico ativo pode alterar a escalação tática."
    );
  }

  return team;
}

/**
 * Garante as regras de elegibilidade de elenco por modalidade e campeonato:
 * 1) Um atleta (CAPTAIN, CO_CAPTAIN ou MEMBER) só pode integrar 1 equipe ativa por modalidade.
 * 2) Um técnico (COACH) pode atuar em várias equipes da modalidade, desde que seja atleta em no máximo 1.
 * 3) Nenhum usuário (seja atleta ou técnico) pode participar de mais de uma equipe no mesmo campeonato.
 */
export async function assertUserCanJoinTeamInSportAndChampionships(params: {
  userId: string;
  teamId?: string;
  sportId: string;
  role: TeamMemberRole;
  db?: DbClient;
}) {
  const { userId, teamId, sportId, role, db = prisma } = params;

  if (role !== TeamMemberRole.COACH) {
    const existingPlayerMembership = await db.teamMember.findFirst({
      where: {
        userId,
        status: TeamMemberStatus.ACTIVE,
        role: { not: TeamMemberRole.COACH },
        ...(teamId ? { teamId: { not: teamId } } : {}),
        team: {
          sportId,
        },
      },
      include: {
        team: { select: { name: true } },
      },
    });

    if (existingPlayerMembership) {
      throw new Error(
        `Limite por modalidade: você/o atleta já participa da equipe "${existingPlayerMembership.team.name}" como jogador nesta modalidade. Apenas técnicos podem atuar em mais de uma equipe.`
      );
    }
  }

  if (teamId) {
    const teamActiveRegistrations = await db.championshipRegistration.findMany({
      where: {
        teamId,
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
      select: {
        championshipId: true,
        championship: { select: { name: true } },
      },
    });

    if (teamActiveRegistrations.length > 0) {
      const champIds = teamActiveRegistrations.map((r) => r.championshipId);
      const conflictMembership = await db.teamMember.findFirst({
        where: {
          userId,
          status: TeamMemberStatus.ACTIVE,
          teamId: { not: teamId },
          team: {
            champRegistrations: {
              some: {
                championshipId: { in: champIds },
                status: {
                  in: [
                    RegistrationStatus.APPROVED,
                    RegistrationStatus.PENDING_APPROVAL,
                    RegistrationStatus.PENDING_PAYMENT,
                  ],
                },
              },
            },
          },
        },
        include: {
          team: { select: { name: true } },
        },
      });

      if (conflictMembership) {
        throw new Error(
          `Conflito de campeonato: este usuário já participa da equipe "${conflictMembership.team.name}" no mesmo campeonato ativo (não é permitido atuar por duas equipes no mesmo torneio, nem como técnico).`
        );
      }
    }
  }
}

/**
 * Impede que uma equipe seja inscrita ou aprovada em um campeonato se qualquer
 * membro ativo (jogador ou técnico) já integrar outra equipe participante do torneio.
 */
export async function assertTeamMembersNoChampionshipConflict(
  teamId: string,
  championshipId: string,
  db: DbClient = prisma
) {
  const activeMembers = await db.teamMember.findMany({
    where: {
      teamId,
      status: TeamMemberStatus.ACTIVE,
    },
    select: {
      userId: true,
      user: { select: { fullName: true } },
    },
  });

  if (activeMembers.length === 0) return;

  const memberIds = activeMembers.map((m) => m.userId);

  const conflictingMembership = await db.teamMember.findFirst({
    where: {
      userId: { in: memberIds },
      status: TeamMemberStatus.ACTIVE,
      teamId: { not: teamId },
      team: {
        champRegistrations: {
          some: {
            championshipId,
            status: {
              in: [
                RegistrationStatus.APPROVED,
                RegistrationStatus.PENDING_APPROVAL,
                RegistrationStatus.PENDING_PAYMENT,
              ],
            },
          },
        },
      },
    },
    include: {
      user: { select: { fullName: true } },
      team: { select: { name: true } },
    },
  });

  if (conflictingMembership) {
    throw new Error(
      `Conflito de elenco no campeonato: ${conflictingMembership.user.fullName} já participa da equipe "${conflictingMembership.team.name}" neste mesmo campeonato (jogador ou técnico não pode atuar por duas equipes no mesmo torneio).`
    );
  }
}

/**
 * Cria uma equipe ou atlética universitária, vincula o criador como capitão ativo
 * e garante o perfil esportivo dele na modalidade.
 */
export async function createTeamWithCaptain(params: {
  captainId: string;
  name: string;
  sportId: string;
  city: string;
  state: string;
  skillLevel: SkillLevel;
  description?: string | null;
  logoUrl?: string | null;
  isUniversityAthletic?: boolean;
  universityName?: string | null;
  publishRecruitingPost?: boolean;
}) {
  const {
    captainId,
    name,
    sportId,
    city,
    state,
    skillLevel,
    description,
    logoUrl,
    isUniversityAthletic = false,
    universityName,
    publishRecruitingPost = false,
  } = params;

  const sport = await prisma.sport.findFirst({
    where: { id: sportId, isActive: true },
    select: { id: true, name: true },
  });

  if (!sport) {
    throw new Error("Modalidade esportiva não encontrada ou inativa.");
  }

  await assertUserCanJoinTeamInSportAndChampionships({
    userId: captainId,
    sportId: sport.id,
    role: TeamMemberRole.CAPTAIN,
  });

  return prisma.$transaction(async (tx) => {
    const slug = await generateUniqueTeamSlug(name, tx);

    const team = await tx.team.create({
      data: {
        name: name.trim(),
        slug,
        sportId: sport.id,
        captainId,
        city: city.trim(),
        state: state.trim().toUpperCase(),
        skillLevel,
        description: description ?? null,
        logoUrl: logoUrl ?? null,
        isUniversityAthletic,
        universityName: isUniversityAthletic ? universityName ?? null : null,
      },
    });

    await tx.teamMember.create({
      data: {
        teamId: team.id,
        userId: captainId,
        role: TeamMemberRole.CAPTAIN,
        status: TeamMemberStatus.ACTIVE,
      },
    });

    await ensurePlayerSportProfile(captainId, sport.id, tx);

    if (publishRecruitingPost) {
      await tx.feedPost.create({
        data: {
          authorId: captainId,
          type: FeedPostType.TEAM_RECRUITING,
          title: `Nova equipe na área: ${team.name} (${sport.name})`,
          content:
            description?.trim() ||
            `A equipe ${team.name} está recrutando atletas e disponível para amistosos em ${team.city}/${team.state}.`,
          imageUrl: team.logoUrl,
          city: team.city,
          state: team.state,
          sportId: sport.id,
        },
      });
    }

    return team;
  });
}

/**
 * Busca equipes e atléticas compatíveis para convite direto de amistosos,
 * calculando um índice de compatibilidade por nível competitivo, rating e perfil universitário.
 */
export async function findCompatibleOpponents(params: {
  requestingTeamId: string;
  city?: string;
  state?: string;
  skillLevel?: SkillLevel;
  onlyUniversityAthletics?: boolean;
  limit?: number;
}) {
  const {
    requestingTeamId,
    city,
    state,
    skillLevel,
    onlyUniversityAthletics = false,
    limit = 20,
  } = params;

  const baseTeam = await prisma.team.findUnique({
    where: { id: requestingTeamId },
    select: {
      id: true,
      sportId: true,
      city: true,
      state: true,
      skillLevel: true,
      ratingPoints: true,
      isUniversityAthletic: true,
    },
  });

  if (!baseTeam) {
    throw new Error("Equipe de referência não encontrada.");
  }

  const targetCity = (city ?? baseTeam.city).trim();
  const targetState = (state ?? baseTeam.state).trim().toUpperCase();

  const candidates = await prisma.team.findMany({
    where: {
      id: { not: baseTeam.id },
      sportId: baseTeam.sportId,
      city: { equals: targetCity, mode: "insensitive" },
      state: targetState,
      ...(skillLevel ? { skillLevel } : {}),
      ...(onlyUniversityAthletics ? { isUniversityAthletic: true } : {}),
    },
    include: {
      captain: {
        select: {
          id: true,
          fullName: true,
          username: true,
          avatarUrl: true,
        },
      },
      _count: {
        select: {
          members: {
            where: { status: TeamMemberStatus.ACTIVE },
          },
        },
      },
    },
    take: limit * 2,
  });

  const scoredCandidates = candidates.map((candidate) => {
    const skillDiff = Math.abs(
      SKILL_RANK[baseTeam.skillLevel] - SKILL_RANK[candidate.skillLevel]
    );
    const ratingDiff = Math.abs(baseTeam.ratingPoints - candidate.ratingPoints);

    // Pontuação máxima = 100
    const skillScore = Math.max(0, 45 - skillDiff * 15);
    const ratingScore = Math.max(0, 40 - Math.floor(ratingDiff / 15));
    const athleticBonus =
      baseTeam.isUniversityAthletic === candidate.isUniversityAthletic ? 15 : 5;

    const compatibilityScore = Math.min(
      100,
      skillScore + ratingScore + athleticBonus
    );

    return {
      team: candidate,
      compatibilityScore,
      ratingDifference: ratingDiff,
    };
  });

  scoredCandidates.sort((a, b) => b.compatibilityScore - a.compatibilityScore);

  return scoredCandidates.slice(0, limit);
}

/**
 * Lista desafios de amistosos abertos no mural regional ou direcionados às equipes do usuário.
 */
export async function listFriendlyChallenges(params: {
  city?: string;
  state?: string;
  sportId?: string;
  skillLevel?: SkillLevel;
  dateFrom?: Date;
  dateTo?: Date;
  userTeamIds?: string[];
  limit?: number;
}) {
  const {
    city,
    state,
    sportId,
    skillLevel,
    dateFrom,
    dateTo,
    userTeamIds = [],
    limit = 20,
  } = params;

  const now = new Date();

  return prisma.friendlyChallenge.findMany({
    where: {
      ...(city ? { city: { equals: city.trim(), mode: "insensitive" } } : {}),
      ...(state ? { state: state.trim().toUpperCase() } : {}),
      ...(sportId ? { sportId } : {}),
      ...(skillLevel ? { skillLevel } : {}),
      proposedDate: {
        gte: dateFrom && dateFrom > now ? dateFrom : now,
        ...(dateTo ? { lte: dateTo } : {}),
      },
      OR: [
        { status: FriendlyStatus.OPEN },
        ...(userTeamIds.length > 0
          ? [
              {
                status: FriendlyStatus.PENDING_ACCEPTANCE,
                OR: [
                  { challengerTeamId: { in: userTeamIds } },
                  { challengedTeamId: { in: userTeamIds } },
                ],
              },
            ]
          : []),
      ],
    },
    include: {
      sport: true,
      challengerTeam: {
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          skillLevel: true,
          ratingPoints: true,
          isUniversityAthletic: true,
          universityName: true,
        },
      },
      challengedTeam: {
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          skillLevel: true,
        },
      },
      proposedVenue: {
        select: {
          id: true,
          name: true,
          slug: true,
          address: true,
          neighborhood: true,
        },
      },
    },
    orderBy: [{ proposedDate: "asc" }, { createdAt: "desc" }],
    take: limit,
  });
}

/**
 * Cria uma proposta de partida amistosa (aberta no mural ou direcionada a um adversário).
 */
export async function createFriendlyChallenge(params: {
  actorUserId: string;
  challengerTeamId: string;
  challengedTeamId?: string | null;
  proposedVenueId?: string | null;
  city: string;
  state: string;
  proposedDate: Date;
  skillLevel: SkillLevel;
  notes?: string | null;
}) {
  const {
    actorUserId,
    challengerTeamId,
    challengedTeamId,
    proposedVenueId,
    city,
    state,
    proposedDate,
    skillLevel,
    notes,
  } = params;

  const challengerTeam = await assertTeamManager(challengerTeamId, actorUserId);

  if (challengedTeamId) {
    if (challengedTeamId === challengerTeam.id) {
      throw new Error("Uma equipe não pode desafiar a si mesma.");
    }

    const targetTeam = await prisma.team.findUnique({
      where: { id: challengedTeamId },
      select: { id: true, sportId: true },
    });

    if (!targetTeam) {
      throw new Error("A equipe adversária informada não foi encontrada.");
    }

    if (targetTeam.sportId !== challengerTeam.sportId) {
      throw new Error(
        "A equipe adversária pertence a uma modalidade diferente da sua equipe."
      );
    }
  }

  if (proposedVenueId) {
    const venue = await prisma.venue.findUnique({
      where: { id: proposedVenueId },
      select: { id: true },
    });

    if (!venue) {
      throw new Error("A arena/quadra sugerida não foi encontrada.");
    }
  }

  const resolvedLocation = await resolveOfficialCityName(city, state);

  return prisma.friendlyChallenge.create({
    data: {
      sportId: challengerTeam.sportId,
      challengerTeamId: challengerTeam.id,
      challengedTeamId: challengedTeamId ?? null,
      proposedVenueId: proposedVenueId ?? null,
      city: resolvedLocation.city,
      state: resolvedLocation.state,
      proposedDate,
      skillLevel,
      notes: notes ?? null,
      status: challengedTeamId
        ? FriendlyStatus.PENDING_ACCEPTANCE
        : FriendlyStatus.OPEN,
    },
    include: {
      sport: true,
      challengerTeam: true,
      challengedTeam: true,
      proposedVenue: true,
    },
  });
}

/**
 * Aceita um desafio amistoso aberto ou direcionado, gerando automaticamente
 * a partida agendada (Match) entre as duas equipes.
 */
export async function acceptFriendlyChallenge(params: {
  actorUserId: string;
  challengeId: string;
  acceptingTeamId: string;
  confirmedVenueId?: string | null;
  confirmedDate?: Date;
}) {
  const {
    actorUserId,
    challengeId,
    acceptingTeamId,
    confirmedVenueId,
    confirmedDate,
  } = params;

  const acceptingTeam = await assertTeamManager(acceptingTeamId, actorUserId);

  return prisma.$transaction(async (tx) => {
    const challenge = await tx.friendlyChallenge.findUnique({
      where: { id: challengeId },
      include: {
        challengerTeam: true,
      },
    });

    if (!challenge) {
      throw new Error("Desafio amistoso não encontrado.");
    }

    if (
      challenge.status !== FriendlyStatus.OPEN &&
      challenge.status !== FriendlyStatus.PENDING_ACCEPTANCE
    ) {
      throw new Error(
        "Este desafio não está mais disponível para aceite."
      );
    }

    if (challenge.challengerTeamId === acceptingTeam.id) {
      throw new Error(
        "A própria equipe desafiante não pode aceitar o próprio desafio."
      );
    }

    if (challenge.sportId !== acceptingTeam.sportId) {
      throw new Error(
        "A equipe selecionada não corresponde à modalidade deste desafio."
      );
    }

    if (
      challenge.status === FriendlyStatus.PENDING_ACCEPTANCE &&
      challenge.challengedTeamId &&
      challenge.challengedTeamId !== acceptingTeam.id
    ) {
      throw new Error(
        "Este convite de amistoso foi direcionado exclusivamente a outra equipe."
      );
    }

    const finalVenueId =
      confirmedVenueId !== undefined
        ? confirmedVenueId
        : challenge.proposedVenueId;

    const finalDate = confirmedDate ?? challenge.proposedDate;

    const match = await tx.match.create({
      data: {
        type: MatchType.FRIENDLY,
        sportId: challenge.sportId,
        venueId: finalVenueId ?? null,
        homeTeamId: challenge.challengerTeamId,
        awayTeamId: acceptingTeam.id,
        scheduledAt: finalDate,
        status: MatchStatus.SCHEDULED,
      },
    });

    const updatedChallenge = await tx.friendlyChallenge.update({
      where: { id: challenge.id },
      data: {
        challengedTeamId: acceptingTeam.id,
        proposedVenueId: finalVenueId ?? null,
        proposedDate: finalDate,
        status: FriendlyStatus.ACCEPTED,
        matchId: match.id,
      },
      include: {
        sport: true,
        challengerTeam: true,
        challengedTeam: true,
        proposedVenue: true,
        match: true,
      },
    });

    return updatedChallenge;
  });
}

/**
 * Encerra uma partida amistosa, salva a súmula e estatísticas individuais,
 * atualiza histórico/rating das equipes, desbloqueia badges e publica no feed local.
 */
export async function finalizeFriendlyMatchResult(params: {
  actorUserId: string;
  matchId: string;
  homeScore: number;
  awayScore: number;
  venueId?: string | null;
  mvpPlayerId?: string | null;
  scoresheetNotes?: string | null;
  playerStats: MatchPlayerContribution[];
}) {
  const {
    actorUserId,
    matchId,
    homeScore,
    awayScore,
    venueId,
    mvpPlayerId,
    scoresheetNotes,
    playerStats,
  } = params;

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      sport: true,
      homeTeam: true,
      awayTeam: true,
      friendlyChallenge: true,
    },
  });

  if (!match) {
    throw new Error("Partida não encontrada.");
  }

  if (match.type !== MatchType.FRIENDLY) {
    throw new Error(
      "Esta operação é exclusiva para partidas amistosas. Use o motor de campeonatos para jogos de torneio."
    );
  }

  if (match.status === MatchStatus.FINISHED) {
    throw new Error("O placar e a súmula desta partida já foram encerrados.");
  }

  if (match.status === MatchStatus.CANCELLED) {
    throw new Error("Não é possível lançar placar para uma partida cancelada.");
  }

  if (!match.homeTeamId || !match.awayTeamId || !match.homeTeam || !match.awayTeam) {
    throw new Error("A partida não possui ambas as equipes vinculadas.");
  }

  // Garante que quem lança o resultado é capitão/co-capitão de uma das equipes participantes
  let isAuthorizedManager = false;
  for (const teamId of [match.homeTeamId, match.awayTeamId]) {
    try {
      await assertTeamManager(teamId, actorUserId);
      isAuthorizedManager = true;
      break;
    } catch {
      // Verifica a próxima equipe
    }
  }

  if (!isAuthorizedManager) {
    throw new Error(
      "Apenas capitães ou co-capitães das equipes envolvidas podem registrar o placar deste amistoso."
    );
  }

  const validTeamIds = new Set([match.homeTeamId, match.awayTeamId]);
  const filteredStats = playerStats.filter((stat) =>
    validTeamIds.has(stat.teamId)
  );

  if (
    mvpPlayerId &&
    filteredStats.length > 0 &&
    !filteredStats.some((s) => s.userId === mvpPlayerId && s.attended)
  ) {
    throw new Error(
      "O jogador eleito MVP precisa constar como presente na súmula da partida."
    );
  }

  return prisma.$transaction(async (tx) => {
    const resolvedVenueId =
      venueId !== undefined ? venueId : match.venueId;

    const updatedMatch = await tx.match.update({
      where: { id: match.id },
      data: {
        homeScore,
        awayScore,
        venueId: resolvedVenueId ?? null,
        mvpPlayerId: mvpPlayerId ?? null,
        scoresheetNotes: scoresheetNotes ?? null,
        status: MatchStatus.FINISHED,
      },
    });

    if (match.friendlyChallenge) {
      await tx.friendlyChallenge.update({
        where: { id: match.friendlyChallenge.id },
        data: {
          status: FriendlyStatus.COMPLETED,
        },
      });
    }

    if (filteredStats.length > 0) {
      await tx.matchPlayerStat.deleteMany({
        where: { matchId: match.id },
      });

      await tx.matchPlayerStat.createMany({
        data: filteredStats.map((stat) => ({
          matchId: match.id,
          userId: stat.userId,
          teamId: stat.teamId,
          attended: stat.attended,
          goalsOrPoints: stat.goalsOrPoints,
          assists: stat.assists,
          savesOrBlocks: stat.savesOrBlocks,
          setsWon: stat.setsWon ?? 0,
          yellowCards: stat.yellowCards ?? 0,
          redCards: stat.redCards ?? 0,
          isMvp: Boolean(stat.isMvp || mvpPlayerId === stat.userId),
        })),
      });
    }

    const awardedBadges = await applyMatchStatsToPlayers(
      {
        matchId: match.id,
        sportId: match.sportId,
        homeTeamId: match.homeTeamId!,
        awayTeamId: match.awayTeamId!,
        homeScore,
        awayScore,
        mvpPlayerId: mvpPlayerId ?? null,
        playerStats: filteredStats,
      },
      tx
    );

    // Atualização de histórico e rating Elo simplificado das duas equipes
    const homeWon = homeScore > awayScore;
    const awayWon = awayScore > homeScore;
    const isDraw = homeScore === awayScore;

    const expectedHome =
      1 /
      (1 +
        Math.pow(
          10,
          (match.awayTeam!.ratingPoints - match.homeTeam!.ratingPoints) / 400
        ));
    const actualHome = homeWon ? 1 : isDraw ? 0.5 : 0;
    const kFactor = 24;
    const homeDelta = Math.round(kFactor * (actualHome - expectedHome));

    await tx.team.update({
      where: { id: match.homeTeamId! },
      data: {
        wins: homeWon ? { increment: 1 } : undefined,
        draws: isDraw ? { increment: 1 } : undefined,
        losses: awayWon ? { increment: 1 } : undefined,
        goalsFor: { increment: homeScore },
        goalsAgainst: { increment: awayScore },
        ratingPoints: Math.max(
          100,
          match.homeTeam!.ratingPoints + homeDelta
        ),
      },
    });

    await tx.team.update({
      where: { id: match.awayTeamId! },
      data: {
        wins: awayWon ? { increment: 1 } : undefined,
        draws: isDraw ? { increment: 1 } : undefined,
        losses: homeWon ? { increment: 1 } : undefined,
        goalsFor: { increment: awayScore },
        goalsAgainst: { increment: homeScore },
        ratingPoints: Math.max(
          100,
          match.awayTeam!.ratingPoints - homeDelta
        ),
      },
    });

    await tx.feedPost.create({
      data: {
        authorId: actorUserId,
        type: FeedPostType.MATCH_RESULT,
        title: `Amistoso Encerrado: ${match.homeTeam!.name} ${homeScore} x ${awayScore} ${match.awayTeam!.name}`,
        content:
          scoresheetNotes?.trim() ||
          `Partida amistosa de ${match.sport.name} finalizada com placar de ${homeScore} a ${awayScore}.`,
        city: match.homeTeam!.city,
        state: match.homeTeam!.state,
        sportId: match.sportId,
        matchId: match.id,
        venueId: resolvedVenueId ?? null,
      },
    });

    return {
      match: updatedMatch,
      awardedBadges,
    };
  });
}