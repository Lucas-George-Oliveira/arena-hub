import {
  BracketStage,
  ChampionshipFormat,
  ChampionshipScope,
  ChampionshipStatus,
  EscrowStatus,
  FeedPostType,
  MatchStatus,
  MatchType,
  Prisma,
  RegistrationStatus,
  TeamMemberStatus,
  TransactionStatus,
  TransactionType,
  UserRole,
} from "@/generated/prisma/client";
import { AuthError, hasRole } from "@/lib/auth/rbac";
import { checkTeamChampionshipGeographicEligibility } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import {
  applyMatchStatsToPlayers,
  recordChampionshipCompletionForPlayers,
  type MatchPlayerContribution,
} from "@/services/gamification.service";
import type { TiebreakerCriterion } from "@/validations/championship.schema";

type DbClient = Prisma.TransactionClient | typeof prisma;

function slugifyBase(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 55);
}

export async function generateUniqueChampionshipSlug(
  name: string,
  db: DbClient = prisma
): Promise<string> {
  const base = slugifyBase(name) || "campeonato";
  let candidate = base;
  let suffix = 2;

  while (true) {
    const existing = await db.championship.findUnique({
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

export async function assertChampionshipOrganizer(
  championshipId: string,
  user: { id: string; role: UserRole; roles: UserRole[] },
  db: DbClient = prisma
) {
  const championship = await db.championship.findUnique({
    where: { id: championshipId },
  });

  if (!championship) {
    throw new Error("Campeonato não encontrado.");
  }

  const isOwner = championship.organizerId === user.id;
  const isAdmin = hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });

  if (!isOwner && !isAdmin) {
    throw new AuthError(
      "FORBIDDEN",
      "Apenas o organizador responsável ou um administrador pode gerenciar este campeonato."
    );
  }

  return championship;
}

export { checkTeamChampionshipGeographicEligibility };

export function assertTeamChampionshipGeographicEligibility(
  team: { city: string; state: string },
  championship: {
    city: string;
    state: string;
    scope: ChampionshipScope;
    targetCities: string[];
    targetStates: string[];
    targetRegions: string[];
  }
) {
  const check = checkTeamChampionshipGeographicEligibility(team, championship);
  if (!check.eligible) {
    throw new Error(check.reason);
  }
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getBracketStageForRound(
  roundFromFinal: number
): BracketStage {
  switch (roundFromFinal) {
    case 0:
      return BracketStage.FINAL;
    case 1:
      return BracketStage.SEMI_FINAL;
    case 2:
      return BracketStage.QUARTER_FINAL;
    case 3:
      return BracketStage.ROUND_OF_16;
    default:
      return BracketStage.ROUND_OF_32;
  }
}

/**
 * Gera confrontos de todos contra todos (Método do Círculo) para um conjunto de equipes.
 */
function buildRoundRobinPairings(
  teamIds: string[],
  legs: 1 | 2
): Array<{ roundNumber: number; homeTeamId: string; awayTeamId: string }> {
  const list: Array<string | null> = [...teamIds];
  if (list.length % 2 !== 0) {
    list.push(null); // Folga (BYE)
  }

  const numTeams = list.length;
  const roundsPerLeg = numTeams - 1;
  const half = numTeams / 2;
  const pairings: Array<{
    roundNumber: number;
    homeTeamId: string;
    awayTeamId: string;
  }> = [];

  const rotating = list.slice(1);

  for (let leg = 0; leg < legs; leg++) {
    const currentRotation = [...rotating];

    for (let round = 0; round < roundsPerLeg; round++) {
      const roundNumber = leg * roundsPerLeg + round + 1;
      const roundTeams = [list[0], ...currentRotation];

      for (let i = 0; i < half; i++) {
        const teamA = roundTeams[i];
        const teamB = roundTeams[numTeams - 1 - i];

        if (!teamA || !teamB) {
          continue;
        }

        const isSecondLegOrAlternate = (leg + round + i) % 2 === 1;
        pairings.push({
          roundNumber,
          homeTeamId: isSecondLegOrAlternate ? teamB : teamA,
          awayTeamId: isSecondLegOrAlternate ? teamA : teamB,
        });
      }

      const last = currentRotation.pop();
      if (last !== undefined) {
        currentRotation.unshift(last);
      }
    }
  }

  return pairings;
}

/**
 * Constrói uma árvore completa de mata-mata (potência de 2 com avanço automático de BYEs)
 * conectando todas as partidas via `nextMatchId` até a Final (e opcionalmente 3º Lugar).
 */
async function createKnockoutBracketTree(
  params: {
    championshipId: string;
    sportId: string;
    venueId: string | null;
    startDate: Date;
    seededTeamIds: string[];
    includeThirdPlaceMatch: boolean;
  },
  db: DbClient
) {
  const {
    championshipId,
    sportId,
    venueId,
    startDate,
    seededTeamIds,
    includeThirdPlaceMatch,
  } = params;

  const teamCount = seededTeamIds.length;
  if (teamCount < 2) {
    throw new Error("São necessárias pelo menos 2 equipes para gerar chaves.");
  }

  let bracketSize = 2;
  let totalRounds = 1;
  while (bracketSize < teamCount) {
    bracketSize *= 2;
    totalRounds += 1;
  }

  // Cria os nós da árvore da Final para a primeira fase para obter os `nextMatchId`
  const matchesByRound: Array<Array<{ id: string; position: number }>> =
    Array.from({ length: totalRounds }, () => []);

  for (let roundIdx = totalRounds - 1; roundIdx >= 0; roundIdx--) {
    const roundFromFinal = totalRounds - 1 - roundIdx;
    const stage = getBracketStageForRound(roundFromFinal);
    const matchesInRound = Math.pow(2, roundFromFinal);

    for (let pos = 1; pos <= matchesInRound; pos++) {
      const nextRoundPos = Math.ceil(pos / 2);
      const nextMatch =
        roundIdx < totalRounds - 1
          ? matchesByRound[roundIdx + 1]?.find((m) => m.position === nextRoundPos)
          : undefined;

      const created = await db.match.create({
        data: {
          type: MatchType.CHAMPIONSHIP,
          sportId,
          championshipId,
          venueId,
          scheduledAt: new Date(
            startDate.getTime() + roundIdx * 7 * 24 * 60 * 60 * 1000
          ),
          status: MatchStatus.SCHEDULED,
          roundNumber: roundIdx + 1,
          bracketStage: stage,
          bracketPosition: pos,
          nextMatchId: nextMatch?.id ?? null,
        },
        select: { id: true },
      });

      matchesByRound[roundIdx].push({ id: created.id, position: pos });
    }
  }

  // Cria disputa de 3º lugar se solicitado e houver semifinais
  if (includeThirdPlaceMatch && totalRounds >= 2) {
    await db.match.create({
      data: {
        type: MatchType.CHAMPIONSHIP,
        sportId,
        championshipId,
        venueId,
        scheduledAt: new Date(
          startDate.getTime() + (totalRounds - 1) * 7 * 24 * 60 * 60 * 1000
        ),
        status: MatchStatus.SCHEDULED,
        roundNumber: totalRounds,
        bracketStage: BracketStage.THIRD_PLACE,
        bracketPosition: 2,
      },
    });
  }

  // Aloca as equipes na 1ª rodada e promove automaticamente quem pegar BYE
  const firstRoundMatches = matchesByRound[0];
  const slots: Array<string | null> = Array.from(
    { length: bracketSize },
    (_, index) => seededTeamIds[index] ?? null
  );

  for (let i = 0; i < firstRoundMatches.length; i++) {
    const matchNode = firstRoundMatches[i];
    const homeTeamId = slots[i * 2];
    const awayTeamId = slots[i * 2 + 1];

    if (homeTeamId && awayTeamId) {
      await db.match.update({
        where: { id: matchNode.id },
        data: {
          homeTeamId,
          awayTeamId,
        },
      });
    } else if (homeTeamId || awayTeamId) {
      const advancingTeamId = homeTeamId ?? awayTeamId;
      const updatedFirstMatch = await db.match.update({
        where: { id: matchNode.id },
        data: {
          homeTeamId: advancingTeamId,
          awayTeamId: null,
          homeScore: homeTeamId ? 1 : 0,
          awayScore: awayTeamId ? 1 : 0,
          status: MatchStatus.WO,
          scoresheetNotes: "Avanço automático (BYE) na chave inicial.",
          verifiedByOrganizer: true,
        },
        select: {
          nextMatchId: true,
          bracketPosition: true,
        },
      });

      if (updatedFirstMatch.nextMatchId && advancingTeamId) {
        const isHomeSlot = (updatedFirstMatch.bracketPosition ?? 1) % 2 === 1;
        await db.match.update({
          where: { id: updatedFirstMatch.nextMatchId },
          data: isHomeSlot
            ? { homeTeamId: advancingTeamId }
            : { awayTeamId: advancingTeamId },
        });
      }
    }
  }
}

function buildScopeSummary(params: {
  scope: ChampionshipScope;
  city: string;
  state: string;
  targetCities: string[];
  targetStates: string[];
  targetRegions: string[];
}): string {
  switch (params.scope) {
    case ChampionshipScope.INTERMUNICIPAL:
      return `Torneio intermunicipal abrangendo ${params.targetCities.join(", ")}.`;
    case ChampionshipScope.STATE:
      return `Campeonato estadual (${params.targetStates.join(", ") || params.state}) com sede em ${params.city}/${params.state}.`;
    case ChampionshipScope.REGIONAL:
      return `Torneio regional (${params.targetRegions.join(", ")}) sediado em ${params.city}/${params.state}.`;
    case ChampionshipScope.NATIONAL:
      return `Campeonato de abrangência nacional sediado em ${params.city}/${params.state}.`;
    case ChampionshipScope.MUNICIPAL:
    default:
      return `Torneio oficial em ${params.city}/${params.state}.`;
  }
}

/**
 * Cria um novo campeonato configurado pelo organizador e publica no feed se aberto.
 */
export async function createChampionship(params: {
  organizerId: string;
  name: string;
  sportId: string;
  venueId?: string | null;
  description?: string | null;
  rulesText?: string | null;
  bannerUrl?: string | null;
  city: string;
  state: string;
  scope?: ChampionshipScope;
  targetCities?: string[];
  targetStates?: string[];
  targetRegions?: string[];
  format: ChampionshipFormat;
  minTeams: number;
  maxTeams: number;
  registrationFeeCents: number;
  prizePoolDescription?: string | null;
  registrationDeadline: Date;
  startDate: Date;
  endDate?: Date | null;
  tiebreakerOrder: TiebreakerCriterion[];
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  publishImmediately: boolean;
}) {
  const sport = await prisma.sport.findFirst({
    where: { id: params.sportId, isActive: true },
    select: { id: true, name: true },
  });

  if (!sport) {
    throw new Error("Modalidade esportiva não encontrada ou inativa.");
  }

  if (params.venueId) {
    const venue = await prisma.venue.findUnique({
      where: { id: params.venueId },
      select: { id: true },
    });
    if (!venue) {
      throw new Error("Arena/local sede não encontrado.");
    }
  }

  return prisma.$transaction(async (tx) => {
    const slug = await generateUniqueChampionshipSlug(params.name, tx);
    const status = params.publishImmediately
      ? ChampionshipStatus.OPEN_REGISTRATION
      : ChampionshipStatus.DRAFT;

    const normalizedCity = params.city.trim();
    const normalizedState = params.state.trim().toUpperCase();
    const resolvedScope = params.scope ?? ChampionshipScope.MUNICIPAL;
    const resolvedTargetCities = params.targetCities ?? [];
    const resolvedTargetStates = params.targetStates ?? [];
    const resolvedTargetRegions = params.targetRegions ?? [];

    const championship = await tx.championship.create({
      data: {
        organizerId: params.organizerId,
        sportId: sport.id,
        venueId: params.venueId ?? null,
        name: params.name.trim(),
        slug,
        description: params.description ?? null,
        rulesText: params.rulesText ?? null,
        bannerUrl: params.bannerUrl ?? null,
        city: normalizedCity,
        state: normalizedState,
        scope: resolvedScope,
        targetCities: resolvedTargetCities,
        targetStates: resolvedTargetStates,
        targetRegions: resolvedTargetRegions,
        format: params.format,
        status,
        minTeams: params.minTeams,
        maxTeams: params.maxTeams,
        registrationFeeCents: params.registrationFeeCents,
        prizePoolDescription: params.prizePoolDescription ?? null,
        registrationDeadline: params.registrationDeadline,
        startDate: params.startDate,
        endDate: params.endDate ?? null,
        tiebreakerOrder: params.tiebreakerOrder,
        pointsWin: params.pointsWin,
        pointsDraw: params.pointsDraw,
        pointsLoss: params.pointsLoss,
      },
    });

    if (status === ChampionshipStatus.OPEN_REGISTRATION) {
      const scopeSummary = buildScopeSummary({
        scope: resolvedScope,
        city: championship.city,
        state: championship.state,
        targetCities: resolvedTargetCities,
        targetStates: resolvedTargetStates,
        targetRegions: resolvedTargetRegions,
      });

      await tx.feedPost.create({
        data: {
          authorId: params.organizerId,
          type: FeedPostType.CHAMPIONSHIP_OPEN,
          title: `Inscrições Abertas: ${championship.name} (${sport.name})`,
          content:
            params.description?.trim() ||
            `${scopeSummary} Garanta a vaga da sua equipe!`,
          imageUrl: championship.bannerUrl,
          city: championship.city,
          state: championship.state,
          sportId: sport.id,
          championshipId: championship.id,
          venueId: championship.venueId,
        },
      });
    }

    return championship;
  });
}

/**
 * Gera automaticamente as tabelas de classificação, grupos e partidas/chaves
 * com base nas inscrições aprovadas e inicia o campeonato.
 */
export async function generateChampionshipSchedule(params: {
  championshipId: string;
  actor: { id: string; role: UserRole; roles: UserRole[] };
  groupCount?: number;
  roundRobinLegs: 1 | 2;
  includeThirdPlaceMatch: boolean;
  shuffleTeams: boolean;
}) {
  const championship = await assertChampionshipOrganizer(
    params.championshipId,
    params.actor
  );

  if (
    championship.status !== ChampionshipStatus.OPEN_REGISTRATION &&
    championship.status !== ChampionshipStatus.DRAFT
  ) {
    throw new Error(
      "A tabela só pode ser gerada antes do início das partidas do campeonato."
    );
  }

  const approvedRegistrations = await prisma.championshipRegistration.findMany({
    where: {
      championshipId: championship.id,
      status: RegistrationStatus.APPROVED,
    },
    include: {
      team: {
        select: { id: true, ratingPoints: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const teamCount = approvedRegistrations.length;
  if (teamCount < championship.minTeams) {
    throw new Error(
      `São necessárias no mínimo ${championship.minTeams} equipes aprovadas para iniciar (atual: ${teamCount}).`
    );
  }

  if (teamCount > championship.maxTeams) {
    throw new Error(
      `O número de equipes aprovadas (${teamCount}) excede o limite máximo (${championship.maxTeams}).`
    );
  }

  const orderedTeamIds = params.shuffleTeams
    ? shuffleArray(approvedRegistrations.map((r) => r.teamId))
    : approvedRegistrations
        .sort((a, b) => b.team.ratingPoints - a.team.ratingPoints)
        .map((r) => r.teamId);

  return prisma.$transaction(async (tx) => {
    // Limpa estruturas anteriores caso o organizador esteja regerando antes do início
    await tx.match.deleteMany({ where: { championshipId: championship.id } });
    await tx.championshipStanding.deleteMany({
      where: { championshipId: championship.id },
    });
    await tx.championshipGroup.deleteMany({
      where: { championshipId: championship.id },
    });

    if (championship.format === ChampionshipFormat.LEAGUE) {
      await tx.championshipStanding.createMany({
        data: orderedTeamIds.map((teamId, idx) => ({
          championshipId: championship.id,
          teamId,
          rank: idx + 1,
        })),
      });

      const pairings = buildRoundRobinPairings(
        orderedTeamIds,
        params.roundRobinLegs
      );

      if (pairings.length > 0) {
        await tx.match.createMany({
          data: pairings.map((p) => ({
            type: MatchType.CHAMPIONSHIP,
            sportId: championship.sportId,
            championshipId: championship.id,
            venueId: championship.venueId,
            homeTeamId: p.homeTeamId,
            awayTeamId: p.awayTeamId,
            roundNumber: p.roundNumber,
            scheduledAt: new Date(
              championship.startDate.getTime() +
                (p.roundNumber - 1) * 7 * 24 * 60 * 60 * 1000
            ),
            status: MatchStatus.SCHEDULED,
          })),
        });
      }
    } else if (championship.format === ChampionshipFormat.GROUP_KNOCKOUT) {
      const resolvedGroupCount =
        params.groupCount ??
        Math.max(2, Math.min(8, Math.floor(orderedTeamIds.length / 3)));

      if (orderedTeamIds.length < resolvedGroupCount * 2) {
        throw new Error(
          `Quantidade insuficiente de equipes (${orderedTeamIds.length}) para dividir em ${resolvedGroupCount} grupos.`
        );
      }

      const groupBuckets: string[][] = Array.from(
        { length: resolvedGroupCount },
        () => []
      );

      orderedTeamIds.forEach((teamId, index) => {
        groupBuckets[index % resolvedGroupCount].push(teamId);
      });

      for (let gIdx = 0; gIdx < resolvedGroupCount; gIdx++) {
        const groupLetter = String.fromCharCode(65 + gIdx);
        const group = await tx.championshipGroup.create({
          data: {
            championshipId: championship.id,
            name: `Grupo ${groupLetter}`,
            order: gIdx + 1,
          },
        });

        const groupTeams = groupBuckets[gIdx];
        await tx.championshipStanding.createMany({
          data: groupTeams.map((teamId, idx) => ({
            championshipId: championship.id,
            groupId: group.id,
            teamId,
            rank: idx + 1,
          })),
        });

        const groupPairings = buildRoundRobinPairings(
          groupTeams,
          params.roundRobinLegs
        );

        if (groupPairings.length > 0) {
          await tx.match.createMany({
            data: groupPairings.map((p) => ({
              type: MatchType.CHAMPIONSHIP,
              sportId: championship.sportId,
              championshipId: championship.id,
              groupId: group.id,
              venueId: championship.venueId,
              homeTeamId: p.homeTeamId,
              awayTeamId: p.awayTeamId,
              roundNumber: p.roundNumber,
              bracketStage: BracketStage.GROUP,
              scheduledAt: new Date(
                championship.startDate.getTime() +
                  (p.roundNumber - 1) * 7 * 24 * 60 * 60 * 1000
              ),
              status: MatchStatus.SCHEDULED,
            })),
          });
        }
      }
    } else {
      // KNOCKOUT ou DOUBLE_ELIMINATION
      await createKnockoutBracketTree(
        {
          championshipId: championship.id,
          sportId: championship.sportId,
          venueId: championship.venueId,
          startDate: championship.startDate,
          seededTeamIds: orderedTeamIds,
          includeThirdPlaceMatch: params.includeThirdPlaceMatch,
        },
        tx
      );
    }

    return tx.championship.update({
      where: { id: championship.id },
      data: {
        status: ChampionshipStatus.IN_PROGRESS,
      },
    });
  });
}

/**
 * Recalcula a classificação completa (pontos, saldo, cartões e confronto direto)
 * aplicando rigorosamente a ordem de desempate configurada no campeonato.
 */
export async function recalculateChampionshipStandings(
  params: {
    championshipId: string;
    groupId?: string | null;
  },
  db: DbClient = prisma
) {
  const { championshipId, groupId } = params;

  const championship = await db.championship.findUniqueOrThrow({
    where: { id: championshipId },
    select: {
      id: true,
      pointsWin: true,
      pointsDraw: true,
      pointsLoss: true,
      tiebreakerOrder: true,
    },
  });

  const tiebreakers = Array.isArray(championship.tiebreakerOrder)
    ? (championship.tiebreakerOrder as TiebreakerCriterion[])
    : (["POINTS", "WINS", "GOAL_DIFF", "GOALS_FOR", "HEAD_TO_HEAD"] as TiebreakerCriterion[]);

  const [standings, finishedMatches] = await Promise.all([
    db.championshipStanding.findMany({
      where: {
        championshipId,
        ...(groupId ? { groupId } : {}),
      },
    }),
    db.match.findMany({
      where: {
        championshipId,
        ...(groupId ? { groupId } : { bracketStage: null }),
        status: { in: [MatchStatus.FINISHED, MatchStatus.WO] },
        homeTeamId: { not: null },
        awayTeamId: { not: null },
      },
      include: {
        playerStats: {
          select: {
            teamId: true,
            yellowCards: true,
            redCards: true,
          },
        },
      },
    }),
  ]);

  type TeamMetrics = {
    id: string;
    teamId: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    goalDifference: number;
    points: number;
    yellowCards: number;
    redCards: number;
  };

  const metricsMap = new Map<string, TeamMetrics>();
  for (const row of standings) {
    metricsMap.set(row.teamId, {
      id: row.id,
      teamId: row.teamId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      yellowCards: 0,
      redCards: 0,
    });
  }

  for (const match of finishedMatches) {
    if (!match.homeTeamId || !match.awayTeamId) continue;

    const homeScore = match.homeScore ?? 0;
    const awayScore = match.awayScore ?? 0;
    const home = metricsMap.get(match.homeTeamId);
    const away = metricsMap.get(match.awayTeamId);

    if (home) {
      home.played += 1;
      home.goalsFor += homeScore;
      home.goalsAgainst += awayScore;
      home.goalDifference = home.goalsFor - home.goalsAgainst;

      if (homeScore > awayScore) {
        home.won += 1;
        home.points += championship.pointsWin;
      } else if (homeScore === awayScore) {
        home.drawn += 1;
        home.points += championship.pointsDraw;
      } else {
        home.lost += 1;
        home.points += championship.pointsLoss;
      }
    }

    if (away) {
      away.played += 1;
      away.goalsFor += awayScore;
      away.goalsAgainst += homeScore;
      away.goalDifference = away.goalsFor - away.goalsAgainst;

      if (awayScore > homeScore) {
        away.won += 1;
        away.points += championship.pointsWin;
      } else if (awayScore === homeScore) {
        away.drawn += 1;
        away.points += championship.pointsDraw;
      } else {
        away.lost += 1;
        away.points += championship.pointsLoss;
      }
    }

    for (const stat of match.playerStats) {
      const teamRow = metricsMap.get(stat.teamId);
      if (teamRow) {
        teamRow.yellowCards += stat.yellowCards;
        teamRow.redCards += stat.redCards;
      }
    }
  }

  const compareHeadToHead = (teamAId: string, teamBId: string): number => {
    const directMatches = finishedMatches.filter(
      (m) =>
        (m.homeTeamId === teamAId && m.awayTeamId === teamBId) ||
        (m.homeTeamId === teamBId && m.awayTeamId === teamAId)
    );

    if (directMatches.length === 0) return 0;

    let ptsA = 0;
    let ptsB = 0;
    let diffA = 0;
    let diffB = 0;

    for (const m of directMatches) {
      const hScore = m.homeScore ?? 0;
      const aScore = m.awayScore ?? 0;

      if (m.homeTeamId === teamAId) {
        diffA += hScore - aScore;
        diffB += aScore - hScore;
        if (hScore > aScore) ptsA += championship.pointsWin;
        else if (hScore < aScore) ptsB += championship.pointsWin;
        else {
          ptsA += championship.pointsDraw;
          ptsB += championship.pointsDraw;
        }
      } else {
        diffB += hScore - aScore;
        diffA += aScore - hScore;
        if (hScore > aScore) ptsB += championship.pointsWin;
        else if (hScore < aScore) ptsA += championship.pointsWin;
        else {
          ptsA += championship.pointsDraw;
          ptsB += championship.pointsDraw;
        }
      }
    }

    if (ptsB !== ptsA) return ptsB - ptsA;
    return diffB - diffA;
  };

  const sortedRows = Array.from(metricsMap.values()).sort((a, b) => {
    for (const criterion of tiebreakers) {
      let delta = 0;

      switch (criterion) {
        case "POINTS":
          delta = b.points - a.points;
          break;
        case "WINS":
          delta = b.won - a.won;
          break;
        case "GOAL_DIFF":
        case "SET_DIFF":
        case "POINT_DIFF":
        case "GAME_DIFF":
          delta = b.goalDifference - a.goalDifference;
          break;
        case "GOALS_FOR":
        case "POINTS_FOR":
          delta = b.goalsFor - a.goalsFor;
          break;
        case "HEAD_TO_HEAD":
          delta = compareHeadToHead(a.teamId, b.teamId);
          break;
        case "RED_CARDS":
          delta = a.redCards - b.redCards;
          break;
        case "YELLOW_CARDS":
          delta = a.yellowCards - b.yellowCards;
          break;
      }

      if (delta !== 0) {
        return delta;
      }
    }

    return b.points - a.points;
  });

  for (let idx = 0; idx < sortedRows.length; idx++) {
    const row = sortedRows[idx];
    await db.championshipStanding.update({
      where: { id: row.id },
      data: {
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        goalsFor: row.goalsFor,
        goalsAgainst: row.goalsAgainst,
        goalDifference: row.goalDifference,
        points: row.points,
        yellowCards: row.yellowCards,
        redCards: row.redCards,
        rank: idx + 1,
      },
    });
  }

  return sortedRows;
}

/**
 * Encerra a fase de grupos de um campeonato GROUP_KNOCKOUT e gera as chaves
 * do mata-mata com cruzamento olímpico entre os classificados de cada grupo.
 */
export async function advanceGroupStageToKnockout(params: {
  championshipId: string;
  actor: { id: string; role: UserRole; roles: UserRole[] };
  qualifiersPerGroup: number;
  includeThirdPlaceMatch: boolean;
}) {
  const championship = await assertChampionshipOrganizer(
    params.championshipId,
    params.actor
  );

  if (championship.format !== ChampionshipFormat.GROUP_KNOCKOUT) {
    throw new Error(
      "O avanço para mata-mata só se aplica a campeonatos no formato Fase de Grupos + Mata-Mata."
    );
  }

  if (championship.status !== ChampionshipStatus.IN_PROGRESS) {
    throw new Error("O campeonato precisa estar em andamento.");
  }

  const pendingGroupMatches = await prisma.match.count({
    where: {
      championshipId: championship.id,
      bracketStage: BracketStage.GROUP,
      status: { notIn: [MatchStatus.FINISHED, MatchStatus.WO, MatchStatus.CANCELLED] },
    },
  });

  if (pendingGroupMatches > 0) {
    throw new Error(
      `Ainda existem ${pendingGroupMatches} partida(s) pendente(s) na fase de grupos.`
    );
  }

  const existingKnockoutMatches = await prisma.match.count({
    where: {
      championshipId: championship.id,
      bracketStage: {
        notIn: [BracketStage.GROUP],
      },
    },
  });

  if (existingKnockoutMatches > 0) {
    throw new Error("As chaves do mata-mata já foram geradas para este campeonato.");
  }

  return prisma.$transaction(async (tx) => {
    const groups = await tx.championshipGroup.findMany({
      where: { championshipId: championship.id },
      orderBy: { order: "asc" },
    });

    const qualifiedByGroup: string[][] = [];

    for (const group of groups) {
      const ranked = await recalculateChampionshipStandings(
        {
          championshipId: championship.id,
          groupId: group.id,
        },
        tx
      );

      if (ranked.length < params.qualifiersPerGroup) {
        throw new Error(
          `O ${group.name} possui menos equipes do que o número de classificados configurado.`
        );
      }

      qualifiedByGroup.push(
        ranked.slice(0, params.qualifiersPerGroup).map((r) => r.teamId)
      );
    }

    // Cruzamento olímpico entre pares de grupos (ex: 1º A vs 2º B, 1º B vs 2º A)
    const seededTeams: string[] = [];
    for (let i = 0; i < qualifiedByGroup.length; i += 2) {
      const groupA = qualifiedByGroup[i];
      const groupB = qualifiedByGroup[i + 1];

      if (!groupB) {
        seededTeams.push(...groupA);
        continue;
      }

      for (let pos = 0; pos < params.qualifiersPerGroup; pos++) {
        const oppPos = params.qualifiersPerGroup - 1 - pos;
        seededTeams.push(groupA[pos], groupB[oppPos]);
      }
    }

    await createKnockoutBracketTree(
      {
        championshipId: championship.id,
        sportId: championship.sportId,
        venueId: championship.venueId,
        startDate: new Date(),
        seededTeamIds: seededTeams,
        includeThirdPlaceMatch: params.includeThirdPlaceMatch,
      },
      tx
    );

    return { qualifiedCount: seededTeams.length };
  });
}

/**
 * Registra a súmula oficial de uma partida de campeonato, atualiza classificação ou
 * avança vencedor no mata-mata, atualiza stats de atletas e publica no feed.
 */
export async function recordChampionshipMatchResult(params: {
  actor: { id: string; role: UserRole; roles: UserRole[] };
  matchId: string;
  homeScore: number;
  awayScore: number;
  homePenaltyScore?: number | null;
  awayPenaltyScore?: number | null;
  isWalkover: boolean;
  venueId?: string | null;
  mvpPlayerId?: string | null;
  scoresheetNotes?: string | null;
  playerStats: MatchPlayerContribution[];
}) {
  const match = await prisma.match.findUnique({
    where: { id: params.matchId },
    include: {
      championship: true,
      sport: true,
      homeTeam: true,
      awayTeam: true,
    },
  });

  if (!match || !match.championship) {
    throw new Error("Partida de campeonato não encontrada.");
  }

  await assertChampionshipOrganizer(match.championship.id, params.actor);

  if (
    match.status === MatchStatus.FINISHED ||
    match.status === MatchStatus.WO
  ) {
    throw new Error("A súmula desta partida já foi encerrada.");
  }

  if (!match.homeTeamId || !match.awayTeamId || !match.homeTeam || !match.awayTeam) {
    throw new Error(
      "Ambos os confrontos anteriores precisam ser concluídos antes de lançar o placar desta chave."
    );
  }

  const isKnockoutMatch =
    match.bracketStage !== null && match.bracketStage !== BracketStage.GROUP;

  if (isKnockoutMatch && params.homeScore === params.awayScore) {
    if (
      params.homePenaltyScore === null ||
      params.homePenaltyScore === undefined ||
      params.awayPenaltyScore === null ||
      params.awayPenaltyScore === undefined
    ) {
      throw new Error(
        "Partidas eliminatórias empatadas no tempo normal exigem o placar de pênaltis/desempate."
      );
    }
  }

  const validTeamIds = new Set([match.homeTeamId, match.awayTeamId]);
  const filteredStats = params.playerStats.filter((s) =>
    validTeamIds.has(s.teamId)
  );

  return prisma.$transaction(async (tx) => {
    const resolvedVenueId =
      params.venueId !== undefined ? params.venueId : match.venueId;

    const updatedMatch = await tx.match.update({
      where: { id: match.id },
      data: {
        homeScore: params.homeScore,
        awayScore: params.awayScore,
        homePenaltyScore: params.homePenaltyScore ?? null,
        awayPenaltyScore: params.awayPenaltyScore ?? null,
        venueId: resolvedVenueId ?? null,
        mvpPlayerId: params.mvpPlayerId ?? null,
        scoresheetNotes: params.scoresheetNotes ?? null,
        status: params.isWalkover ? MatchStatus.WO : MatchStatus.FINISHED,
        verifiedByOrganizer: true,
      },
    });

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
          isMvp: Boolean(stat.isMvp || params.mvpPlayerId === stat.userId),
        })),
      });
    }

    const awardedBadges = await applyMatchStatsToPlayers(
      {
        matchId: match.id,
        sportId: match.sportId,
        homeTeamId: match.homeTeamId!,
        awayTeamId: match.awayTeamId!,
        homeScore: params.homeScore,
        awayScore: params.awayScore,
        mvpPlayerId: params.mvpPlayerId ?? null,
        playerStats: filteredStats,
      },
      tx
    );

    // Atualiza métricas globais das equipes
    const homeWon =
      params.homeScore > params.awayScore ||
      (params.homeScore === params.awayScore &&
        (params.homePenaltyScore ?? 0) > (params.awayPenaltyScore ?? 0));
    const awayWon =
      params.awayScore > params.homeScore ||
      (params.homeScore === params.awayScore &&
        (params.awayPenaltyScore ?? 0) > (params.homePenaltyScore ?? 0));
    const isDraw = !homeWon && !awayWon;

    await tx.team.update({
      where: { id: match.homeTeamId! },
      data: {
        wins: homeWon ? { increment: 1 } : undefined,
        draws: isDraw ? { increment: 1 } : undefined,
        losses: awayWon ? { increment: 1 } : undefined,
        goalsFor: { increment: params.homeScore },
        goalsAgainst: { increment: params.awayScore },
        ratingPoints: { increment: homeWon ? 18 : isDraw ? 4 : -10 },
      },
    });

    await tx.team.update({
      where: { id: match.awayTeamId! },
      data: {
        wins: awayWon ? { increment: 1 } : undefined,
        draws: isDraw ? { increment: 1 } : undefined,
        losses: homeWon ? { increment: 1 } : undefined,
        goalsFor: { increment: params.awayScore },
        goalsAgainst: { increment: params.homeScore },
        ratingPoints: { increment: awayWon ? 18 : isDraw ? 4 : -10 },
      },
    });

    // Atualiza tabela de classificação ou avança vencedor na chave eliminatória
    if (!isKnockoutMatch) {
      await recalculateChampionshipStandings(
        {
          championshipId: match.championship!.id,
          groupId: match.groupId,
        },
        tx
      );
    } else {
      const winnerTeamId = homeWon ? match.homeTeamId! : match.awayTeamId!;
      const loserTeamId = homeWon ? match.awayTeamId! : match.homeTeamId!;

      if (match.nextMatchId) {
        const isHomeSlot = (match.bracketPosition ?? 1) % 2 === 1;
        await tx.match.update({
          where: { id: match.nextMatchId },
          data: isHomeSlot
            ? { homeTeamId: winnerTeamId }
            : { awayTeamId: winnerTeamId },
        });
      }

      if (match.bracketStage === BracketStage.SEMI_FINAL) {
        const thirdPlaceMatch = await tx.match.findFirst({
          where: {
            championshipId: match.championship!.id,
            bracketStage: BracketStage.THIRD_PLACE,
          },
          select: { id: true },
        });

        if (thirdPlaceMatch) {
          const isHomeSlot = (match.bracketPosition ?? 1) % 2 === 1;
          await tx.match.update({
            where: { id: thirdPlaceMatch.id },
            data: isHomeSlot
              ? { homeTeamId: loserTeamId }
              : { awayTeamId: loserTeamId },
          });
        }
      }
    }

    const penaltyLabel =
      params.homePenaltyScore !== null &&
      params.homePenaltyScore !== undefined &&
      params.awayPenaltyScore !== null &&
      params.awayPenaltyScore !== undefined
        ? ` (${params.homePenaltyScore}x${params.awayPenaltyScore} pên.)`
        : "";

    await tx.feedPost.create({
      data: {
        authorId: params.actor.id,
        type: FeedPostType.MATCH_RESULT,
        title: `${match.championship!.name}: ${match.homeTeam!.name} ${params.homeScore} x ${params.awayScore} ${match.awayTeam!.name}${penaltyLabel}`,
        content:
          params.scoresheetNotes?.trim() ||
          `Resultado oficial registrado no campeonato ${match.championship!.name}.`,
        city: match.championship!.city,
        state: match.championship!.state,
        sportId: match.sportId,
        championshipId: match.championship!.id,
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

/**
 * Encerra oficialmente um campeonato concluído, consagra a equipe campeã,
 * elege o MVP do torneio e distribui os badges de Campeão / Campeão Invicto.
 */
export async function finalizeChampionship(params: {
  championshipId: string;
  actor: { id: string; role: UserRole; roles: UserRole[] };
  mvpPlayerId?: string | null;
}) {
  const championship = await assertChampionshipOrganizer(
    params.championshipId,
    params.actor
  );

  if (championship.status !== ChampionshipStatus.IN_PROGRESS) {
    throw new Error(
      "Apenas campeonatos em andamento podem ser encerrados."
    );
  }

  const unfinishedCount = await prisma.match.count({
    where: {
      championshipId: championship.id,
      status: {
        notIn: [MatchStatus.FINISHED, MatchStatus.WO, MatchStatus.CANCELLED],
      },
    },
  });

  if (unfinishedCount > 0) {
    throw new Error(
      `Não é possível encerrar o campeonato com ${unfinishedCount} partida(s) ainda não finalizada(s).`
    );
  }

  return prisma.$transaction(async (tx) => {
    let championTeamId: string | null = null;

    if (championship.format === ChampionshipFormat.LEAGUE) {
      const ranked = await recalculateChampionshipStandings(
        { championshipId: championship.id },
        tx
      );
      championTeamId = ranked[0]?.teamId ?? null;
    } else {
      const finalMatch = await tx.match.findFirst({
        where: {
          championshipId: championship.id,
          bracketStage: BracketStage.FINAL,
          status: { in: [MatchStatus.FINISHED, MatchStatus.WO] },
        },
      });

      if (!finalMatch || !finalMatch.homeTeamId || !finalMatch.awayTeamId) {
        throw new Error(
          "A partida final do campeonato ainda não foi concluída."
        );
      }

      const homeWon =
        (finalMatch.homeScore ?? 0) > (finalMatch.awayScore ?? 0) ||
        ((finalMatch.homeScore ?? 0) === (finalMatch.awayScore ?? 0) &&
          (finalMatch.homePenaltyScore ?? 0) >
            (finalMatch.awayPenaltyScore ?? 0));

      championTeamId = homeWon ? finalMatch.homeTeamId : finalMatch.awayTeamId;
    }

    if (!championTeamId) {
      throw new Error("Não foi possível determinar a equipe campeã.");
    }

    const [championTeam, championMatches, allStats, approvedTeams] =
      await Promise.all([
        tx.team.findUniqueOrThrow({
          where: { id: championTeamId },
          select: { id: true, name: true, logoUrl: true },
        }),
        tx.match.findMany({
          where: {
            championshipId: championship.id,
            status: { in: [MatchStatus.FINISHED, MatchStatus.WO] },
            OR: [
              { homeTeamId: championTeamId },
              { awayTeamId: championTeamId },
            ],
          },
        }),
        tx.matchPlayerStat.findMany({
          where: {
            attended: true,
            match: {
              championshipId: championship.id,
            },
          },
        }),
        tx.championshipRegistration.findMany({
          where: {
            championshipId: championship.id,
            status: RegistrationStatus.APPROVED,
          },
          include: {
            team: {
              include: {
                members: {
                  where: { status: TeamMemberStatus.ACTIVE },
                  select: { userId: true },
                },
              },
            },
          },
        }),
      ]);

    // Conta derrotas da equipe campeã no torneio para verificar título invicto
    let championLossesCount = 0;
    for (const m of championMatches) {
      const isHome = m.homeTeamId === championTeamId;
      const teamScore = isHome ? m.homeScore ?? 0 : m.awayScore ?? 0;
      const oppScore = isHome ? m.awayScore ?? 0 : m.homeScore ?? 0;
      const teamPen = isHome
        ? m.homePenaltyScore ?? 0
        : m.awayPenaltyScore ?? 0;
      const oppPen = isHome
        ? m.awayPenaltyScore ?? 0
        : m.homePenaltyScore ?? 0;

      if (
        teamScore < oppScore ||
        (teamScore === oppScore && teamPen < oppPen)
      ) {
        championLossesCount += 1;
      }
    }

    // Resolve o MVP do campeonato (escolha manual do organizador ou cálculo por pontuação de súmula)
    let resolvedMvpId = params.mvpPlayerId ?? null;
    if (!resolvedMvpId && allStats.length > 0) {
      const mvpScoreByUser = new Map<string, number>();
      for (const s of allStats) {
        const current = mvpScoreByUser.get(s.userId) ?? 0;
        const delta =
          (s.isMvp ? 5 : 0) + s.goalsOrPoints * 2 + s.assists + s.savesOrBlocks;
        mvpScoreByUser.set(s.userId, current + delta);
      }

      let bestScore = -1;
      for (const [userId, score] of mvpScoreByUser.entries()) {
        if (score > bestScore) {
          bestScore = score;
          resolvedMvpId = userId;
        }
      }
    }

    const finishedChampionship = await tx.championship.update({
      where: { id: championship.id },
      data: {
        status: ChampionshipStatus.FINISHED,
        mvpPlayerId: resolvedMvpId,
        endDate: new Date(),
      },
    });

    // Libera os valores mantidos em custódia (escrow) para o organizador após a conclusão
    await tx.paymentTransaction.updateMany({
      where: {
        championshipId: championship.id,
        type: TransactionType.CHAMPIONSHIP_REGISTRATION,
        status: TransactionStatus.PAID,
        escrowStatus: EscrowStatus.HELD_IN_ESCROW,
      },
      data: {
        escrowStatus: EscrowStatus.RELEASED,
        releasedAt: new Date(),
      },
    });

    const participatingUserIds: string[] = [];
    const championUserIds: string[] = [];

    for (const reg of approvedTeams) {
      const memberIds = reg.team.members.map((m) => m.userId);
      participatingUserIds.push(...memberIds);
      if (reg.teamId === championTeamId) {
        championUserIds.push(...memberIds);
      }
    }

    const awardedBadges = await recordChampionshipCompletionForPlayers(
      {
        championshipId: championship.id,
        sportId: championship.sportId,
        championTeamId,
        championLossesCount,
        participatingUserIds,
        championUserIds,
      },
      tx
    );

    await tx.feedPost.create({
      data: {
        authorId: params.actor.id,
        type: FeedPostType.MATCH_RESULT,
        title: `Campeão Coroado: ${championTeam.name} vence ${championship.name}!`,
        content:
          championLossesCount === 0
            ? `Campanha histórica! ${championTeam.name} conquistou o título invicto de ${championship.name}.`
            : `${championTeam.name} sagrou-se grande campeão de ${championship.name}!`,
        imageUrl: championTeam.logoUrl ?? championship.bannerUrl,
        city: championship.city,
        state: championship.state,
        sportId: championship.sportId,
        championshipId: championship.id,
      },
    });

    return {
      championship: finishedChampionship,
      championTeam,
      championLossesCount,
      mvpPlayerId: resolvedMvpId,
      awardedBadges,
    };
  });
}