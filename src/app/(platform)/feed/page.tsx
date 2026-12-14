import { getUnifiedFeedAction } from "@/actions/venue.actions";
import {
  FeedTimeline,
  type FeedCommentItem,
  type FeedPostTypeValue,
  type FeedTimelinePost,
} from "@/components/shared/feed-timeline";
import { UserRole } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const user = await requireUser({ mode: "redirect" });

  const isAdmin =
    user.role === UserRole.ADMIN || user.roles.includes(UserRole.ADMIN);

  const [feedResponse, sports, ownedVenues] = await Promise.all([
    getUnifiedFeedAction({
      city: user.city,
      state: user.state as never,
      limit: 20,
    }),
    prisma.sport.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
      },
    }),
    prisma.venue.findMany({
      where: isAdmin ? {} : { ownerId: user.id },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
      },
      take: 50,
    }),
  ]);

  const feedItems = feedResponse.success ? feedResponse.data.items : [];
  const nextCursor = feedResponse.success ? feedResponse.data.nextCursor : null;

  const postIds = feedItems.map((item) => item.id);

  const rawComments =
    postIds.length > 0
      ? await prisma.feedComment.findMany({
          where: {
            postId: { in: postIds },
          },
          orderBy: { createdAt: "asc" },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                username: true,
                avatarUrl: true,
              },
            },
          },
        })
      : [];

  const commentsByPostId = new Map<string, FeedCommentItem[]>();
  for (const comment of rawComments) {
    const existing = commentsByPostId.get(comment.postId) ?? [];
    existing.push({
      id: comment.id,
      content: comment.content,
      createdAt: comment.createdAt.toISOString(),
      user: comment.user,
    });
    commentsByPostId.set(comment.postId, existing);
  }

  const initialPosts: FeedTimelinePost[] = feedItems.map((item) => ({
    id: item.id,
    type: item.type as FeedPostTypeValue,
    title: item.title,
    content: item.content,
    imageUrl: item.imageUrl,
    city: item.city,
    state: item.state,
    isPinnedBoost: item.isPinnedBoost,
    likesCount: item.likesCount,
    commentsCount: item.commentsCount,
    viewerHasLiked: item.viewerHasLiked,
    createdAt: new Date(item.createdAt).toISOString(),
    author: item.author,
    sport: item.sport
      ? {
          id: item.sport.id,
          name: item.sport.name,
        }
      : null,
    championship: item.championship
      ? {
          id: item.championship.id,
          name: item.championship.name,
          slug: item.championship.slug,
          status: item.championship.status,
          startDate: new Date(item.championship.startDate).toISOString(),
          registrationFeeCents: item.championship.registrationFeeCents,
        }
      : null,
    match: item.match
      ? {
          id: item.match.id,
          type: item.match.type,
          homeScore: item.match.homeScore,
          awayScore: item.match.awayScore,
          status: item.match.status,
          homeTeam: item.match.homeTeam,
          awayTeam: item.match.awayTeam,
        }
      : null,
    venue: item.venue,
    badge: item.badge,
    comments: commentsByPostId.get(item.id) ?? [],
  }));

  return (
    <FeedTimeline
      currentUser={{
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        city: user.city,
        state: user.state,
        role: user.role,
        roles: user.roles,
      }}
      initialPosts={initialPosts}
      initialNextCursor={nextCursor}
      sports={sports}
      ownedVenues={ownedVenues}
    />
  );
}