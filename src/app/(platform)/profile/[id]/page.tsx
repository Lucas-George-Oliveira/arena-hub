import { notFound } from "next/navigation";
import {
  ProfileDetailClient,
  type ProfileDetailData,
} from "@/components/shared/profile-detail-client";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { getGamifiedAthleteProfile } from "@/services/gamification.service";

export const dynamic = "force-dynamic";

interface ProfileDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ProfileDetailPage({
  params,
}: ProfileDetailPageProps) {
  const currentUser = await requireUser({ mode: "redirect" });
  const { id } = await params;

  const [profileData, allSports] = await Promise.all([
    getGamifiedAthleteProfile(id),
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  if (!profileData) {
    notFound();
  }

  const { user, totals } = profileData;

  const serializedProfile: ProfileDetailData = {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    bio: user.bio,
    avatarUrl: user.avatarUrl,
    city: user.city,
    state: user.state,
    role: user.role,
    roles: user.roles,
    totals,
    sportProfiles: user.sportProfiles.map((sp) => ({
      id: sp.id,
      sportId: sp.sportId,
      sportName: sp.sport.name,
      position: sp.position,
      dominantSide: sp.dominantSide,
      skillLevel: sp.skillLevel,
      ratingPoints: sp.ratingPoints,
      matchesPlayed: sp.matchesPlayed,
      wins: sp.wins,
      draws: sp.draws,
      losses: sp.losses,
      championshipsPlayed: sp.championshipsPlayed,
      titlesWon: sp.titlesWon,
      goalsOrPoints: sp.goalsOrPoints,
      assists: sp.assists,
      savesOrBlocks: sp.savesOrBlocks,
      mvpCount: sp.mvpCount,
    })),
    badges: user.badges.map((ub) => ({
      id: ub.id,
      awardedAt: ub.awardedAt.toISOString(),
      badgeName: ub.badge.name,
      badgeDescription: ub.badge.description,
      championshipName: ub.championship?.name ?? null,
    })),
    teams: user.teamMemberships.map((tm) => ({
      id: tm.id,
      role: tm.role,
      jerseyNumber: tm.jerseyNumber,
      teamId: tm.team.id,
      teamName: tm.team.name,
      sportName: tm.team.sport.name,
    })),
    recentMatches: user.matchStats.map((ms) => ({
      id: ms.id,
      matchId: ms.match.id,
      sportName: ms.match.sport.name,
      scheduledAt: (ms.match.scheduledAt ?? ms.match.createdAt).toISOString(),
      homeTeamName: ms.match.homeTeam?.name ?? "Mandante",
      awayTeamName: ms.match.awayTeam?.name ?? "Visitante",
      homeScore: ms.match.homeScore,
      awayScore: ms.match.awayScore,
      goalsOrPoints: ms.goalsOrPoints,
      assists: ms.assists,
      savesOrBlocks: ms.savesOrBlocks,
      isMvp: ms.isMvp,
    })),
  };

  return (
    <ProfileDetailClient
      profile={serializedProfile}
      isOwnProfile={currentUser.id === user.id}
      allSports={allSports}
    />
  );
}