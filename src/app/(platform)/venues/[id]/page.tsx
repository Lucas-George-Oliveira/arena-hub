import { notFound } from "next/navigation";
import {
  VenueDetailClient,
  type VenueDetailData,
} from "@/components/shared/venue-detail-client";
import type { VenueAmenitiesState } from "@/components/shared/venue-form";
import {
  BoostStatus,
  ChampionshipStatus,
  ReviewTargetType,
  UserRole,
} from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

interface VenueDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function VenueDetailPage({
  params,
}: VenueDetailPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const { id } = await params;

  const venue = await prisma.venue.findUnique({
    where: { id },
    include: {
      owner: {
        select: {
          id: true,
          fullName: true,
          username: true,
        },
      },
    },
  });

  if (!venue) {
    notFound();
  }

  const [venueSports, allSports, activeBoost, hostedChampionships, venueReviews] =
    await Promise.all([
      prisma.venueSport.findMany({
        where: { venueId: venue.id },
        include: {
          sport: { select: { id: true, name: true } },
        },
      }),
      prisma.sport.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.boostCampaign.findFirst({
        where: {
          venueId: venue.id,
          status: BoostStatus.ACTIVE,
          endsAt: { gt: new Date() },
        },
        select: { id: true },
      }),
      prisma.championship.findMany({
        where: {
          venueId: venue.id,
          status: { not: ChampionshipStatus.DRAFT },
        },
        include: {
          sport: { select: { name: true } },
        },
        orderBy: { startDate: "asc" },
        take: 10,
      }),
      prisma.entityReview.findMany({
        where: {
          targetType: ReviewTargetType.VENUE,
          targetVenueId: venue.id,
        },
        orderBy: { createdAt: "desc" },
        take: 30,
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
    ]);

  const isOwner =
    venue.ownerId === user.id ||
    hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });

  const serializedVenue: VenueDetailData = {
    id: venue.id,
    name: venue.name,
    description: venue.description,
    address: venue.address,
    neighborhood: venue.neighborhood,
    city: venue.city,
    state: venue.state,
    zipCode: venue.zipCode,
    coverImageUrl: venue.coverImageUrl,
    galleryUrls: venue.galleryUrls,
    hourlyRateCents: venue.hourlyRateCents,
    phone: venue.phone,
    whatsapp: venue.whatsapp,
    isVerified: venue.isVerified,
    isBoosted: Boolean(activeBoost),
    ratingAvg: venue.ratingAvg,
    ratingCount: venue.ratingCount,
    amenities:
      venue.amenities && typeof venue.amenities === "object"
        ? (venue.amenities as Partial<VenueAmenitiesState>)
        : null,
    owner: venue.owner,
    sports: venueSports.map((vs) => ({
      id: vs.id,
      sportId: vs.sportId,
      sportName: vs.sport.name,
      courtCount: vs.courtCount,
      surfaceType: vs.surfaceType,
    })),
    championships: hostedChampionships.map((champ) => ({
      id: champ.id,
      name: champ.name,
      status: champ.status,
      startDate: champ.startDate.toISOString(),
      sportName: champ.sport.name,
    })),
  };

  const myReview = venueReviews.find((r) => r.reviewerId === user.id);

  return (
    <VenueDetailClient
      venue={serializedVenue}
      isOwner={isOwner}
      currentUserId={user.id}
      allSports={allSports}
      reviews={venueReviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
        reviewer: r.reviewer,
      }))}
      myReview={
        myReview
          ? { rating: myReview.rating, comment: myReview.comment ?? "" }
          : undefined
      }
    />
  );
}