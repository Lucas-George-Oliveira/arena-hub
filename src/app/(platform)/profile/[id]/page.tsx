import { notFound } from "next/navigation";
import {
  ProfileDetailClient,
  type ProfileDetailData,
} from "@/components/shared/profile-detail-client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { getGamifiedAthleteProfile } from "@/services/gamification.service";
import {
  canUserSendMessageTo,
  getRelationshipBetweenUsers,
} from "@/services/social.service";
import {
  FriendshipStatus,
  ReviewTargetType,
  UserRole,
} from "@/generated/prisma/client";

export const dynamic = "force-dynamic";

interface ProfileDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ProfileDetailPage({
  params,
}: ProfileDetailPageProps) {
  const currentUser = await requireUser({ mode: "redirect" });
  const { id } = await params;

  const isOwnProfile = currentUser.id === id;

  const [
    profileData,
    allSports,
    relationshipInfo,
    messagePermission,
    organizerReviews,
    myVerificationRequests,
    myFederationRequests,
    friendsCount,
  ] = await Promise.all([
    getGamifiedAthleteProfile(id),
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    getRelationshipBetweenUsers(currentUser.id, id),
    !isOwnProfile
      ? canUserSendMessageTo(currentUser.id, id)
      : Promise.resolve({ allowed: false }),
    prisma.entityReview.findMany({
      where: {
        targetType: ReviewTargetType.ORGANIZER,
        targetUserId: id,
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        reviewer: {
          select: {
            id: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    }),
    isOwnProfile
      ? prisma.verificationRequest.findMany({
          where: { userId: currentUser.id },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      : Promise.resolve([]),
    isOwnProfile
      ? prisma.federationVerificationRequest.findMany({
          where: { userId: currentUser.id },
          orderBy: { createdAt: "desc" },
          take: 10,
          include: {
            sport: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
    prisma.friendship.count({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [{ requesterId: id }, { addresseeId: id }],
      },
    }),
  ]);

  if (!profileData) {
    notFound();
  }

  const { user, totals } = profileData;
  const isViewerAdmin = hasRole(currentUser, UserRole.ADMIN);
  const canViewPrivateStats =
    isOwnProfile ||
    isViewerAdmin ||
    user.showStatsPublicly ||
    relationshipInfo.relationship === "FRIENDS";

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
    isVerifiedOrganizer: user.isVerifiedOrganizer,
    isFederated: user.isFederated,
    federationName: user.federationName,
    federationCode: user.federationCode,
    organizerRatingAvg: user.organizerRatingAvg,
    organizerRatingCount: user.organizerRatingCount,
    friendsCount,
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
      teamRatingPoints: tm.team.ratingPoints,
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

  const myReview = organizerReviews.find((r) => r.reviewerId === currentUser.id);

  return (
    <ProfileDetailClient
      profile={serializedProfile}
      isOwnProfile={isOwnProfile}
      allSports={allSports}
      relationship={relationshipInfo.relationship}
      friendshipId={relationshipInfo.friendshipId}
      canSendMessage={messagePermission.allowed}
      canViewStats={canViewPrivateStats}
      organizerReviews={organizerReviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
        reviewer: r.reviewer,
      }))}
      myOrganizerReview={
        myReview
          ? { rating: myReview.rating, comment: myReview.comment ?? "" }
          : undefined
      }
      verificationRequests={myVerificationRequests.map((v) => ({
        id: v.id,
        type: v.type,
        status: v.status,
        legalName: v.legalName,
        rejectionReason: v.rejectionReason,
        createdAt: v.createdAt.toISOString(),
      }))}
      federationRequests={myFederationRequests.map((f) => ({
        id: f.id,
        federationName: f.federationName,
        federationCode: f.federationCode,
        sportName: f.sport?.name ?? null,
        status: f.status,
        rejectionReason: f.rejectionReason,
        createdAt: f.createdAt.toISOString(),
      }))}
    />
  );
}