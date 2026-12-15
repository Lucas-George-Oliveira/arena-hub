import {
  BoostStatus,
  BoostTargetType,
  ChampionshipScope,
  ChampionshipStatus,
  FeedPostType,
  Prisma,
  TransactionStatus,
  TransactionType,
  UserRole,
} from "@/generated/prisma/client";
import { AuthError, hasRole } from "@/lib/auth/rbac";
import {
  formatCityState,
  getRegionByState,
  resolveOfficialCityName,
} from "@/lib/geo/brazil-locations";
import {
  getPaymentProvider,
  type PaymentMethod,
} from "@/lib/payments/payment-provider";
import { prisma } from "@/lib/prisma";
import type { VenueSportEntryInput } from "@/validations/venue-boost.schema";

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

export async function generateUniqueVenueSlug(
  name: string,
  db: DbClient = prisma
): Promise<string> {
  const base = slugifyBase(name) || "arena";
  let candidate = base;
  let suffix = 2;

  while (true) {
    const existing = await db.venue.findUnique({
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

export async function assertVenueOwner(
  venueId: string,
  user: { id: string; role: UserRole; roles: UserRole[] },
  db: DbClient = prisma
) {
  const venue = await db.venue.findUnique({
    where: { id: venueId },
  });

  if (!venue) {
    throw new Error("Arena/local de jogos não encontrado.");
  }

  const isOwner = venue.ownerId === user.id;
  const isAdmin = hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });

  if (!isOwner && !isAdmin) {
    throw new AuthError(
      "FORBIDDEN",
      "Apenas o proprietário desta arena ou um administrador pode gerenciá-la."
    );
  }

  return venue;
}

/**
 * Cadastra um novo local de jogos (arena/quadra) com suas modalidades atendidas
 * e publica opcionalmente um card de novidade no feed da cidade.
 */
export async function createVenue(params: {
  ownerId: string;
  name: string;
  description?: string | null;
  address: string;
  neighborhood?: string | null;
  city: string;
  state: string;
  zipCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  coverImageUrl?: string | null;
  galleryUrls?: string[];
  amenities?: Record<string, unknown> | null;
  operatingHours?: Record<string, string> | null;
  hourlyRateCents?: number | null;
  phone?: string | null;
  whatsapp?: string | null;
  sports: VenueSportEntryInput[];
  publishAnnouncementPost?: boolean;
}) {
  const uniqueSportIds = Array.from(
    new Set(params.sports.map((s) => s.sportId))
  );

  const validSports = await prisma.sport.findMany({
    where: {
      id: { in: uniqueSportIds },
      isActive: true,
    },
    select: { id: true, name: true },
  });

  if (validSports.length !== uniqueSportIds.length) {
    throw new Error(
      "Uma ou mais modalidades selecionadas são inválidas ou estão inativas."
    );
  }

  return prisma.$transaction(async (tx) => {
    const slug = await generateUniqueVenueSlug(params.name, tx);

    const venue = await tx.venue.create({
      data: {
        ownerId: params.ownerId,
        name: params.name.trim(),
        slug,
        description: params.description ?? null,
        address: params.address.trim(),
        neighborhood: params.neighborhood ?? null,
        city: params.city.trim(),
        state: params.state.trim().toUpperCase(),
        zipCode: params.zipCode ?? null,
        latitude: params.latitude ?? null,
        longitude: params.longitude ?? null,
        coverImageUrl: params.coverImageUrl ?? null,
        galleryUrls: params.galleryUrls ?? [],
        amenities: (params.amenities as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        operatingHours:
          (params.operatingHours as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        hourlyRateCents: params.hourlyRateCents ?? null,
        phone: params.phone ?? null,
        whatsapp: params.whatsapp ?? null,
      },
    });

    await tx.venueSport.createMany({
      data: params.sports.map((s) => ({
        venueId: venue.id,
        sportId: s.sportId,
        courtCount: s.courtCount,
        surfaceType: s.surfaceType ?? null,
      })),
    });

    if (params.publishAnnouncementPost) {
      const sportNames = validSports.map((s) => s.name).join(", ");
      await tx.feedPost.create({
        data: {
          authorId: params.ownerId,
          type: FeedPostType.VENUE_NEWS,
          title: `Novo espaço esportivo cadastrado: ${venue.name}`,
          content:
            params.description?.trim() ||
            `Estrutura disponível em ${venue.city}/${venue.state} (${venue.address}) para ${sportNames}.`,
          imageUrl: venue.coverImageUrl,
          city: venue.city,
          state: venue.state,
          sportId: validSports[0]?.id ?? null,
          venueId: venue.id,
        },
      });
    }

    return venue;
  });
}

/**
 * Busca arenas e quadras na cidade/estado, priorizando locais com Boost ativo
 * no topo dos resultados de busca.
 */
export async function searchLocalVenues(params: {
  city?: string;
  state?: string;
  q?: string;
  sportId?: string;
  onlyVerified?: boolean;
  limit?: number;
}) {
  const now = new Date();
  const normalizedCity = params.city?.trim() ?? "";
  const normalizedState = params.state?.trim().toUpperCase() ?? "";
  const queryText = params.q?.trim() ?? "";

  const venues = await prisma.venue.findMany({
    where: {
      ...(normalizedCity
        ? { city: { equals: normalizedCity, mode: "insensitive" } }
        : {}),
      ...(normalizedState ? { state: normalizedState } : {}),
      ...(params.onlyVerified ? { isVerified: true } : {}),
      ...(params.sportId
        ? {
            sports: {
              some: { sportId: params.sportId },
            },
          }
        : {}),
      ...(queryText
        ? {
            OR: [
              { name: { contains: queryText, mode: "insensitive" } },
              { neighborhood: { contains: queryText, mode: "insensitive" } },
              { address: { contains: queryText, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      sports: {
        include: {
          sport: true,
        },
      },
      owner: {
        select: {
          id: true,
          fullName: true,
          username: true,
        },
      },
      _count: {
        select: {
          matches: true,
          championships: true,
        },
      },
    },
    orderBy: [
      { isBoosted: "desc" },
      { isVerified: "desc" },
      { createdAt: "desc" },
    ],
    take: params.limit ?? 24,
  });

  // Garante em memória que boosts expirados não sejam exibidos como patrocinados
  // mesmo antes da execução do próximo ciclo de cron
  const normalizedVenues = venues.map((venue) => {
    const hasActiveBoost = Boolean(
      venue.isBoosted && venue.boostedUntil && venue.boostedUntil > now
    );
    return {
      ...venue,
      isBoosted: hasActiveBoost,
    };
  });

  normalizedVenues.sort((a, b) => {
    if (a.isBoosted !== b.isBoosted) {
      return a.isBoosted ? -1 : 1;
    }
    if (a.isVerified !== b.isVerified) {
      return a.isVerified ? -1 : 1;
    }
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  return normalizedVenues;
}

/**
 * Monta o feed social unificado da região combinando publicações patrocinadas
 * (Boost ativo fixado no topo) com o fluxo cronológico orgânico.
 */
export async function getUnifiedLocalFeed(params: {
  city: string;
  state: string;
  sportId?: string;
  type?: FeedPostType;
  cursor?: string;
  limit?: number;
  viewerUserId?: string;
}) {
  const now = new Date();
  const normalizedCity = params.city.trim();
  const normalizedState = params.state.trim().toUpperCase();
  const limit = params.limit ?? 20;

  const resolvedLocation = await resolveOfficialCityName(
    normalizedCity,
    normalizedState
  );
  const cityStateCandidates = Array.from(
    new Set([
      formatCityState(normalizedCity, normalizedState),
      formatCityState(resolvedLocation.city, normalizedState),
    ])
  );
  const viewerRegion = getRegionByState(normalizedState);

  const localMatchWhere: Prisma.FeedPostWhereInput = {
    city: { equals: normalizedCity, mode: "insensitive" },
    state: normalizedState,
  };

  // Exibe no feed da cidade os campeonatos cuja abrangência geográfica contempla
  // o município (intermunicipal), o estado (estadual), a macrorregião (regional) ou todo o país (nacional).
  const expandedChampionshipScopeWhere: Prisma.FeedPostWhereInput = {
    type: {
      in: [FeedPostType.CHAMPIONSHIP_OPEN, FeedPostType.MATCH_RESULT],
    },
    championship: {
      is: {
        OR: [
          {
            scope: ChampionshipScope.INTERMUNICIPAL,
            targetCities: { hasSome: cityStateCandidates },
          },
          {
            scope: ChampionshipScope.STATE,
            OR: [
              { targetStates: { has: normalizedState } },
              {
                AND: [
                  { targetStates: { isEmpty: true } },
                  { state: normalizedState },
                ],
              },
            ],
          },
          {
            scope: ChampionshipScope.REGIONAL,
            OR: [
              { targetStates: { has: normalizedState } },
              ...(viewerRegion
                ? [{ targetRegions: { has: viewerRegion } }]
                : []),
            ],
          },
          {
            scope: ChampionshipScope.NATIONAL,
          },
        ],
      },
    },
  };

  const baseWhere: Prisma.FeedPostWhereInput = {
    OR: [localMatchWhere, expandedChampionshipScopeWhere],
    ...(params.sportId ? { sportId: params.sportId } : {}),
    ...(params.type ? { type: params.type } : {}),
  };

  const postInclude = {
    author: {
      select: {
        id: true,
        fullName: true,
        username: true,
        avatarUrl: true,
        role: true,
      },
    },
    sport: true,
    championship: {
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        startDate: true,
        registrationFeeCents: true,
        scope: true,
        city: true,
        state: true,
        targetCities: true,
        targetStates: true,
        targetRegions: true,
      },
    },
    match: {
      select: {
        id: true,
        type: true,
        homeScore: true,
        awayScore: true,
        status: true,
        homeTeam: { select: { id: true, name: true, logoUrl: true } },
        awayTeam: { select: { id: true, name: true, logoUrl: true } },
      },
    },
    venue: {
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        neighborhood: true,
        isVerified: true,
      },
    },
    badge: {
      select: {
        id: true,
        name: true,
        iconUrl: true,
        category: true,
      },
    },
    ...(params.viewerUserId
      ? {
          likes: {
            where: { userId: params.viewerUserId },
            select: { id: true },
          },
        }
      : {}),
  } satisfies Prisma.FeedPostInclude;

  // Carrega até 3 destaques patrocinados ativos na primeira página do feed
  const boostedPosts = !params.cursor
    ? await prisma.feedPost.findMany({
        where: {
          ...baseWhere,
          isPinnedBoost: true,
          boostedUntil: { gt: now },
        },
        include: postInclude,
        orderBy: [{ boostedUntil: "desc" }, { createdAt: "desc" }],
        take: 3,
      })
    : [];

  const boostedIds = boostedPosts.map((p) => p.id);

  const organicPosts = await prisma.feedPost.findMany({
    where: {
      ...baseWhere,
      ...(boostedIds.length > 0 ? { id: { notIn: boostedIds } } : {}),
    },
    include: postInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(params.cursor
      ? {
          cursor: { id: params.cursor },
          skip: 1,
        }
      : {}),
    take: limit,
  });

  const combined = [...boostedPosts, ...organicPosts].map((post) => {
    const likesArray =
      "likes" in post && Array.isArray(post.likes) ? post.likes : [];
    const activeBoost = Boolean(
      post.isPinnedBoost && post.boostedUntil && post.boostedUntil > now
    );

    return {
      ...post,
      isPinnedBoost: activeBoost,
      viewerHasLiked: likesArray.length > 0,
    };
  });

  const nextCursor =
    organicPosts.length === limit
      ? organicPosts[organicPosts.length - 1]?.id ?? null
      : null;

  return {
    items: combined,
    nextCursor,
  };
}

/**
 * Alterna curtida (Like/Unlike) de forma atômica na publicação do feed.
 */
export async function toggleFeedPostLike(postId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const post = await tx.feedPost.findUnique({
      where: { id: postId },
      select: { id: true, likesCount: true },
    });

    if (!post) {
      throw new Error("Publicação não encontrada.");
    }

    const existingLike = await tx.feedLike.findUnique({
      where: {
        postId_userId: {
          postId,
          userId,
        },
      },
    });

    if (existingLike) {
      await tx.feedLike.delete({
        where: { id: existingLike.id },
      });

      const updated = await tx.feedPost.update({
        where: { id: postId },
        data: {
          likesCount: Math.max(0, post.likesCount - 1),
        },
        select: { likesCount: true },
      });

      return {
        liked: false,
        likesCount: updated.likesCount,
      };
    }

    await tx.feedLike.create({
      data: {
        postId,
        userId,
      },
    });

    const updated = await tx.feedPost.update({
      where: { id: postId },
      data: {
        likesCount: { increment: 1 },
      },
      select: { likesCount: true },
    });

    return {
      liked: true,
      likesCount: updated.likesCount,
    };
  });
}

/**
 * Inicia o checkout de uma campanha de Boost (impulsionamento local)
 * para um Campeonato ou Local de Jogos pertencente ao usuário.
 */
export async function initiateBoostCheckout(params: {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
    roles: UserRole[];
  };
  targetType: BoostTargetType;
  championshipId?: string | null;
  venueId?: string | null;
  durationDays: number;
  paymentMethod?: PaymentMethod;
}) {
  const {
    user,
    targetType,
    championshipId,
    venueId,
    durationDays,
    paymentMethod = "PIX",
  } = params;

  const isAdmin = hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });

  let targetCity = "";
  let targetState = "";
  let targetTitle = "";

  if (targetType === BoostTargetType.CHAMPIONSHIP) {
    if (!championshipId) {
      throw new Error("Informe o campeonato a ser impulsionado.");
    }

    const championship = await prisma.championship.findUnique({
      where: { id: championshipId },
      select: {
        id: true,
        organizerId: true,
        name: true,
        city: true,
        state: true,
        status: true,
      },
    });

    if (!championship) {
      throw new Error("Campeonato não encontrado.");
    }

    if (championship.organizerId !== user.id && !isAdmin) {
      throw new AuthError(
        "FORBIDDEN",
        "Você só pode impulsionar campeonatos criados por você."
      );
    }

    if (
      championship.status === ChampionshipStatus.FINISHED ||
      championship.status === ChampionshipStatus.CANCELLED
    ) {
      throw new Error(
        "Não é possível impulsionar um campeonato encerrado ou cancelado."
      );
    }

    targetCity = championship.city;
    targetState = championship.state;
    targetTitle = `Boost Campeonato: ${championship.name} (${durationDays}d)`;
  } else {
    if (!venueId) {
      throw new Error("Informe a arena/quadra a ser impulsionada.");
    }

    const venue = await prisma.venue.findUnique({
      where: { id: venueId },
      select: {
        id: true,
        ownerId: true,
        name: true,
        city: true,
        state: true,
      },
    });

    if (!venue) {
      throw new Error("Arena/local de jogos não encontrado.");
    }

    if (venue.ownerId !== user.id && !isAdmin) {
      throw new AuthError(
        "FORBIDDEN",
        "Você só pode impulsionar arenas cadastradas por você."
      );
    }

    targetCity = venue.city;
    targetState = venue.state;
    targetTitle = `Boost Arena: ${venue.name} (${durationDays}d)`;
  }

  const config = await prisma.platformConfig.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      registrationFeePercent: 8.0,
      minRegistrationFeeCents: 200,
      boostDailyPriceCents: 1990,
    },
  });

  const grossAmountCents = config.boostDailyPriceCents * durationDays;

  const { transaction, campaign } = await prisma.$transaction(async (tx) => {
    const createdTx = await tx.paymentTransaction.create({
      data: {
        payerId: user.id,
        recipientUserId: null, // Receita direta da plataforma
        type: TransactionType.BOOST_CAMPAIGN,
        status: TransactionStatus.PENDING,
        provider: process.env.PAYMENT_PROVIDER ?? "mock",
        grossAmountCents,
        platformFeeCents: grossAmountCents,
        netAmountCents: 0,
        metadata: {
          targetType,
          championshipId: championshipId ?? null,
          venueId: venueId ?? null,
          durationDays,
          city: targetCity,
          state: targetState,
        },
      },
    });

    const createdCampaign = await tx.boostCampaign.create({
      data: {
        userId: user.id,
        targetType,
        championshipId:
          targetType === BoostTargetType.CHAMPIONSHIP ? championshipId : null,
        venueId: targetType === BoostTargetType.VENUE ? venueId : null,
        city: targetCity,
        state: targetState,
        durationDays,
        amountCents: grossAmountCents,
        status: BoostStatus.PENDING_PAYMENT,
        paymentTransactionId: createdTx.id,
      },
    });

    return {
      transaction: createdTx,
      campaign: createdCampaign,
    };
  });

  const provider = getPaymentProvider();
  const checkout = await provider.createCheckout({
    internalTransactionId: transaction.id,
    category: "BOOST_CAMPAIGN",
    description: targetTitle,
    grossAmountCents,
    platformFeeCents: grossAmountCents,
    netAmountCents: 0,
    paymentMethod,
    payer: {
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
    },
    metadata: {
      boostCampaignId: campaign.id,
      targetType,
    },
  });

  const updatedTransaction = await prisma.paymentTransaction.update({
    where: { id: transaction.id },
    data: {
      provider: checkout.provider,
      providerTxId: checkout.providerTxId,
      checkoutUrl: checkout.checkoutUrl,
      pixCopyPaste: checkout.pixCopyPaste,
    },
  });

  return {
    campaign,
    transaction: updatedTransaction,
    checkout,
  };
}

/**
 * Ativa efetivamente uma campanha de Boost após confirmação de pagamento,
 * fixando o campeonato ou arena no topo das buscas e do feed da cidade.
 */
export async function activateBoostCampaign(
  boostCampaignId: string,
  db: DbClient = prisma
) {
  const campaign = await db.boostCampaign.findUnique({
    where: { id: boostCampaignId },
    include: {
      championship: true,
      venue: true,
    },
  });

  if (!campaign) {
    throw new Error("Campanha de Boost não encontrada.");
  }

  if (campaign.status === BoostStatus.ACTIVE) {
    return campaign;
  }

  const startsAt = new Date();
  const endsAt = new Date(
    startsAt.getTime() + campaign.durationDays * 24 * 60 * 60 * 1000
  );

  const activated = await db.boostCampaign.update({
    where: { id: campaign.id },
    data: {
      status: BoostStatus.ACTIVE,
      startsAt,
      endsAt,
    },
  });

  if (
    campaign.targetType === BoostTargetType.CHAMPIONSHIP &&
    campaign.championship
  ) {
    const effectiveUntil =
      campaign.championship.boostedUntil &&
      campaign.championship.boostedUntil > endsAt
        ? campaign.championship.boostedUntil
        : endsAt;

    await db.championship.update({
      where: { id: campaign.championship.id },
      data: {
        isBoosted: true,
        boostedUntil: effectiveUntil,
      },
    });

    const existingPost = await db.feedPost.findFirst({
      where: { championshipId: campaign.championship.id },
      orderBy: { createdAt: "desc" },
    });

    if (existingPost) {
      await db.feedPost.update({
        where: { id: existingPost.id },
        data: {
          isPinnedBoost: true,
          boostedUntil: effectiveUntil,
        },
      });
    } else {
      await db.feedPost.create({
        data: {
          authorId: campaign.userId,
          type: FeedPostType.CHAMPIONSHIP_OPEN,
          title: `Destaque Local: ${campaign.championship.name}`,
          content:
            campaign.championship.description?.trim() ||
            `Campeonato em destaque em ${campaign.city}/${campaign.state}. Inscreva sua equipe agora!`,
          imageUrl: campaign.championship.bannerUrl,
          city: campaign.city,
          state: campaign.state,
          sportId: campaign.championship.sportId,
          championshipId: campaign.championship.id,
          venueId: campaign.championship.venueId,
          isPinnedBoost: true,
          boostedUntil: effectiveUntil,
        },
      });
    }
  } else if (campaign.targetType === BoostTargetType.VENUE && campaign.venue) {
    const effectiveUntil =
      campaign.venue.boostedUntil && campaign.venue.boostedUntil > endsAt
        ? campaign.venue.boostedUntil
        : endsAt;

    await db.venue.update({
      where: { id: campaign.venue.id },
      data: {
        isBoosted: true,
        boostedUntil: effectiveUntil,
      },
    });

    const existingVenuePost = await db.feedPost.findFirst({
      where: { venueId: campaign.venue.id },
      orderBy: { createdAt: "desc" },
    });

    if (existingVenuePost) {
      await db.feedPost.update({
        where: { id: existingVenuePost.id },
        data: {
          isPinnedBoost: true,
          boostedUntil: effectiveUntil,
        },
      });
    } else {
      await db.feedPost.create({
        data: {
          authorId: campaign.userId,
          type: FeedPostType.VENUE_NEWS,
          title: `Arena em Destaque: ${campaign.venue.name}`,
          content:
            campaign.venue.description?.trim() ||
            `Agende seu amistoso ou campeonato em ${campaign.venue.name} (${campaign.venue.address}).`,
          imageUrl: campaign.venue.coverImageUrl,
          city: campaign.city,
          state: campaign.state,
          venueId: campaign.venue.id,
          isPinnedBoost: true,
          boostedUntil: effectiveUntil,
        },
      });
    }
  }

  return activated;
}

/**
 * Rotina de manutenção que expira campanhas de Boost vencidas e remove
 * a fixação no topo das buscas e do feed local.
 */
export async function expireOutdatedBoosts() {
  const now = new Date();

  const [expiredCampaigns, unpinnedChamps, unpinnedVenues, unpinnedPosts] =
    await prisma.$transaction([
      prisma.boostCampaign.updateMany({
        where: {
          status: BoostStatus.ACTIVE,
          endsAt: { lte: now },
        },
        data: {
          status: BoostStatus.EXPIRED,
        },
      }),
      prisma.championship.updateMany({
        where: {
          isBoosted: true,
          boostedUntil: { lte: now },
        },
        data: {
          isBoosted: false,
          boostedUntil: null,
        },
      }),
      prisma.venue.updateMany({
        where: {
          isBoosted: true,
          boostedUntil: { lte: now },
        },
        data: {
          isBoosted: false,
          boostedUntil: null,
        },
      }),
      prisma.feedPost.updateMany({
        where: {
          isPinnedBoost: true,
          boostedUntil: { lte: now },
        },
        data: {
          isPinnedBoost: false,
          boostedUntil: null,
        },
      }),
    ]);

  return {
    expiredCampaignsCount: expiredCampaigns.count,
    unpinnedChampsCount: unpinnedChamps.count,
    unpinnedVenuesCount: unpinnedVenues.count,
    unpinnedPostsCount: unpinnedPosts.count,
    processedAt: now.toISOString(),
  };
}