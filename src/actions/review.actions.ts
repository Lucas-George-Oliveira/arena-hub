"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { ReviewTargetType, UserRole } from "@/generated/prisma/client";
import { AuthError, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import {
  submitEntityReviewSchema,
  type SubmitEntityReviewInput,
} from "@/validations/verification-review.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    return {
      success: false,
      error: error.issues[0]?.message ?? "Avaliação inválida.",
    };
  }
  if (error instanceof AuthError) {
    return { success: false, error: error.message };
  }
  if (error instanceof Error) {
    return { success: false, error: error.message };
  }
  return { success: false, error: "Erro inesperado ao salvar avaliação." };
}

export async function submitEntityReviewAction(
  rawInput: SubmitEntityReviewInput
): Promise<ActionResult<{ ratingAvg: number; ratingCount: number }>> {
  try {
    const reviewer = await requireUser({ mode: "throw" });
    const input = submitEntityReviewSchema.parse(rawInput);

    if (input.targetType === ReviewTargetType.ORGANIZER) {
      const targetUserId = input.targetUserId;
      if (!targetUserId) {
        return { success: false, error: "Organizador não informado." };
      }
      if (targetUserId === reviewer.id) {
        return {
          success: false,
          error: "Você não pode avaliar a si mesmo como organizador.",
        };
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, roles: true, role: true },
      });

      if (
        !targetUser ||
        (!targetUser.roles.includes(UserRole.ORGANIZER) &&
          targetUser.role !== UserRole.ORGANIZER)
      ) {
        return {
          success: false,
          error: "Usuário informado não atua como organizador.",
        };
      }

      const summary = await prisma.$transaction(async (tx) => {
        const existing = await tx.entityReview.findFirst({
          where: {
            reviewerId: reviewer.id,
            targetType: ReviewTargetType.ORGANIZER,
            targetUserId,
          },
          select: { id: true },
        });

        if (existing) {
          await tx.entityReview.update({
            where: { id: existing.id },
            data: {
              rating: input.rating,
              comment: input.comment?.trim() || null,
              championshipId: input.championshipId || null,
            },
          });
        } else {
          await tx.entityReview.create({
            data: {
              reviewerId: reviewer.id,
              targetType: ReviewTargetType.ORGANIZER,
              targetUserId,
              championshipId: input.championshipId || null,
              rating: input.rating,
              comment: input.comment?.trim() || null,
            },
          });
        }

        const agg = await tx.entityReview.aggregate({
          where: {
            targetType: ReviewTargetType.ORGANIZER,
            targetUserId,
          },
          _avg: { rating: true },
          _count: { id: true },
        });

        const avg = Number((agg._avg.rating ?? 0).toFixed(2));
        const count = agg._count.id;

        await tx.user.update({
          where: { id: targetUserId },
          data: {
            organizerRatingAvg: avg,
            organizerRatingCount: count,
          },
        });

        return { ratingAvg: avg, ratingCount: count };
      });

      revalidatePath(`/profile/${targetUserId}`);
      revalidatePath("/rankings");
      revalidatePath("/championships");
      if (input.championshipId) {
        revalidatePath(`/championships/${input.championshipId}`);
      }

      return { success: true, data: summary };
    }

    // ReviewTargetType.VENUE
    const targetVenueId = input.targetVenueId;
    if (!targetVenueId) {
      return { success: false, error: "Arena não informada." };
    }

    const targetVenue = await prisma.venue.findUnique({
      where: { id: targetVenueId },
      select: { id: true, ownerId: true },
    });

    if (!targetVenue) {
      return { success: false, error: "Arena não encontrada." };
    }

    if (targetVenue.ownerId === reviewer.id) {
      return {
        success: false,
        error: "O proprietário não pode avaliar a própria arena.",
      };
    }

    const summary = await prisma.$transaction(async (tx) => {
      const existing = await tx.entityReview.findFirst({
        where: {
          reviewerId: reviewer.id,
          targetType: ReviewTargetType.VENUE,
          targetVenueId,
        },
        select: { id: true },
      });

      if (existing) {
        await tx.entityReview.update({
          where: { id: existing.id },
          data: {
            rating: input.rating,
            comment: input.comment?.trim() || null,
          },
        });
      } else {
        await tx.entityReview.create({
          data: {
            reviewerId: reviewer.id,
            targetType: ReviewTargetType.VENUE,
            targetVenueId,
            rating: input.rating,
            comment: input.comment?.trim() || null,
          },
        });
      }

      const agg = await tx.entityReview.aggregate({
        where: {
          targetType: ReviewTargetType.VENUE,
          targetVenueId,
        },
        _avg: { rating: true },
        _count: { id: true },
      });

      const avg = Number((agg._avg.rating ?? 0).toFixed(2));
      const count = agg._count.id;

      await tx.venue.update({
        where: { id: targetVenueId },
        data: {
          ratingAvg: avg,
          ratingCount: count,
        },
      });

      return { ratingAvg: avg, ratingCount: count };
    });

    revalidatePath(`/venues/${targetVenueId}`);
    revalidatePath("/venues");
    revalidatePath("/explore");

    return { success: true, data: summary };
  } catch (error) {
    return handleActionError(error);
  }
}
