import { notFound } from "next/navigation";
import {
  ChampionshipDetailClient,
  type ChampionshipDetailData,
  type ChampionshipGroupItem,
  type ChampionshipMatchItem,
  type ChampionshipRegistrationItem,
  type ChampionshipStandingItem,
  type EligibleCaptainTeamOption,
} from "@/components/shared/championship-detail-client";
import {
  TeamMemberRole,
  TeamMemberStatus,
  TransactionStatus,
  UserRole,
} from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { calculateRegistrationFeeBreakdown } from "@/services/registration-billing.service";

export const dynamic = "force-dynamic";

interface ChampionshipDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ChampionshipDetailPage({
  params,
}: ChampionshipDetailPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const { id } = await params;

  const championship = await prisma.championship.findUnique({
    where: { id },
    include: {
      sport: {
        select: { id: true, name: true, scoringType: true },
      },
      venue: {
        select: { id: true, name: true, address: true },
      },
      organizer: {
        select: {
          id: true,
          fullName: true,
          username: true,
          isVerifiedOrganizer: true,
          organizerRatingAvg: true,
          organizerRatingCount: true,
        },
      },
      registrations: {
        include: {
          team: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              city: true,
              state: true,
              ratingPoints: true,
              isUniversityAthletic: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      groups: {
        orderBy: { order: "asc" },
      },
      standings: {
        include: {
          team: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
            },
          },
        },
        orderBy: [{ rank: "asc" }, { points: "desc" }],
      },
      matches: {
        include: {
          homeTeam: {
            select: { id: true, name: true, logoUrl: true },
          },
          awayTeam: {
            select: { id: true, name: true, logoUrl: true },
          },
          venue: {
            select: { id: true, name: true },
          },
          group: {
            select: { id: true, name: true },
          },
        },
        orderBy: [
          { roundNumber: "asc" },
          { bracketPosition: "asc" },
          { scheduledAt: "asc" },
        ],
      },
    },
  });

  if (!championship) {
    notFound();
  }

  const registrationIds = championship.registrations.map((r) => r.id);

  const [mvpUser, managedTeamsRaw, pendingTransactionsRaw, feeBreakdown] =
    await Promise.all([
      championship.mvpPlayerId
        ? prisma.user.findUnique({
            where: { id: championship.mvpPlayerId },
            select: { id: true, fullName: true, username: true },
          })
        : Promise.resolve(null),
      prisma.team.findMany({
        where: {
          sportId: championship.sportId,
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
        },
        orderBy: { name: "asc" },
      }),
      registrationIds.length > 0
        ? prisma.paymentTransaction.findMany({
            where: {
              registration: {
                id: { in: registrationIds },
              },
              payerId: user.id,
              status: TransactionStatus.PENDING,
            },
            select: {
              id: true,
              registration: {
                select: {
                  id: true,
                },
              },
            },
          })
        : Promise.resolve([]),
      calculateRegistrationFeeBreakdown(championship.registrationFeeCents),
    ]);

  const pendingTxByRegId = new Map<string, string>();
  for (const tx of pendingTransactionsRaw) {
    if (tx.registration?.id) {
      pendingTxByRegId.set(tx.registration.id, tx.id);
    }
  }

  const registrations: ChampionshipRegistrationItem[] =
    championship.registrations.map((reg) => ({
      id: reg.id,
      status: reg.status,
      notes: reg.notes,
      createdAt: reg.createdAt.toISOString(),
      pendingTransactionId: pendingTxByRegId.get(reg.id) ?? null,
      team: {
        id: reg.team.id,
        name: reg.team.name,
        logoUrl: reg.team.logoUrl,
        city: reg.team.city,
        state: reg.team.state,
        ratingPoints: reg.team.ratingPoints,
        isUniversityAthletic: reg.team.isUniversityAthletic,
      },
    }));

  const groups: ChampionshipGroupItem[] = championship.groups.map((g) => ({
    id: g.id,
    name: g.name,
    order: g.order,
  }));

  const standings: ChampionshipStandingItem[] = championship.standings.map(
    (s) => ({
      id: s.id,
      groupId: s.groupId,
      rank: s.rank,
      played: s.played,
      won: s.won,
      drawn: s.drawn,
      lost: s.lost,
      goalsFor: s.goalsFor,
      goalsAgainst: s.goalsAgainst,
      goalDifference: s.goalDifference,
      points: s.points,
      yellowCards: s.yellowCards,
      redCards: s.redCards,
      team: {
        id: s.team.id,
        name: s.team.name,
        logoUrl: s.team.logoUrl,
      },
    })
  );

  const matches: ChampionshipMatchItem[] = championship.matches.map((m) => ({
    id: m.id,
    status: m.status,
    roundNumber: m.roundNumber,
    bracketStage: m.bracketStage,
    bracketPosition: m.bracketPosition,
    scheduledAt: m.scheduledAt ? m.scheduledAt.toISOString() : null,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    homePenaltyScore: m.homePenaltyScore,
    awayPenaltyScore: m.awayPenaltyScore,
    homeTeam: m.homeTeam
      ? {
          id: m.homeTeam.id,
          name: m.homeTeam.name,
          logoUrl: m.homeTeam.logoUrl,
        }
      : null,
    awayTeam: m.awayTeam
      ? {
          id: m.awayTeam.id,
          name: m.awayTeam.name,
          logoUrl: m.awayTeam.logoUrl,
        }
      : null,
    venue: m.venue
      ? {
          id: m.venue.id,
          name: m.venue.name,
        }
      : null,
    group: m.group
      ? {
          id: m.group.id,
          name: m.group.name,
        }
      : null,
  }));

  const registeredTeamIds = new Set(
    championship.registrations
      .filter((r) => r.status !== "REJECTED" && r.status !== "CANCELLED")
      .map((r) => r.teamId)
  );

  const eligibleCaptainTeams: EligibleCaptainTeamOption[] = managedTeamsRaw
    .filter((t) => !registeredTeamIds.has(t.id))
    .map((t) => ({
      id: t.id,
      name: t.name,
      city: t.city,
      state: t.state,
    }));

  const isOrganizer =
    championship.organizerId === user.id ||
    hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });

  const detailData: ChampionshipDetailData = {
    id: championship.id,
    name: championship.name,
    slug: championship.slug,
    description: championship.description,
    rulesText: championship.rulesText,
    bannerUrl: championship.bannerUrl,
    city: championship.city,
    state: championship.state,
    scope: championship.scope,
    targetCities: championship.targetCities,
    targetStates: championship.targetStates,
    targetRegions: championship.targetRegions,
    format: championship.format,
    status: championship.status,
    minTeams: championship.minTeams,
    maxTeams: championship.maxTeams,
    registrationFeeCents: championship.registrationFeeCents,
    prizePoolDescription: championship.prizePoolDescription,
    registrationDeadline: championship.registrationDeadline.toISOString(),
    startDate: championship.startDate.toISOString(),
    endDate: championship.endDate ? championship.endDate.toISOString() : null,
    pointsWin: championship.pointsWin,
    pointsDraw: championship.pointsDraw,
    pointsLoss: championship.pointsLoss,
    sport: championship.sport,
    venue: championship.venue,
    organizer: championship.organizer,
    mvpPlayer: mvpUser,
    registrations,
    groups,
    standings,
    matches,
  };

  return (
    <ChampionshipDetailClient
      championship={detailData}
      isOrganizer={isOrganizer}
      eligibleCaptainTeams={eligibleCaptainTeams}
      feeBreakdown={feeBreakdown}
    />
  );
}