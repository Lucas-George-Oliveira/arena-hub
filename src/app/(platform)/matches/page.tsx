import {
  MatchesExplorerClient,
  type FriendlyMatchSummaryItem,
  type MatchChallengeItem,
} from "@/components/shared/matches-explorer-client";
import {
  MatchType,
  SkillLevel,
  TeamMemberRole,
  TeamMemberStatus,
} from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/rbac";
import { resolveOfficialCityName } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import { listFriendlyChallenges } from "@/services/matchmaking.service";
import { BRAZILIAN_STATES, SKILL_LEVELS } from "@/validations/profile.schema";

export const dynamic = "force-dynamic";

interface MatchesPageProps {
  searchParams: Promise<{
    state?: string;
    city?: string;
    sportId?: string;
    skillLevel?: string;
  }>;
}

export default async function MatchesPage({ searchParams }: MatchesPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const hasLocationParams =
    params.state !== undefined || params.city !== undefined;
  const rawState = hasLocationParams
    ? (params.state?.trim().toUpperCase() ?? "")
    : user.state;
  const selectedState =
    rawState && (BRAZILIAN_STATES as readonly string[]).includes(rawState)
      ? rawState
      : "";
  const rawCity = hasLocationParams ? (params.city?.trim() ?? "") : user.city;
  const selectedCity =
    rawCity && selectedState
      ? (await resolveOfficialCityName(rawCity, selectedState)).city
      : rawCity;

  const selectedSportId = params.sportId?.trim() ?? "";
  const selectedSkillLevel = (SKILL_LEVELS as readonly string[]).includes(
    params.skillLevel ?? ""
  )
    ? (params.skillLevel as SkillLevel)
    : undefined;

  const [sports, managedTeamsRaw, venuesRaw] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.team.findMany({
      where: {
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
      include: {
        sport: { select: { name: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.venue.findMany({
      where: {
        ...(selectedState ? { state: selectedState } : {}),
      },
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
      },
      orderBy: [{ isVerified: "desc" }, { name: "asc" }],
      take: 50,
    }),
  ]);

  const userTeamIds = managedTeamsRaw.map((t) => t.id);

  const [challengesRaw, matchesRaw] = await Promise.all([
    listFriendlyChallenges({
      city: selectedCity || undefined,
      state: selectedState || undefined,
      sportId: selectedSportId || undefined,
      skillLevel: selectedSkillLevel,
      userTeamIds,
      limit: 30,
    }),
    prisma.match.findMany({
      where: {
        type: MatchType.FRIENDLY,
        ...(selectedSportId ? { sportId: selectedSportId } : {}),
        ...(selectedCity || selectedState
          ? {
              OR: [
                {
                  homeTeam: {
                    ...(selectedCity
                      ? { city: { equals: selectedCity, mode: "insensitive" } }
                      : {}),
                    ...(selectedState ? { state: selectedState } : {}),
                  },
                },
                {
                  venue: {
                    ...(selectedCity
                      ? { city: { equals: selectedCity, mode: "insensitive" } }
                      : {}),
                    ...(selectedState ? { state: selectedState } : {}),
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        sport: { select: { id: true, name: true } },
        homeTeam: {
          select: { id: true, name: true, city: true, state: true },
        },
        awayTeam: {
          select: { id: true, name: true, city: true, state: true },
        },
        venue: {
          select: { id: true, name: true, city: true, state: true },
        },
      },
      orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
      take: 24,
    }),
  ]);

  const initialChallenges: MatchChallengeItem[] = challengesRaw.map((item) => ({
    id: item.id,
    status: item.status,
    city: item.city,
    state: item.state,
    proposedDate: item.proposedDate.toISOString(),
    skillLevel: item.skillLevel,
    notes: item.notes,
    sport: {
      id: item.sport.id,
      name: item.sport.name,
    },
    challengerTeam: {
      id: item.challengerTeam.id,
      name: item.challengerTeam.name,
      logoUrl: item.challengerTeam.logoUrl,
      skillLevel: item.challengerTeam.skillLevel,
      ratingPoints: item.challengerTeam.ratingPoints,
    },
    challengedTeam: item.challengedTeam
      ? {
          id: item.challengedTeam.id,
          name: item.challengedTeam.name,
          logoUrl: item.challengedTeam.logoUrl,
        }
      : null,
    proposedVenue: item.proposedVenue
      ? {
          id: item.proposedVenue.id,
          name: item.proposedVenue.name,
          neighborhood: item.proposedVenue.neighborhood,
        }
      : null,
  }));

  const initialMatches: FriendlyMatchSummaryItem[] = matchesRaw.map((m) => ({
    id: m.id,
    type: m.type,
    status: m.status,
    scheduledAt: m.scheduledAt ? m.scheduledAt.toISOString() : null,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    sport: m.sport,
    homeTeam: m.homeTeam,
    awayTeam: m.awayTeam,
    venue: m.venue,
  }));

  return (
    <div className="mx-auto max-w-6xl">
      <MatchesExplorerClient
        initialState={selectedState}
        initialCity={selectedCity}
        initialSportId={selectedSportId}
        initialSkillLevel={selectedSkillLevel ?? ""}
        sports={sports}
        managedTeams={managedTeamsRaw.map((t) => ({
          id: t.id,
          name: t.name,
          sportId: t.sportId,
          sportName: t.sport.name,
          city: t.city,
          state: t.state,
          skillLevel: t.skillLevel,
        }))}
        venues={venuesRaw}
        initialChallenges={initialChallenges}
        initialMatches={initialMatches}
      />
    </div>
  );
}
