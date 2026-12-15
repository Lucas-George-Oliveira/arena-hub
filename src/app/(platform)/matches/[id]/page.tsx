import { notFound } from "next/navigation";
import {
  MatchDetailClient,
  type MatchDetailData,
  type MatchRecordedStatItem,
  type MatchRosterPlayerItem,
  type MatchVenueOption,
} from "@/components/shared/match-detail-client";
import {
  MatchStatus,
  MatchType,
  TeamMemberRole,
  TeamMemberStatus,
  UserRole,
} from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { parseSportStatSchema } from "@/lib/sports/sport-schema";

export const dynamic = "force-dynamic";

interface MatchDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function MatchDetailPage({
  params,
}: MatchDetailPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const { id } = await params;

  const match = await prisma.match.findUnique({
    where: { id },
    include: {
      sport: {
        select: {
          id: true,
          name: true,
          scoringType: true,
          statSchema: true,
        },
      },
      venue: {
        select: { id: true, name: true, address: true },
      },
      championship: {
        select: {
          id: true,
          name: true,
          organizerId: true,
          city: true,
          state: true,
        },
      },
      friendlyChallenge: {
        select: {
          id: true,
          notes: true,
        },
      },
      homeTeam: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
          city: true,
          state: true,
          captainId: true,
          members: {
            where: {
              status: TeamMemberStatus.ACTIVE,
              role: { not: TeamMemberRole.COACH },
            },
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  username: true,
                  avatarUrl: true,
                },
              },
            },
            orderBy: { joinedAt: "asc" },
          },
        },
      },
      awayTeam: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
          city: true,
          state: true,
          captainId: true,
          members: {
            where: {
              status: TeamMemberStatus.ACTIVE,
              role: { not: TeamMemberRole.COACH },
            },
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  username: true,
                  avatarUrl: true,
                },
              },
            },
            orderBy: { joinedAt: "asc" },
          },
        },
      },
      playerStats: true,
    },
  });

  if (!match) {
    notFound();
  }

  const cityForVenues =
    match.championship?.city ??
    match.homeTeam?.city ??
    match.awayTeam?.city ??
    null;
  const stateForVenues =
    match.championship?.state ??
    match.homeTeam?.state ??
    match.awayTeam?.state ??
    null;

  const statUserIds = Array.from(
    new Set(match.playerStats.map((s) => s.userId))
  );

  const [mvpUser, statUsersRaw, localVenuesRaw] = await Promise.all([
    match.mvpPlayerId
      ? prisma.user.findUnique({
          where: { id: match.mvpPlayerId },
          select: { id: true, fullName: true, username: true },
        })
      : Promise.resolve(null),
    statUserIds.length > 0
      ? prisma.user.findMany({
          where: { id: { in: statUserIds } },
          select: {
            id: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        })
      : Promise.resolve([]),
    cityForVenues && stateForVenues
      ? prisma.venue.findMany({
          where: {
            city: { equals: cityForVenues, mode: "insensitive" },
            state: stateForVenues,
          },
          select: {
            id: true,
            name: true,
            neighborhood: true,
          },
          orderBy: [{ isVerified: "desc" }, { name: "asc" }],
          take: 40,
        })
      : Promise.resolve([]),
  ]);

  const userMap = new Map(statUsersRaw.map((u) => [u.id, u]));

  const homeRoster: MatchRosterPlayerItem[] = (
    match.homeTeam?.members ?? []
  ).map((m) => ({
    userId: m.user.id,
    teamId: match.homeTeam!.id,
    fullName: m.user.fullName,
    username: m.user.username,
    avatarUrl: m.user.avatarUrl,
    position: m.position,
    jerseyNumber: m.jerseyNumber,
  }));

  const awayRoster: MatchRosterPlayerItem[] = (
    match.awayTeam?.members ?? []
  ).map((m) => ({
    userId: m.user.id,
    teamId: match.awayTeam!.id,
    fullName: m.user.fullName,
    username: m.user.username,
    avatarUrl: m.user.avatarUrl,
    position: m.position,
    jerseyNumber: m.jerseyNumber,
  }));

  const recordedStats: MatchRecordedStatItem[] = match.playerStats.map((s) => {
    const profile = userMap.get(s.userId);
    return {
      id: s.id,
      userId: s.userId,
      teamId: s.teamId,
      fullName: profile?.fullName ?? "Atleta",
      username: profile?.username ?? "atleta",
      avatarUrl: profile?.avatarUrl ?? null,
      attended: s.attended,
      goalsOrPoints: s.goalsOrPoints,
      assists: s.assists,
      savesOrBlocks: s.savesOrBlocks,
      setsWon: s.setsWon,
      yellowCards: s.yellowCards,
      redCards: s.redCards,
      isMvp: s.isMvp,
    };
  });

  const isMatchOpenForResult =
    match.status !== MatchStatus.FINISHED &&
    match.status !== MatchStatus.WO &&
    match.status !== MatchStatus.CANCELLED &&
    Boolean(match.homeTeamId && match.awayTeamId);

  let canRecordResult = false;
  if (isMatchOpenForResult) {
    if (match.type === MatchType.FRIENDLY) {
      const isHomeManager =
        match.homeTeam?.captainId === user.id ||
        match.homeTeam?.members.some(
          (m) =>
            m.userId === user.id &&
            (m.role === TeamMemberRole.CAPTAIN ||
              m.role === TeamMemberRole.CO_CAPTAIN)
        );
      const isAwayManager =
        match.awayTeam?.captainId === user.id ||
        match.awayTeam?.members.some(
          (m) =>
            m.userId === user.id &&
            (m.role === TeamMemberRole.CAPTAIN ||
              m.role === TeamMemberRole.CO_CAPTAIN)
        );
      canRecordResult = Boolean(isHomeManager || isAwayManager);
    } else if (match.type === MatchType.CHAMPIONSHIP && match.championship) {
      const isOrg = match.championship.organizerId === user.id;
      const isAdmin = hasRole(user, UserRole.ADMIN, {
        allowAdminOverride: false,
      });
      canRecordResult = isOrg || isAdmin;
    }
  }

  const localVenues: MatchVenueOption[] = localVenuesRaw.map((v) => ({
    id: v.id,
    name: v.name,
    neighborhood: v.neighborhood,
  }));

  const matchData: MatchDetailData = {
    id: match.id,
    type: match.type,
    status: match.status,
    roundNumber: match.roundNumber,
    bracketStage: match.bracketStage,
    scheduledAt: match.scheduledAt ? match.scheduledAt.toISOString() : null,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    homePenaltyScore: match.homePenaltyScore,
    awayPenaltyScore: match.awayPenaltyScore,
    scoresheetNotes: match.scoresheetNotes,
    challengeNotes: match.friendlyChallenge?.notes ?? null,
    verifiedByOrganizer: match.verifiedByOrganizer,
    sport: {
      id: match.sport.id,
      name: match.sport.name,
      scoringType: match.sport.scoringType,
      statSchema: parseSportStatSchema(
        match.sport.statSchema,
        match.sport.scoringType
      ),
    },
    venue: match.venue,
    championship: match.championship
      ? {
          id: match.championship.id,
          name: match.championship.name,
        }
      : null,
    homeTeam: match.homeTeam
      ? {
          id: match.homeTeam.id,
          name: match.homeTeam.name,
          logoUrl: match.homeTeam.logoUrl,
        }
      : null,
    awayTeam: match.awayTeam
      ? {
          id: match.awayTeam.id,
          name: match.awayTeam.name,
          logoUrl: match.awayTeam.logoUrl,
        }
      : null,
    mvpPlayer: mvpUser,
    homeRoster,
    awayRoster,
    recordedStats,
  };

  return (
    <MatchDetailClient
      match={matchData}
      canRecordResult={canRecordResult}
      localVenues={localVenues}
    />
  );
}