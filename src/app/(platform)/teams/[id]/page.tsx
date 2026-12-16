import { notFound } from "next/navigation";
import {
  TeamDetailClient,
  type LocalVenueOption,
  type TeamDetailData,
  type TeamFriendlyChallengeItem,
  type TeamMatchItem,
  type TeamMemberItem,
  type TeamPendingInviteItem,
  type ViewerEligibleTeamOption,
} from "@/components/shared/team-detail-client";
import {
  FriendlyStatus,
  TeamMemberRole,
  TeamMemberStatus,
} from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { calculatePlayerOverall } from "@/services/overall.service";

export const dynamic = "force-dynamic";

interface TeamDetailPageProps {
  params: Promise<{ id: string }>;
}

const ROLE_SORT_PRIORITY: Record<TeamMemberRole, number> = {
  CAPTAIN: 0,
  CO_CAPTAIN: 1,
  COACH: 2,
  MEMBER: 3,
};

export default async function TeamDetailPage({ params }: TeamDetailPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const { id } = await params;

  const [team, rawMatches, rawChallenges] = await Promise.all([
    prisma.team.findUnique({
      where: { id },
      include: {
        sport: {
          select: {
            id: true,
            name: true,
            slug: true,
            teamSizeMin: true,
            scoringType: true,
          },
        },
        members: {
          where: {
            status: {
              in: [TeamMemberStatus.ACTIVE, TeamMemberStatus.PENDING_INVITE],
            },
          },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                username: true,
                avatarUrl: true,
                isFederated: true,
                federationName: true,
                federationCode: true,
              },
            },
          },
          orderBy: {
            joinedAt: "asc",
          },
        },
      },
    }),
    prisma.match.findMany({
      where: {
        OR: [{ homeTeamId: id }, { awayTeamId: id }],
      },
      include: {
        homeTeam: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
        awayTeam: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
        venue: {
          select: {
            id: true,
            name: true,
          },
        },
        championship: {
          select: {
            id: true,
            name: true,
          },
        },
        friendlyChallenge: {
          select: {
            notes: true,
          },
        },
      },
      orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
      take: 25,
    }),
    prisma.friendlyChallenge.findMany({
      where: {
        status: {
          in: [FriendlyStatus.OPEN, FriendlyStatus.PENDING_ACCEPTANCE],
        },
        OR: [{ challengerTeamId: id }, { challengedTeamId: id }],
      },
      include: {
        challengerTeam: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            skillLevel: true,
            ratingPoints: true,
          },
        },
        challengedTeam: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            skillLevel: true,
            ratingPoints: true,
          },
        },
        proposedVenue: {
          select: {
            id: true,
            name: true,
            neighborhood: true,
          },
        },
      },
      orderBy: [{ proposedDate: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  if (!team) {
    notFound();
  }

  const activeUserIds = team.members
    .filter((m) => m.status === TeamMemberStatus.ACTIVE)
    .map((m) => m.userId);

  const [managedTeamsRaw, localVenuesRaw, sportProfilesRaw] = await Promise.all([
    prisma.team.findMany({
      where: {
        id: { not: team.id },
        sportId: team.sportId,
        OR: [
          { captainId: user.id },
          {
            members: {
              some: {
                userId: user.id,
                status: TeamMemberStatus.ACTIVE,
                role: {
                  in: [TeamMemberRole.CAPTAIN, TeamMemberRole.CO_CAPTAIN],
                },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
        skillLevel: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.venue.findMany({
      where: {
        city: { equals: team.city, mode: "insensitive" },
        state: team.state,
      },
      select: {
        id: true,
        name: true,
        neighborhood: true,
      },
      orderBy: [{ isVerified: "desc" }, { name: "asc" }],
      take: 30,
    }),
    activeUserIds.length > 0
      ? prisma.playerSportProfile.findMany({
          where: {
            sportId: team.sportId,
            userId: { in: activeUserIds },
          },
        })
      : Promise.resolve([]),
  ]);

  const sportProfileByUserId = new Map(
    sportProfilesRaw.map((sp) => [sp.userId, sp])
  );

  const activeRecords = team.members
    .filter((m) => m.status === TeamMemberStatus.ACTIVE)
    .sort((a, b) => {
      const roleDiff = ROLE_SORT_PRIORITY[a.role] - ROLE_SORT_PRIORITY[b.role];
      if (roleDiff !== 0) return roleDiff;
      return a.joinedAt.getTime() - b.joinedAt.getTime();
    });

  const pendingInviteRecords = team.members.filter(
    (m) => m.status === TeamMemberStatus.PENDING_INVITE
  );

  const members: TeamMemberItem[] = activeRecords.map((member) => {
    const sp = sportProfileByUserId.get(member.userId);
    const calc = calculatePlayerOverall(
      sp
        ? {
            matchesPlayed: sp.matchesPlayed,
            wins: sp.wins,
            draws: sp.draws,
            goalsOrPoints: sp.goalsOrPoints,
            assists: sp.assists,
            savesOrBlocks: sp.savesOrBlocks,
            mvpCount: sp.mvpCount,
            titlesWon: sp.titlesWon,
            ratingPoints: sp.ratingPoints,
            isFederated: member.user.isFederated,
          }
        : { isFederated: member.user.isFederated },
      team.sport.scoringType
    );

    return {
      id: member.id,
      userId: member.userId,
      role: member.role,
      position: member.position ?? sp?.position ?? null,
      dominantSide: sp?.dominantSide ?? null,
      jerseyNumber: member.jerseyNumber,
      isStarter: member.isStarter,
      lineupSlot: member.lineupSlot,
      joinedAt: member.joinedAt.toISOString(),
      overall: calc.overall,
      tier: calc.tier,
      attributes: calc.attributes,
      sportStats: {
        matchesPlayed: sp?.matchesPlayed ?? 0,
        wins: sp?.wins ?? 0,
        draws: sp?.draws ?? 0,
        goalsOrPoints: sp?.goalsOrPoints ?? 0,
        assists: sp?.assists ?? 0,
        savesOrBlocks: sp?.savesOrBlocks ?? 0,
        mvpCount: sp?.mvpCount ?? 0,
        titlesWon: sp?.titlesWon ?? 0,
        ratingPoints: sp?.ratingPoints ?? 1000,
      },
      user: {
        id: member.user.id,
        fullName: member.user.fullName,
        username: member.user.username,
        avatarUrl: member.user.avatarUrl,
        isFederated: member.user.isFederated,
        federationName: member.user.federationName,
        federationCode: member.user.federationCode,
      },
    };
  });

  const pendingInvites: TeamPendingInviteItem[] = pendingInviteRecords.map(
    (invite) => ({
      id: invite.id,
      status: invite.status,
      position: invite.position,
      createdAt: invite.joinedAt.toISOString(),
      invitedUser: {
        id: invite.user.id,
        fullName: invite.user.fullName,
        username: invite.user.username,
        avatarUrl: invite.user.avatarUrl,
      },
    })
  );

  const matches: TeamMatchItem[] = rawMatches.map((match) => ({
    id: match.id,
    type: match.type,
    status: match.status,
    scheduledAt: match.scheduledAt ? match.scheduledAt.toISOString() : null,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    notes: match.scoresheetNotes ?? match.friendlyChallenge?.notes ?? null,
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
    venue: match.venue
      ? {
          id: match.venue.id,
          name: match.venue.name,
        }
      : null,
    championship: match.championship
      ? {
          id: match.championship.id,
          name: match.championship.name,
        }
      : null,
  }));

  const friendlyChallenges: TeamFriendlyChallengeItem[] = rawChallenges.map(
    (challenge) => ({
      id: challenge.id,
      status: challenge.status,
      proposedDate: challenge.proposedDate.toISOString(),
      city: challenge.city,
      state: challenge.state,
      skillLevel: challenge.skillLevel,
      notes: challenge.notes,
      challengerTeam: {
        id: challenge.challengerTeam.id,
        name: challenge.challengerTeam.name,
        logoUrl: challenge.challengerTeam.logoUrl,
        skillLevel: challenge.challengerTeam.skillLevel,
        ratingPoints: challenge.challengerTeam.ratingPoints,
      },
      challengedTeam: challenge.challengedTeam
        ? {
            id: challenge.challengedTeam.id,
            name: challenge.challengedTeam.name,
            logoUrl: challenge.challengedTeam.logoUrl,
            skillLevel: challenge.challengedTeam.skillLevel,
            ratingPoints: challenge.challengedTeam.ratingPoints,
          }
        : null,
      proposedVenue: challenge.proposedVenue
        ? {
            id: challenge.proposedVenue.id,
            name: challenge.proposedVenue.name,
            neighborhood: challenge.proposedVenue.neighborhood,
          }
        : null,
    })
  );

  const viewerEligibleTeams: ViewerEligibleTeamOption[] = managedTeamsRaw.map(
    (t) => ({
      id: t.id,
      name: t.name,
      city: t.city,
      state: t.state,
      skillLevel: t.skillLevel,
    })
  );

  const localVenues: LocalVenueOption[] = localVenuesRaw.map((v) => ({
    id: v.id,
    name: v.name,
    neighborhood: v.neighborhood,
  }));

  const teamData: TeamDetailData = {
    id: team.id,
    name: team.name,
    slug: team.slug,
    description: team.description,
    logoUrl: team.logoUrl,
    city: team.city,
    state: team.state,
    skillLevel: team.skillLevel,
    ratingPoints: team.ratingPoints,
    isUniversityAthletic: team.isUniversityAthletic,
    universityName: team.universityName,
    formation: team.formation,
    sport: {
      id: team.sport.id,
      name: team.sport.name,
      slug: team.sport.slug,
      teamSizeMin: team.sport.teamSizeMin,
      scoringType: team.sport.scoringType,
    },
    members,
    pendingInvites,
    matches,
    friendlyChallenges,
  };

  const isMember = activeRecords.some((m) => m.userId === user.id);
  const isCaptain =
    team.captainId === user.id ||
    activeRecords.some(
      (m) =>
        m.userId === user.id &&
        (m.role === TeamMemberRole.CAPTAIN ||
          m.role === TeamMemberRole.CO_CAPTAIN)
    );

  const canManageLineup =
    isCaptain ||
    activeRecords.some(
      (m) => m.userId === user.id && m.role === TeamMemberRole.COACH
    );

  const viewerPendingMembershipId =
    pendingInviteRecords.find((invite) => invite.userId === user.id)?.id ?? null;

  return (
    <TeamDetailClient
      team={teamData}
      currentUserId={user.id}
      isCaptain={isCaptain}
      canManageLineup={canManageLineup}
      isMember={isMember}
      viewerPendingMembershipId={viewerPendingMembershipId}
      viewerEligibleTeams={viewerEligibleTeams}
      localVenues={localVenues}
    />
  );
}