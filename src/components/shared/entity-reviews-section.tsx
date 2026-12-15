"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Star,
} from "lucide-react";
import { submitEntityReviewAction } from "@/actions/review.actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ReviewTargetType } from "@/generated/prisma/client";

export interface EntityReviewItem {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  reviewer: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
  };
}

interface EntityReviewsSectionProps {
  title: string;
  targetType: "ORGANIZER" | "VENUE";
  targetUserId?: string;
  targetVenueId?: string;
  championshipId?: string;
  ratingAvg: number;
  ratingCount: number;
  reviews: EntityReviewItem[];
  canReview: boolean;
  initialMyRating?: number;
  initialMyComment?: string;
}

export function EntityReviewsSection({
  title,
  targetType,
  targetUserId,
  targetVenueId,
  championshipId,
  ratingAvg,
  ratingCount,
  reviews,
  canReview,
  initialMyRating = 5,
  initialMyComment = "",
}: EntityReviewsSectionProps) {
  const router = useRouter();
  const [rating, setRating] = useState(initialMyRating);
  const [comment, setComment] = useState(initialMyComment);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const res = await submitEntityReviewAction({
        targetType:
          targetType === "ORGANIZER"
            ? ReviewTargetType.ORGANIZER
            : ReviewTargetType.VENUE,
        targetUserId,
        targetVenueId,
        championshipId,
        rating,
        comment: comment.trim() || null,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }

      setSuccessMessage("Avaliação registrada com sucesso!");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            {title}
          </CardTitle>
          <CardDescription>
            Nota calculada com base nas avaliações verificadas da comunidade.
          </CardDescription>
        </div>

        <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-xs">
          <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
          <span className="font-bold">
            {ratingCount > 0 ? ratingAvg.toFixed(1) : "Sem nota"}
          </span>
          <span className="text-muted-foreground">
            ({ratingCount} {ratingCount === 1 ? "avaliação" : "avaliações"})
          </span>
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {canReview && (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-lg border bg-muted/20 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs font-semibold">
                Deixe sua avaliação (1 a 5 estrelas)
              </Label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    disabled={isSubmitting}
                    className="rounded p-1 hover:bg-accent"
                    title={`${star} ${star === 1 ? "estrela" : "estrelas"}`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating
                          ? "fill-amber-500 text-amber-500"
                          : "text-muted-foreground/40"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              placeholder="Conte como foi a organização, estrutura, pontualidade..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              disabled={isSubmitting}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
            />

            {errorMessage && (
              <div className="flex items-center gap-1.5 text-xs text-destructive">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{successMessage}</span>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting}
                className="gap-1.5 text-xs"
              >
                {isSubmitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                )}
                Publicar Avaliação
              </Button>
            </div>
          </form>
        )}

        {reviews.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Ainda não há avaliações registradas para este perfil.
          </p>
        ) : (
          <div className="space-y-2.5">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="space-y-1.5 rounded-lg border p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/profile/${rev.reviewer.id}`}
                    className="font-bold hover:underline"
                  >
                    {rev.reviewer.fullName}{" "}
                    <span className="font-normal text-muted-foreground">
                      @{rev.reviewer.username}
                    </span>
                  </Link>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3.5 w-3.5 ${
                          s <= rev.rating
                            ? "fill-amber-500 text-amber-500"
                            : "text-muted-foreground/30"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {rev.comment && (
                  <p className="text-muted-foreground">{rev.comment}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
