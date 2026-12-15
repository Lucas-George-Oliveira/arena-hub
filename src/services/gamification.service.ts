import {
  FeedPostType,
  MatchStatus,
  MatchType,
  Prisma,
  type Badge,
  type UserBadge,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface MatchPlayerContribution {
  userId: string;
  teamId: string;
  attended: boolean;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  setsWon?: number;
  yellowCards?: number;
  redCards?: number;
  isMvp?: boolean;
}

export interface AwardedBadgeSummary {
  userId: string;
  badge: Badge;
  userBadge: UserBadge;
}

/**
 * Garante que o atleta possua um perfil estatístico na modalidade antes de acumular métricas.
 */
export async function ensurePlayerSportProfile(
  userId: string,
  sportId: string,
  db: DbClient = prisma
) {
  return db.playerSportProfile.upsert({
    where: {
      userId_sportId: {
        userId,
        sportId,
      },
    },
    update: {},
    create: {
      userId,
      sportId,
    },
  });
}

/**
 * Atualiza estatísticas acumuladas dos atletas após o encerramento de uma partida
 * e dispara a verificação automática de badges desbloqueadas.
 */
export async function applyMatchStatsToPlayers(
  params: {
    matchId: string;
    sportId: string;
    homeTeamId: string;
    awayTeamId: string;
    homeScore: number;
    awayScore: number;
    mvpPlayerId?: string | null;
    playerStats: MatchPlayerContribution[];
  },
  db: DbClient = prisma
): Promise<AwardedBadgeSummary[]> {
  const {
    sportId,
    homeTeamId,
    awayTeamId,
    homeScore,
    awayScore,
    mvpPlayerId,
    playerStats,
  } = params;

  const awardedAll: AwardedBadgeSummary[] = [];
  const attendingPlayers = playerStats.filter((item) => item.attended);

  for (const stat of attendingPlayers) {
    await ensurePlayerSportProfile(stat.userId, sportId, db);

    const isHome = stat.teamId === homeTeamId;
    const isAway = stat.teamId === awayTeamId;

    let isWin = false;
    let isDraw = false;
    let isLoss = false;

    if (homeScore === awayScore) {
      isDraw = true;
    } else if (isHome) {
      isWin = homeScore > awayScore;
      isLoss = homeScore < awayScore;
    } else if (isAway) {
      isWin = awayScore > homeScore;
      isLoss = awayScore < homeScore;
    }

    const earnedMvp = Boolean(stat.isMvp || mvpPlayerId === stat.userId);
    const ratingDelta =
      (isWin ? 15 : isDraw ? 5 : -8) +
      stat.goalsOrPoints * 2 +
      stat.assists * 1 +
      (earnedMvp ? 10 : 0);

    const currentProfile = await db.playerSportProfile.findUniqueOrThrow({
      where: {
        userId_sportId: {
          userId: stat.userId,
          sportId,
        },
      },
    });

    const nextRating = Math.max(100, currentProfile.ratingPoints + ratingDelta);

    await db.playerSportProfile.update({
      where: {
        userId_sportId: {
          userId: stat.userId,
          sportId,
        },
      },
      data: {
        matchesPlayed: { increment: 1 },
        wins: isWin ? { increment: 1 } : undefined,
        draws: isDraw ? { increment: 1 } : undefined,
        losses: isLoss ? { increment: 1 } : undefined,
        goalsOrPoints: { increment: stat.goalsOrPoints },
        assists: { increment: stat.assists },
        savesOrBlocks: { increment: stat.savesOrBlocks },
        mvpCount: earnedMvp ? { increment: 1 } : undefined,
        ratingPoints: nextRating,
      },
    });

    const newlyAwarded = await evaluateAndAwardBadgesForUser(
      {
        userId: stat.userId,
        sportId,
      },
      db
    );

    awardedAll.push(...newlyAwarded);
  }

  return awardedAll;
}

/**
 * Registra participação e título de campeonato para os elencos envolvidos
 * e avalia conquistas de campeão / campeão invicto.
 */
export async function recordChampionshipCompletionForPlayers(
  params: {
    championshipId: string;
    sportId: string;
    championTeamId: string;
    championLossesCount: number;
    participatingUserIds: string[];
    championUserIds: string[];
  },
  db: DbClient = prisma
): Promise<AwardedBadgeSummary[]> {
  const {
    championshipId,
    sportId,
    championLossesCount,
    participatingUserIds,
    championUserIds,
  } = params;

  const uniqueParticipants = Array.from(new Set(participatingUserIds));
  const championSet = new Set(championUserIds);
  const awardedAll: AwardedBadgeSummary[] = [];

  for (const userId of uniqueParticipants) {
    await ensurePlayerSportProfile(userId, sportId, db);
    const isChampion = championSet.has(userId);

    await db.playerSportProfile.update({
      where: {
        userId_sportId: {
          userId,
          sportId,
        },
      },
      data: {
        championshipsPlayed: { increment: 1 },
        titlesWon: isChampion ? { increment: 1 } : undefined,
        ratingPoints: isChampion ? { increment: 50 } : { increment: 10 },
      },
    });

    const newlyAwarded = await evaluateAndAwardBadgesForUser(
      {
        userId,
        sportId,
        championshipContext: isChampion
          ? {
              championshipId,
              wonTitle: true,
              unbeaten: championLossesCount === 0,
            }
          : undefined,
      },
      db
    );

    awardedAll.push(...newlyAwarded);
  }

  return awardedAll;
}

/**
 * Avalia todas as regras de badges elegíveis para um usuário e concede as conquistas inéditas,
 * publicando automaticamente um card comemorativo no feed local.
 */
export async function evaluateAndAwardBadgesForUser(
  params: {
    userId: string;
    sportId: string;
    championshipContext?: {
      championshipId: string;
      wonTitle: boolean;
      unbeaten: boolean;
    };
  },
  db: DbClient = prisma
): Promise<AwardedBadgeSummary[]> {
  const { userId, sportId, championshipContext } = params;

  const [
    user,
    sportProfile,
    globalFriendliesCount,
    sportFriendliesCount,
    candidateBadges,
    existingUserBadges,
  ] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, city: true, state: true },
    }),
    db.playerSportProfile.findUnique({
      where: { userId_sportId: { userId, sportId } },
    }),
    db.matchPlayerStat.count({
      where: {
        userId,
        attended: true,
        match: {
          type: MatchType.FRIENDLY,
          status: MatchStatus.FINISHED,
        },
      },
    }),
    db.matchPlayerStat.count({
      where: {
        userId,
        attended: true,
        match: {
          sportId,
          type: MatchType.FRIENDLY,
          status: MatchStatus.FINISHED,
        },
      },
    }),
    db.badge.findMany({
      where: {
        OR: [{ sportId: null }, { sportId }],
      },
    }),
    db.userBadge.findMany({
      where: { userId },
      select: { badgeId: true, championshipId: true },
    }),
  ]);

  if (!user || !sportProfile) {
    return [];
  }

  const awardedBadges: AwardedBadgeSummary[] = [];

  for (const badge of candidateBadges) {
    const isChampionshipBadge =
      badge.criteriaType === "CHAMPIONSHIP_TITLE" ||
      badge.criteriaType === "UNBEATEN_CHAMPION";

    const alreadyUnlocked = isChampionshipBadge
      ? existingUserBadges.some(
          (ub) =>
            ub.badgeId === badge.id &&
            ub.championshipId === (championshipContext?.championshipId ?? null)
        )
      : existingUserBadges.some((ub) => ub.badgeId === badge.id);

    if (alreadyUnlocked) {
      continue;
    }

    let meetsCriteria = false;

    switch (badge.criteriaType) {
      case "MATCHES_PLAYED":
        meetsCriteria = sportProfile.matchesPlayed >= badge.criteriaThreshold;
        break;
      case "WINS_TOTAL":
        meetsCriteria = sportProfile.wins >= badge.criteriaThreshold;
        break;
      case "FRIENDLIES_PLAYED":
        meetsCriteria =
          (badge.sportId ? sportFriendliesCount : globalFriendliesCount) >=
          badge.criteriaThreshold;
        break;
      case "GOALS_OR_POINTS_TOTAL":
        meetsCriteria = sportProfile.goalsOrPoints >= badge.criteriaThreshold;
        break;
      case "ASSISTS_TOTAL":
        meetsCriteria = sportProfile.assists >= badge.criteriaThreshold;
        break;
      case "SAVES_OR_BLOCKS_TOTAL":
        meetsCriteria = sportProfile.savesOrBlocks >= badge.criteriaThreshold;
        break;
      case "MVP_COUNT":
        meetsCriteria = sportProfile.mvpCount >= badge.criteriaThreshold;
        break;
      case "CHAMPIONSHIP_TITLE":
        meetsCriteria = Boolean(championshipContext?.wonTitle);
        break;
      case "UNBEATEN_CHAMPION":
        meetsCriteria = Boolean(
          championshipContext?.wonTitle && championshipContext?.unbeaten
        );
        break;
      default:
        meetsCriteria = false;
    }

    if (!meetsCriteria) {
      continue;
    }

    const userBadge = await db.userBadge.create({
      data: {
        userId,
        badgeId: badge.id,
        championshipId: isChampionshipBadge
          ? championshipContext?.championshipId
          : null,
      },
    });

    await db.feedPost.create({
      data: {
        authorId: user.id,
        type: FeedPostType.BADGE_EARNED,
        title: `${user.fullName} desbloqueou a conquista "${badge.name}"!`,
        content: badge.description,
        city: user.city,
        state: user.state,
        sportId,
        badgeId: badge.id,
        championshipId: isChampionshipBadge
          ? championshipContext?.championshipId
          : null,
      },
    });

    awardedBadges.push({
      userId,
      badge,
      userBadge,
    });
  }

  return awardedBadges;
}

/**
 * Monta a visão consolidada e gamificada do atleta para exibição no perfil público.
 */
export async function getGamifiedAthleteProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      sportProfiles: {
        include: {
          sport: true,
        },
        orderBy: {
          ratingPoints: "desc",
        },
      },
      badges: {
        include: {
          badge: true,
          championship: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
        orderBy: {
          awardedAt: "desc",
        },
      },
      teamMemberships: {
        where: {
          status: "ACTIVE",
        },
        include: {
          team: {
            include: {
              sport: true,
            },
          },
        },
      },
      matchStats: {
        where: {
          attended: true,
          match: {
            status: MatchStatus.FINISHED,
          },
        },
        include: {
          match: {
            include: {
              sport: true,
              homeTeam: { select: { id: true, name: true, logoUrl: true } },
              awayTeam: { select: { id: true, name: true, logoUrl: true } },
            },
          },
        },
        orderBy: {
          match: {
            scheduledAt: "desc",
          },
        },
        take: 10,
      },
    },
  });

  if (!user) {
    return null;
  }

  const totals = user.sportProfiles.reduce(
    (acc, profile) => ({
      matchesPlayed: acc.matchesPlayed + profile.matchesPlayed,
      wins: acc.wins + profile.wins,
      draws: acc.draws + profile.draws,
      losses: acc.losses + profile.losses,
      championshipsPlayed: acc.championshipsPlayed + profile.championshipsPlayed,
      titlesWon: acc.titlesWon + profile.titlesWon,
      goalsOrPoints: acc.goalsOrPoints + profile.goalsOrPoints,
      assists: acc.assists + profile.assists,
      savesOrBlocks: acc.savesOrBlocks + profile.savesOrBlocks,
      mvpCount: acc.mvpCount + profile.mvpCount,
    }),
    {
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      championshipsPlayed: 0,
      titlesWon: 0,
      goalsOrPoints: 0,
      assists: 0,
      savesOrBlocks: 0,
      mvpCount: 0,
    }
  );

  return {
    user,
    totals,
  };
}

/**
 * Consulta os rankings locais (Atletas, Equipes e Organizadores) por cidade, estado e modalidade.
 */
export async function getLocalRankings(params: {
  city: string;
  state: string;
  sportId: string;
  athleteSortBy?: "ratingPoints" | "goalsOrPoints" | "mvpCount";
  limit?: number;
}) {
  const {
    city,
    state,
    sportId,
    athleteSortBy = "ratingPoints",
    limit = 20,
  } = params;

  const normalizedCity = city.trim();
  const normalizedState = state.trim().toUpperCase();

  const [topAthletes, topTeams, topOrganizers] = await Promise.all([
    prisma.playerSportProfile.findMany({
      where: {
        sportId,
        matchesPlayed: { gt: 0 },
        user: {
          city: { equals: normalizedCity, mode: "insensitive" },
          state: normalizedState,
          isBanned: false,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            username: true,
            avatarUrl: true,
            city: true,
            state: true,
          },
        },
      },
      orderBy: [{ [athleteSortBy]: "desc" }, { wins: "desc" }],
      take: limit,
    }),

    prisma.team.findMany({
      where: {
        sportId,
        city: { equals: normalizedCity, mode: "insensitive" },
        state: normalizedState,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        isUniversityAthletic: true,
        universityName: true,
        wins: true,
        draws: true,
        losses: true,
        goalsFor: true,
        goalsAgainst: true,
        ratingPoints: true,
      },
      orderBy: [{ ratingPoints: "desc" }, { wins: "desc" }],
      take: limit,
    }),

    prisma.user.findMany({
      where: {
        isBanned: false,
        organizedChamps: {
          some: {
            sportId,
            city: { equals: normalizedCity, mode: "insensitive" },
            state: normalizedState,
            status: {
              in: ["OPEN_REGISTRATION", "IN_PROGRESS", "FINISHED"],
            },
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        username: true,
        avatarUrl: true,
        city: true,
        state: true,
        isVerifiedOrganizer: true,
        organizerRatingAvg: true,
        organizerRatingCount: true,
        _count: {
          select: {
            organizedChamps: {
              where: {
                sportId,
                city: { equals: normalizedCity, mode: "insensitive" },
                state: normalizedState,
                status: {
                  in: ["OPEN_REGISTRATION", "IN_PROGRESS", "FINISHED"],
                },
              },
            },
          },
        },
      },
      orderBy: {
        organizedChamps: {
          _count: "desc",
        },
      },
      take: limit,
    }),
  ]);

  return {
    topAthletes,
    topTeams,
    topOrganizers,
  };
}