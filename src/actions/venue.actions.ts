"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  FeedPostType,
  Prisma,
  UserRole,
  type FeedComment,
  type FeedPost,
  type Venue,
} from "@/generated/prisma/client";
import {
  AuthError,
  hasRole,
  requireRole,
  requireUser,
} from "@/lib/auth/rbac";
import { resolveOfficialCityName } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import {
  assertVenueOwner,
  createVenue,
  getUnifiedLocalFeed,
  searchLocalVenues,
  toggleFeedPostLike,
} from "@/services/feed-boost.service";
import {
  createFeedCommentSchema,
  createFeedPostSchema,
  createVenueSchema,
  deleteFeedCommentSchema,
  deleteFeedPostSchema,
  listFeedPostsSchema,
  searchVenuesSchema,
  toggleFeedLikeSchema,
  updateVenueSchema,
  type CreateFeedCommentInput,
  type CreateFeedPostInput,
  type CreateVenueInput,
  type DeleteFeedCommentInput,
  type DeleteFeedPostInput,
  type ListFeedPostsInput,
  type SearchVenuesInput,
  type ToggleFeedLikeInput,
  type UpdateVenueInput,
} from "@/validations/venue-boost.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const path = issue.path.join(".") || "form";
      if (!fieldErrors[path]) {
        fieldErrors[path] = [];
      }
      fieldErrors[path].push(issue.message);
    }
    return {
      success: false,
      error: "Verifique os campos destacados e tente novamente.",
      fieldErrors,
    };
  }

  if (error instanceof AuthError) {
    return {
      success: false,
      error: error.message,
    };
  }

  if (error instanceof Error) {
    return {
      success: false,
      error: error.message,
    };
  }

  return {
    success: false,
    error: "Erro inesperado ao processar operação da arena ou feed.",
  };
}

/**
 * Cadastra uma nova arena/quadra com suas modalidades e estrutura.
 */
export async function createVenueAction(
  rawInput: CreateVenueInput
): Promise<ActionResult<Venue>> {
  try {
    const currentUser = await requireRole(UserRole.VENUE_OWNER, {
      mode: "throw",
    });
    const input = createVenueSchema.parse(rawInput);

    const resolvedLocation = await resolveOfficialCityName(
      input.city,
      input.state
    );

    const venue = await createVenue({
      ownerId: currentUser.id,
      name: input.name,
      description: input.description ?? null,
      address: input.address,
      neighborhood: input.neighborhood ?? null,
      city: resolvedLocation.city,
      state: resolvedLocation.state,
      zipCode: input.zipCode ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      coverImageUrl: input.coverImageUrl ?? null,
      galleryUrls: input.galleryUrls,
      amenities: input.amenities ?? null,
      operatingHours: input.operatingHours ?? null,
      hourlyRateCents: input.hourlyRateCents ?? null,
      phone: input.phone ?? null,
      whatsapp: input.whatsapp ?? null,
      sports: input.sports,
      publishAnnouncementPost: input.publishAnnouncementPost,
    });

    revalidatePath("/venues");
    revalidatePath("/explore");
    revalidatePath("/feed");

    return {
      success: true,
      data: venue,
    };
  } catch (error) {
    return handleActionError<Venue>(error);
  }
}

/**
 * Atualiza dados cadastrais, horários, valores e modalidades atendidas por uma arena.
 */
export async function updateVenueAction(
  rawInput: UpdateVenueInput
): Promise<ActionResult<Venue>> {
  try {
    const currentUser = await requireRole(UserRole.VENUE_OWNER, {
      mode: "throw",
    });
    const input = updateVenueSchema.parse(rawInput);

    const existingVenue = await assertVenueOwner(input.venueId, currentUser);

    if (input.sports) {
      const uniqueSportIds = Array.from(
        new Set(input.sports.map((s) => s.sportId))
      );

      const validSports = await prisma.sport.findMany({
        where: {
          id: { in: uniqueSportIds },
          isActive: true,
        },
        select: { id: true },
      });

      if (validSports.length !== uniqueSportIds.length) {
        return {
          success: false,
          error:
            "Uma ou mais modalidades selecionadas são inválidas ou estão inativas.",
        };
      }
    }

    const resolvedCityInput = input.city ?? existingVenue.city;
    const resolvedStateInput = input.state ?? existingVenue.state;
    const resolvedLocation =
      input.city !== undefined || input.state !== undefined
        ? await resolveOfficialCityName(resolvedCityInput, resolvedStateInput)
        : { city: existingVenue.city, state: existingVenue.state };

    const updatedVenue = await prisma.$transaction(async (tx) => {
      const venue = await tx.venue.update({
        where: { id: existingVenue.id },
        data: {
          name: input.name ?? existingVenue.name,
          description:
            input.description !== undefined
              ? input.description
              : existingVenue.description,
          address: input.address ?? existingVenue.address,
          neighborhood:
            input.neighborhood !== undefined
              ? input.neighborhood
              : existingVenue.neighborhood,
          city: resolvedLocation.city,
          state: resolvedLocation.state,
          zipCode:
            input.zipCode !== undefined ? input.zipCode : existingVenue.zipCode,
          latitude:
            input.latitude !== undefined
              ? input.latitude
              : existingVenue.latitude,
          longitude:
            input.longitude !== undefined
              ? input.longitude
              : existingVenue.longitude,
          coverImageUrl:
            input.coverImageUrl !== undefined
              ? input.coverImageUrl
              : existingVenue.coverImageUrl,
          galleryUrls:
            input.galleryUrls !== undefined
              ? input.galleryUrls
              : existingVenue.galleryUrls,
          amenities:
            input.amenities !== undefined
              ? ((input.amenities as Prisma.InputJsonValue) ?? Prisma.JsonNull)
              : (existingVenue.amenities ?? Prisma.JsonNull),
          operatingHours:
            input.operatingHours !== undefined
              ? ((input.operatingHours as Prisma.InputJsonValue) ??
                Prisma.JsonNull)
              : (existingVenue.operatingHours ?? Prisma.JsonNull),
          hourlyRateCents:
            input.hourlyRateCents !== undefined
              ? input.hourlyRateCents
              : existingVenue.hourlyRateCents,
          phone:
            input.phone !== undefined ? input.phone : existingVenue.phone,
          whatsapp:
            input.whatsapp !== undefined
              ? input.whatsapp
              : existingVenue.whatsapp,
        },
      });

      if (input.sports) {
        await tx.venueSport.deleteMany({
          where: { venueId: existingVenue.id },
        });

        await tx.venueSport.createMany({
          data: input.sports.map((s) => ({
            venueId: existingVenue.id,
            sportId: s.sportId,
            courtCount: s.courtCount,
            surfaceType: s.surfaceType ?? null,
          })),
        });
      }

      return venue;
    });

    revalidatePath("/venues");
    revalidatePath(`/venues/${updatedVenue.id}`);
    revalidatePath("/explore");

    return {
      success: true,
      data: updatedVenue,
    };
  } catch (error) {
    return handleActionError<Venue>(error);
  }
}

/**
 * Busca locais de jogos/arenas na região com priorização automática de destaques (Boosts).
 */
export async function searchLocalVenuesAction(rawQuery: SearchVenuesInput) {
  try {
    await requireUser({ mode: "throw" });
    const query = searchVenuesSchema.parse(rawQuery);
    const venues = await searchLocalVenues(query);

    return {
      success: true as const,
      data: venues,
    };
  } catch (error) {
    return handleActionError<Awaited<ReturnType<typeof searchLocalVenues>>>(
      error
    );
  }
}

/**
 * Carrega o feed social unificado da cidade/UF do usuário ou região selecionada.
 */
export async function getUnifiedFeedAction(rawQuery: ListFeedPostsInput) {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const query = listFeedPostsSchema.parse(rawQuery);

    const feed = await getUnifiedLocalFeed({
      city: query.city,
      state: query.state,
      sportId: query.sportId,
      type: query.type as FeedPostType | undefined,
      cursor: query.cursor,
      limit: query.limit,
      viewerUserId: currentUser.id,
    });

    return {
      success: true as const,
      data: feed,
    };
  } catch (error) {
    return handleActionError<Awaited<ReturnType<typeof getUnifiedLocalFeed>>>(
      error
    );
  }
}

/**
 * Cria uma publicação no feed social local (novidade de arena, recrutamento ou geral).
 */
export async function createFeedPostAction(
  rawInput: CreateFeedPostInput
): Promise<ActionResult<FeedPost>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = createFeedPostSchema.parse(rawInput);

    let targetCity = input.city ?? currentUser.city;
    let targetState = input.state ?? currentUser.state;

    if (input.venueId) {
      const venue = await prisma.venue.findUnique({
        where: { id: input.venueId },
        select: { id: true, ownerId: true, city: true, state: true },
      });

      if (!venue) {
        return {
          success: false,
          error: "Arena vinculada não encontrada.",
        };
      }

      if (input.type === "VENUE_NEWS") {
        const isAdmin = hasRole(currentUser, UserRole.ADMIN, {
          allowAdminOverride: false,
        });
        if (venue.ownerId !== currentUser.id && !isAdmin) {
          throw new AuthError(
            "FORBIDDEN",
            "Apenas o proprietário da arena pode publicar novidades oficiais dela."
          );
        }
      }

      targetCity = venue.city;
      targetState = venue.state;
    }

    if (input.sportId) {
      const sport = await prisma.sport.findFirst({
        where: { id: input.sportId, isActive: true },
        select: { id: true },
      });

      if (!sport) {
        return {
          success: false,
          error: "Modalidade esportiva inválida ou inativa.",
        };
      }
    }

    const post = await prisma.feedPost.create({
      data: {
        authorId: currentUser.id,
        type: input.type as FeedPostType,
        title: input.title,
        content: input.content,
        imageUrl: input.imageUrl ?? null,
        city: targetCity,
        state: targetState,
        sportId: input.sportId ?? null,
        venueId: input.venueId ?? null,
      },
    });

    revalidatePath("/feed");

    return {
      success: true,
      data: post,
    };
  } catch (error) {
    return handleActionError<FeedPost>(error);
  }
}

/**
 * Alterna curtida (like/unlike) em uma publicação do feed.
 */
export async function toggleFeedLikeAction(
  rawInput: ToggleFeedLikeInput
): Promise<ActionResult<{ liked: boolean; likesCount: number }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = toggleFeedLikeSchema.parse(rawInput);

    const result = await toggleFeedPostLike(input.postId, currentUser.id);
    revalidatePath("/feed");

    return {
      success: true,
      data: result,
    };
  } catch (error) {
    return handleActionError<{ liked: boolean; likesCount: number }>(error);
  }
}

/**
 * Adiciona um comentário em uma publicação do feed social.
 */
export async function createFeedCommentAction(
  rawInput: CreateFeedCommentInput
): Promise<ActionResult<FeedComment>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = createFeedCommentSchema.parse(rawInput);

    const comment = await prisma.$transaction(async (tx) => {
      const post = await tx.feedPost.findUnique({
        where: { id: input.postId },
        select: { id: true },
      });

      if (!post) {
        throw new Error("Publicação não encontrada.");
      }

      const created = await tx.feedComment.create({
        data: {
          postId: input.postId,
          userId: currentUser.id,
          content: input.content,
        },
      });

      await tx.feedPost.update({
        where: { id: input.postId },
        data: {
          commentsCount: { increment: 1 },
        },
      });

      return created;
    });

    revalidatePath("/feed");

    return {
      success: true,
      data: comment,
    };
  } catch (error) {
    return handleActionError<FeedComment>(error);
  }
}

/**
 * Remove um comentário (permitido ao autor do comentário, autor do post ou administrador).
 */
export async function deleteFeedCommentAction(
  rawInput: DeleteFeedCommentInput
): Promise<ActionResult<{ commentId: string }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = deleteFeedCommentSchema.parse(rawInput);

    const comment = await prisma.feedComment.findUnique({
      where: { id: input.commentId },
      include: {
        post: {
          select: {
            id: true,
            authorId: true,
            commentsCount: true,
          },
        },
      },
    });

    if (!comment) {
      return {
        success: false,
        error: "Comentário não encontrado.",
      };
    }

    const isCommentAuthor = comment.userId === currentUser.id;
    const isPostAuthor = comment.post.authorId === currentUser.id;
    const isAdmin = hasRole(currentUser, UserRole.ADMIN, {
      allowAdminOverride: false,
    });

    if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
      throw new AuthError(
        "FORBIDDEN",
        "Você não tem permissão para excluir este comentário."
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.feedComment.delete({
        where: { id: comment.id },
      });

      await tx.feedPost.update({
        where: { id: comment.post.id },
        data: {
          commentsCount: Math.max(0, comment.post.commentsCount - 1),
        },
      });
    });

    revalidatePath("/feed");

    return {
      success: true,
      data: { commentId: comment.id },
    };
  } catch (error) {
    return handleActionError<{ commentId: string }>(error);
  }
}

/**
 * Exclui uma publicação do feed (permitido ao autor do post ou administrador).
 */
export async function deleteFeedPostAction(
  rawInput: DeleteFeedPostInput
): Promise<ActionResult<{ postId: string }>> {
  try {
    const currentUser = await requireUser({ mode: "throw" });
    const input = deleteFeedPostSchema.parse(rawInput);

    const post = await prisma.feedPost.findUnique({
      where: { id: input.postId },
      select: {
        id: true,
        authorId: true,
      },
    });

    if (!post) {
      return {
        success: false,
        error: "Publicação não encontrada.",
      };
    }

    const isAuthor = post.authorId === currentUser.id;
    const isAdmin = hasRole(currentUser, UserRole.ADMIN, {
      allowAdminOverride: false,
    });

    if (!isAuthor && !isAdmin) {
      throw new AuthError(
        "FORBIDDEN",
        "Você não tem permissão para excluir esta publicação."
      );
    }

    await prisma.feedPost.delete({
      where: { id: post.id },
    });

    revalidatePath("/feed");

    return {
      success: true,
      data: { postId: post.id },
    };
  } catch (error) {
    return handleActionError<{ postId: string }>(error);
  }
}