"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Flame,
  Globe2,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  createFeedCommentAction,
  createFeedPostAction,
  deleteFeedCommentAction,
  deleteFeedPostAction,
  getUnifiedFeedAction,
  toggleFeedLikeAction,
} from "@/actions/venue.actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BRAZIL_STATES,
  fetchCitiesByState,
} from "@/lib/geo/brazil-locations";
import { uploadPublicImage } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type {
  ALL_FEED_POST_TYPES,
  USER_FEED_POST_TYPES,
} from "@/validations/venue-boost.schema";

export const FEED_USER_ROLES = {
  PLAYER: "PLAYER",
  ORGANIZER: "ORGANIZER",
  VENUE_OWNER: "VENUE_OWNER",
  ADMIN: "ADMIN",
} as const;

export type FeedUserRole =
  (typeof FEED_USER_ROLES)[keyof typeof FEED_USER_ROLES];

export type FeedPostTypeValue = (typeof ALL_FEED_POST_TYPES)[number];
export type UserFeedPostTypeValue = (typeof USER_FEED_POST_TYPES)[number];

export interface FeedCommentItem {
  id: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
  };
}

export interface FeedTimelinePost {
  id: string;
  type: FeedPostTypeValue;
  title: string;
  content: string;
  imageUrl: string | null;
  city: string;
  state: string;
  isPinnedBoost: boolean;
  likesCount: number;
  commentsCount: number;
  viewerHasLiked: boolean;
  createdAt: string;
  author: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
    role: FeedUserRole;
  };
  sport: {
    id: string;
    name: string;
  } | null;
  championship: {
    id: string;
    name: string;
    slug: string;
    status: string;
    startDate: string;
    registrationFeeCents: number;
  } | null;
  match: {
    id: string;
    type: string;
    homeScore: number | null;
    awayScore: number | null;
    status: string;
    homeTeam: { id: string; name: string; logoUrl: string | null } | null;
    awayTeam: { id: string; name: string; logoUrl: string | null } | null;
  } | null;
  venue: {
    id: string;
    name: string;
    slug: string;
    address: string;
    neighborhood: string | null;
    isVerified: boolean;
  } | null;
  badge: {
    id: string;
    name: string;
    iconUrl: string | null;
    category: string;
  } | null;
  comments: FeedCommentItem[];
}

export interface FeedSportFilterOption {
  id: string;
  name: string;
}

export interface OwnedVenueOption {
  id: string;
  name: string;
  city: string;
  state: string;
}

interface FeedTimelineProps {
  currentUser: {
    id: string;
    fullName: string;
    username: string;
    city: string;
    state: string;
    role: FeedUserRole;
    roles: FeedUserRole[];
  };
  initialPosts: FeedTimelinePost[];
  initialNextCursor: string | null;
  sports: FeedSportFilterOption[];
  ownedVenues: OwnedVenueOption[];
}

const POST_TYPE_META: Record<
  FeedPostTypeValue,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeVariant: "default" | "secondary" | "outline";
  }
> = {
  CHAMPIONSHIP_OPEN: {
    label: "Campeonato Aberto",
    icon: Trophy,
    badgeVariant: "default",
  },
  MATCH_RESULT: {
    label: "Placar Oficial",
    icon: Flame,
    badgeVariant: "secondary",
  },
  BADGE_EARNED: {
    label: "Conquista Desbloqueada",
    icon: Award,
    badgeVariant: "secondary",
  },
  VENUE_NEWS: {
    label: "Novidade da Arena",
    icon: MapPin,
    badgeVariant: "outline",
  },
  TEAM_RECRUITING: {
    label: "Peneira / Elenco",
    icon: Users,
    badgeVariant: "outline",
  },
  GENERAL: {
    label: "Comunidade",
    icon: MessageSquare,
    badgeVariant: "outline",
  },
};

function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatCurrencyBRL(cents: number): string {
  if (cents <= 0) return "Gratuita";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

function extractItemComments(item: unknown): FeedCommentItem[] {
  if (!item || typeof item !== "object" || !("comments" in item)) {
    return [];
  }
  const rawList = (item as { comments?: unknown }).comments;
  if (!Array.isArray(rawList)) {
    return [];
  }
  return rawList.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    const user =
      record.user && typeof record.user === "object"
        ? (record.user as Record<string, unknown>)
        : null;
    if (
      typeof record.id !== "string" ||
      typeof record.content !== "string" ||
      !user ||
      typeof user.id !== "string" ||
      typeof user.fullName !== "string" ||
      typeof user.username !== "string"
    ) {
      return [];
    }
    return [
      {
        id: record.id,
        content: record.content,
        createdAt:
          record.createdAt instanceof Date
            ? record.createdAt.toISOString()
            : typeof record.createdAt === "string"
              ? record.createdAt
              : new Date().toISOString(),
        user: {
          id: user.id,
          fullName: user.fullName,
          username: user.username,
          avatarUrl:
            typeof user.avatarUrl === "string" ? user.avatarUrl : null,
        },
      },
    ];
  });
}

export function FeedTimeline({
  currentUser,
  initialPosts,
  initialNextCursor,
  sports,
  ownedVenues,
}: FeedTimelineProps) {
  const [posts, setPosts] = useState<FeedTimelinePost[]>(initialPosts);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor
  );

  // Localidade ativa visualizada no feed (permite explorar outras cidades)
  const [activeState, setActiveState] = useState<string>(currentUser.state);
  const [activeCity, setActiveCity] = useState<string>(currentUser.city);
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);

  // Filtros do feed
  const [selectedSportId, setSelectedSportId] = useState<string>("");
  const [selectedType, setSelectedType] = useState<FeedPostTypeValue | "">("");
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Composer de nova publicação
  const [composerOpen, setComposerOpen] = useState(false);
  const [postType, setPostType] = useState<UserFeedPostTypeValue>("GENERAL");
  const [postTitle, setPostTitle] = useState("");
  const [postContent, setPostContent] = useState("");
  const [postSportId, setPostSportId] = useState<string>("");
  const [postVenueId, setPostVenueId] = useState<string>(
    ownedVenues[0]?.id ?? ""
  );
  const [postImageUrl, setPostImageUrl] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Estado local de comentários abertos e rascunhos por post
  const [openCommentsPostIds, setOpenCommentsPostIds] = useState<
    Record<string, boolean>
  >({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {}
  );
  const [submittingCommentId, setSubmittingCommentId] = useState<string | null>(
    null
  );
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  const isAdmin =
    currentUser.role === FEED_USER_ROLES.ADMIN ||
    currentUser.roles.includes(FEED_USER_ROLES.ADMIN);

  const isViewingHomeCity =
    activeCity.toLowerCase() === currentUser.city.toLowerCase() &&
    activeState.toUpperCase() === currentUser.state.toUpperCase();

  useEffect(() => {
    let mounted = true;
    async function loadStateCities() {
      if (!activeState) {
        setAvailableCities([]);
        return;
      }
      setLoadingCities(true);
      try {
        const list = await fetchCitiesByState(activeState);
        if (mounted) {
          setAvailableCities(list);
        }
      } catch {
        if (mounted) {
          setAvailableCities([]);
        }
      } finally {
        if (mounted) {
          setLoadingCities(false);
        }
      }
    }
    loadStateCities();
    return () => {
      mounted = false;
    };
  }, [activeState]);

  async function applyFeedFilters(params: {
    city: string;
    state: string;
    sportId: string;
    type: FeedPostTypeValue | "";
  }) {
    setActiveCity(params.city);
    setActiveState(params.state);
    setSelectedSportId(params.sportId);
    setSelectedType(params.type);
    setFeedError(null);
    setIsLoadingFeed(true);

    try {
      const response = await getUnifiedFeedAction({
        city: params.city,
        state: params.state as never,
        sportId: params.sportId || undefined,
        type: params.type || undefined,
        limit: 20,
      });

      if (!response.success) {
        setFeedError(response.error);
        return;
      }

      const normalized: FeedTimelinePost[] = response.data.items.map((item) => ({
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
        sport: item.sport ? { id: item.sport.id, name: item.sport.name } : null,
        championship: item.championship
          ? {
              ...item.championship,
              startDate: new Date(item.championship.startDate).toISOString(),
            }
          : null,
        match: item.match,
        venue: item.venue,
        badge: item.badge,
        comments: extractItemComments(item),
      }));

      setPosts((prev) => {
        const prevCommentsById = new Map(
          prev.map((post) => [post.id, post.comments])
        );
        return normalized.map((post) => ({
          ...post,
          comments:
            post.comments.length > 0
              ? post.comments
              : (prevCommentsById.get(post.id) ?? []),
        }));
      });

      setNextCursor(response.data.nextCursor);
    } finally {
      setIsLoadingFeed(false);
    }
  }

  async function handleStateChange(nextUf: string) {
    setActiveState(nextUf);
    setLoadingCities(true);
    try {
      const list = await fetchCitiesByState(nextUf);
      setAvailableCities(list);
      const defaultCityForState =
        nextUf === currentUser.state && list.includes(currentUser.city)
          ? currentUser.city
          : (list[0] ?? "");

      if (defaultCityForState) {
        await applyFeedFilters({
          city: defaultCityForState,
          state: nextUf,
          sportId: selectedSportId,
          type: selectedType,
        });
      }
    } finally {
      setLoadingCities(false);
    }
  }

  async function handleLoadMore() {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);

    try {
      const response = await getUnifiedFeedAction({
        city: activeCity,
        state: activeState as never,
        sportId: selectedSportId || undefined,
        type: selectedType || undefined,
        cursor: nextCursor,
        limit: 20,
      });

      if (!response.success) {
        setFeedError(response.error);
        return;
      }

      const appended: FeedTimelinePost[] = response.data.items.map((item) => ({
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
        sport: item.sport ? { id: item.sport.id, name: item.sport.name } : null,
        championship: item.championship
          ? {
              ...item.championship,
              startDate: new Date(item.championship.startDate).toISOString(),
            }
          : null,
        match: item.match,
        venue: item.venue,
        badge: item.badge,
        comments: extractItemComments(item),
      }));

      setPosts((prev) => {
        const existingMap = new Map(prev.map((post) => [post.id, post]));
        for (const post of appended) {
          const current = existingMap.get(post.id);
          existingMap.set(post.id, {
            ...post,
            comments:
              current && current.comments.length > post.comments.length
                ? current.comments
                : post.comments,
          });
        }
        return Array.from(existingMap.values());
      });
      setNextCursor(response.data.nextCursor);
    } finally {
      setIsLoadingMore(false);
    }
  }

  async function handleUploadPostImage(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setFeedError(null);
    setIsUploadingImage(true);

    try {
      const uploaded = await uploadPublicImage({
        bucket: "feed-posts",
        folder: currentUser.id,
        file,
      });
      setPostImageUrl(uploaded.publicUrl);
    } catch (error) {
      setFeedError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a imagem da publicação."
      );
    } finally {
      setIsUploadingImage(false);
    }
  }

  async function handlePublishPost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedError(null);
    setIsPublishing(true);

    try {
      const result = await createFeedPostAction({
        type: postType,
        title: postTitle,
        content: postContent,
        imageUrl: postImageUrl,
        city: activeCity || currentUser.city,
        state: (activeState || currentUser.state) as never,
        sportId: postSportId || null,
        venueId: postType === "VENUE_NEWS" && postVenueId ? postVenueId : null,
      });

      if (!result.success) {
        setFeedError(result.error);
        return;
      }

      setPostTitle("");
      setPostContent("");
      setPostImageUrl(null);
      setComposerOpen(false);
      await applyFeedFilters({
        city: activeCity,
        state: activeState,
        sportId: selectedSportId,
        type: selectedType,
      });
    } finally {
      setIsPublishing(false);
    }
  }

  async function handleToggleLike(postId: string) {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const nextLiked = !post.viewerHasLiked;
        return {
          ...post,
          viewerHasLiked: nextLiked,
          likesCount: Math.max(0, post.likesCount + (nextLiked ? 1 : -1)),
        };
      })
    );

    const result = await toggleFeedLikeAction({ postId });
    if (result.success) {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                viewerHasLiked: result.data.liked,
                likesCount: result.data.likesCount,
              }
            : post
        )
      );
    }
  }

  async function handleCreateComment(postId: string) {
    const rawText = commentDrafts[postId]?.trim() ?? "";
    if (!rawText) return;

    setSubmittingCommentId(postId);
    try {
      const result = await createFeedCommentAction({
        postId,
        content: rawText,
      });

      if (!result.success) {
        setFeedError(result.error);
        return;
      }

      const newComment: FeedCommentItem = {
        id: result.data.id,
        content: result.data.content,
        createdAt: new Date(result.data.createdAt).toISOString(),
        user: {
          id: currentUser.id,
          fullName: currentUser.fullName,
          username: currentUser.username,
          avatarUrl: null,
        },
      };

      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                commentsCount: post.commentsCount + 1,
                comments: [...post.comments, newComment],
              }
            : post
        )
      );

      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
      setOpenCommentsPostIds((prev) => ({ ...prev, [postId]: true }));
    } finally {
      setSubmittingCommentId(null);
    }
  }

  async function handleDeleteComment(postId: string, commentId: string) {
    const result = await deleteFeedCommentAction({ commentId });
    if (!result.success) {
      setFeedError(result.error);
      return;
    }

    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              commentsCount: Math.max(0, post.commentsCount - 1),
              comments: post.comments.filter((c) => c.id !== commentId),
            }
          : post
      )
    );
  }

  async function handleDeletePost(postId: string) {
    if (
      typeof window !== "undefined" &&
      !window.confirm("Tem certeza que deseja excluir esta publicação?")
    ) {
      return;
    }

    setFeedError(null);
    setDeletingPostId(postId);
    try {
      const result = await deleteFeedPostAction({ postId });
      if (!result.success) {
        setFeedError(result.error);
        return;
      }

      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } finally {
      setDeletingPostId(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Cabeçalho e Ação de Publicar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Feed Esportivo • {activeCity}/{activeState}
          </h1>
          <p className="text-sm text-muted-foreground">
            Campeonatos abertos, placares oficiais, novidades das arenas e
            recrutamento de atletas na região selecionada.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setComposerOpen((prev) => !prev)}
          className="w-full shrink-0 font-semibold sm:w-auto"
        >
          {composerOpen ? "Fechar Publicação" : "Nova Publicação"}
        </Button>
      </div>

      {/* Explorador de Cidades e Estados */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Globe2 className="h-4 w-4 shrink-0 text-primary" />
          <span>Explorar localidade:</span>
        </div>

        <select
          aria-label="Selecionar estado do feed"
          value={activeState}
          onChange={(e) => handleStateChange(e.target.value)}
          disabled={isLoadingFeed}
          className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
        >
          {BRAZIL_STATES.map((st) => (
            <option key={st.uf} value={st.uf}>
              {st.uf} — {st.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Selecionar município do feed"
          value={activeCity}
          onChange={(e) =>
            applyFeedFilters({
              city: e.target.value,
              state: activeState,
              sportId: selectedSportId,
              type: selectedType,
            })
          }
          disabled={isLoadingFeed || loadingCities}
          className="h-8 min-w-[180px] rounded-md border border-input bg-background px-2.5 text-xs font-medium"
        >
          {loadingCities ? (
            <option value={activeCity}>Carregando municípios...</option>
          ) : (
            availableCities.map((cityName) => (
              <option key={cityName} value={cityName}>
                {cityName}
              </option>
            ))
          )}
        </select>

        {!isViewingHomeCity && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              applyFeedFilters({
                city: currentUser.city,
                state: currentUser.state,
                sportId: selectedSportId,
                type: selectedType,
              })
            }
            className="h-8 gap-1 px-2 text-xs text-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>
              Minha cidade ({currentUser.city}/{currentUser.state})
            </span>
          </Button>
        )}
      </div>

      {feedError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedError}</span>
        </div>
      )}

      {/* Formulário de Nova Publicação */}
      {composerOpen && (
        <Card className="border-primary/30 shadow-md">
          <form onSubmit={handlePublishPost}>
            <CardHeader className="pb-3">
              <h2 className="text-base font-semibold">
                Publicar na comunidade de {activeCity}/{activeState}
              </h2>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="postType">Categoria</Label>
                  <select
                    id="postType"
                    value={postType}
                    onChange={(e) =>
                      setPostType(e.target.value as UserFeedPostTypeValue)
                    }
                    disabled={isPublishing}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="GENERAL">Aviso / Comunidade Geral</option>
                    <option value="TEAM_RECRUITING">
                      Busca de Jogadores / Peneira
                    </option>
                    {ownedVenues.length > 0 && (
                      <option value="VENUE_NEWS">
                        Novidade Oficial de Arena
                      </option>
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="postSport">Modalidade (Opcional)</Label>
                  <select
                    id="postSport"
                    value={postSportId}
                    onChange={(e) => setPostSportId(e.target.value)}
                    disabled={isPublishing}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Todas as modalidades</option>
                    {sports.map((sport) => (
                      <option key={sport.id} value={sport.id}>
                        {sport.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {postType === "VENUE_NEWS" && ownedVenues.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="postVenue">Arena / Local Vinculado</Label>
                  <select
                    id="postVenue"
                    value={postVenueId}
                    onChange={(e) => setPostVenueId(e.target.value)}
                    disabled={isPublishing}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    {ownedVenues.map((venue) => (
                      <option key={venue.id} value={venue.id}>
                        {venue.name} ({venue.city}/{venue.state})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="postTitle">Título *</Label>
                <Input
                  id="postTitle"
                  placeholder="Ex.: Atlética busca goleiro para torneio de futsal neste sábado"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  required
                  minLength={4}
                  maxLength={140}
                  disabled={isPublishing}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="postContent">Mensagem *</Label>
                <textarea
                  id="postContent"
                  rows={3}
                  placeholder="Descreva horário, local, nível técnico ou detalhes do anúncio..."
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  required
                  minLength={5}
                  maxLength={1500}
                  disabled={isPublishing}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Label
                    htmlFor="postImageUpload"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-accent"
                  >
                    {isUploadingImage ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Enviando foto...</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>
                          {postImageUrl ? "Trocar foto" : "Anexar foto (opcional)"}
                        </span>
                      </>
                    )}
                  </Label>
                  <input
                    id="postImageUpload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadPostImage}
                    disabled={isUploadingImage || isPublishing}
                    className="sr-only"
                  />

                  {postImageUrl && (
                    <button
                      type="button"
                      onClick={() => setPostImageUrl(null)}
                      className="text-xs text-destructive hover:underline"
                    >
                      Remover foto anexada
                    </button>
                  )}
                </div>

                {postImageUrl && (
                  <div className="overflow-hidden rounded-lg border bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={postImageUrl}
                      alt="Pré-visualização da imagem"
                      className="max-h-56 w-full object-cover"
                    />
                  </div>
                )}
              </div>
            </CardContent>

            <CardFooter className="justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setComposerOpen(false)}
                disabled={isPublishing}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isPublishing || isUploadingImage}
                className="font-semibold"
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Publicando...
                  </>
                ) : (
                  "Publicar no Feed"
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Barra de Filtros */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-background p-3">
        <select
          aria-label="Filtrar por modalidade"
          value={selectedSportId}
          onChange={(e) =>
            applyFeedFilters({
              city: activeCity,
              state: activeState,
              sportId: e.target.value,
              type: selectedType,
            })
          }
          disabled={isLoadingFeed}
          className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
        >
          <option value="">Todas as modalidades</option>
          {sports.map((sport) => (
            <option key={sport.id} value={sport.id}>
              {sport.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por tipo de publicação"
          value={selectedType}
          onChange={(e) =>
            applyFeedFilters({
              city: activeCity,
              state: activeState,
              sportId: selectedSportId,
              type: e.target.value as FeedPostTypeValue | "",
            })
          }
          disabled={isLoadingFeed}
          className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
        >
          <option value="">Todos os acontecimentos</option>
          <option value="CHAMPIONSHIP_OPEN">Campeonatos Abertos</option>
          <option value="MATCH_RESULT">Resultados de Jogos</option>
          <option value="TEAM_RECRUITING">Times Recrutando</option>
          <option value="VENUE_NEWS">Novidades de Arenas</option>
          <option value="BADGE_EARNED">Conquistas & Badges</option>
          <option value="GENERAL">Comunidade Geral</option>
        </select>

        {isLoadingFeed && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Atualizando...
          </span>
        )}
      </div>

      {/* Lista de Publicações */}
      {posts.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Trophy className="h-10 w-10 text-muted-foreground/60" />
            <h3 className="mt-3 text-base font-semibold">
              Nenhuma atividade encontrada em {activeCity}/{activeState}
            </h3>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Seja o primeiro a publicar um aviso, recrutar jogadores para seu
              time ou criar um campeonato nesta cidade.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const typeMeta = POST_TYPE_META[post.type] ?? POST_TYPE_META.GENERAL;
            const TypeIcon = typeMeta.icon;
            const commentsExpanded = Boolean(openCommentsPostIds[post.id]);

            return (
              <Card
                key={post.id}
                className={cn(
                  "overflow-hidden transition-shadow",
                  post.isPinnedBoost &&
                    "border-amber-500/60 bg-amber-500/[0.03] shadow-md"
                )}
              >
                <CardHeader className="space-y-2 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-xs font-bold text-primary">
                        {post.author.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={post.author.avatarUrl}
                            alt={post.author.fullName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span>
                            {post.author.fullName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="leading-tight">
                        <Link
                          href={`/profile/${post.author.id}`}
                          className="text-sm font-semibold hover:underline"
                        >
                          {post.author.fullName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          @{post.author.username} •{" "}
                          {formatRelativeDate(post.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {post.isPinnedBoost && (
                        <Badge className="gap-1 bg-amber-500 text-amber-950 hover:bg-amber-500">
                          <Sparkles className="h-3 w-3" />
                          <span>Destaque Local</span>
                        </Badge>
                      )}

                      {post.sport && (
                        <Badge variant="outline" className="text-xs">
                          {post.sport.name}
                        </Badge>
                      )}

                      <Badge
                        variant={typeMeta.badgeVariant}
                        className="gap-1 text-xs"
                      >
                        <TypeIcon className="h-3 w-3" />
                        <span>{typeMeta.label}</span>
                      </Badge>

                      {(post.author.id === currentUser.id || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          disabled={deletingPostId === post.id}
                          title="Excluir publicação"
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                        >
                          {deletingPostId === post.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="text-base font-bold leading-snug">
                    {post.title}
                  </h3>
                </CardHeader>

                <CardContent className="space-y-3 pb-3">
                  <p className="whitespace-pre-line text-sm text-muted-foreground">
                    {post.content}
                  </p>

                  {post.imageUrl && (
                    <div className="overflow-hidden rounded-lg border bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        className="max-h-80 w-full object-cover"
                      />
                    </div>
                  )}

                  {/* Embed de Campeonato */}
                  {post.championship && (
                    <div className="flex flex-col justify-between gap-3 rounded-lg border bg-muted/40 p-3.5 sm:flex-row sm:items-center">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                          Torneio Oficial
                        </p>
                        <p className="text-sm font-bold">
                          {post.championship.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Inscrição:{" "}
                          <strong className="text-foreground">
                            {formatCurrencyBRL(
                              post.championship.registrationFeeCents
                            )}
                          </strong>{" "}
                          - Início:{" "}
                          {new Intl.DateTimeFormat("pt-BR").format(
                            new Date(post.championship.startDate)
                          )}
                        </p>
                      </div>

                      <Link
                        href={`/championships/${post.championship.id}`}
                        className={cn(
                          buttonVariants({ size: "sm" }),
                          "shrink-0 font-semibold"
                        )}
                      >
                        Ver Campeonato
                      </Link>
                    </div>
                  )}

                  {/* Embed de Placar de Partida */}
                  {post.match && (
                    <div className="rounded-lg border bg-muted/40 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-center">
                        <div className="flex-1 truncate text-sm font-bold">
                          {post.match.homeTeam?.name ?? "A definir"}
                        </div>
                        <div className="rounded-md bg-background px-3 py-1 font-mono text-base font-extrabold shadow-xs">
                          {post.match.homeScore ?? "-"} x{" "}
                          {post.match.awayScore ?? "-"}
                        </div>
                        <div className="flex-1 truncate text-sm font-bold">
                          {post.match.awayTeam?.name ?? "A definir"}
                        </div>
                      </div>
                      <div className="mt-2.5 flex justify-end">
                        <Link
                          href={`/matches/${post.match.id}`}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Ver detalhes da súmula →
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Embed de Arena */}
                  {post.venue && (
                    <div className="flex flex-col justify-between gap-3 rounded-lg border bg-muted/40 p-3.5 sm:flex-row sm:items-center">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold">
                            {post.venue.name}
                          </span>
                          {post.venue.isVerified && (
                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {post.venue.address}
                          {post.venue.neighborhood
                            ? ` • ${post.venue.neighborhood}`
                            : ""}
                        </p>
                      </div>

                      <Link
                        href={`/venues/${post.venue.id}`}
                        className={cn(
                          buttonVariants({ size: "sm", variant: "outline" }),
                          "shrink-0 font-semibold"
                        )}
                      >
                        Conhecer Arena
                      </Link>
                    </div>
                  )}

                  {/* Embed de Badge Conquistada */}
                  {post.badge && (
                    <div className="flex items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-amber-600" />
                      <div>
                        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          Distintivo Oficial Conquistado
                        </p>
                        <p className="text-sm font-bold">{post.badge.name}</p>
                      </div>
                    </div>
                  )}
                </CardContent>

                <CardFooter className="flex flex-col items-stretch gap-3 border-t bg-muted/15 pt-3">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 text-xs font-semibold transition-colors",
                        post.viewerHasLiked
                          ? "text-rose-600"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Heart
                        className={cn(
                          "h-4 w-4",
                          post.viewerHasLiked && "fill-current"
                        )}
                      />
                      <span>{post.likesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsPostIds((prev) => ({
                          ...prev,
                          [post.id]: !prev[post.id],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>
                        {post.commentsCount}{" "}
                        {post.commentsCount === 1
                          ? "comentário"
                          : "comentários"}
                      </span>
                    </button>
                  </div>

                  {commentsExpanded && (
                    <div className="space-y-3 border-t pt-3">
                      {post.comments.length > 0 && (
                        <div className="space-y-2">
                          {post.comments.map((comment) => {
                            const canDelete =
                              comment.user.id === currentUser.id ||
                              post.author.id === currentUser.id ||
                              isAdmin;

                            return (
                              <div
                                key={comment.id}
                                className="flex items-start justify-between gap-2 rounded-md bg-background p-2.5 text-xs shadow-2xs"
                              >
                                <div className="space-y-0.5">
                                  <p className="font-semibold">
                                    {comment.user.fullName}{" "}
                                    <span className="font-normal text-muted-foreground">
                                      @{comment.user.username}
                                    </span>
                                  </p>
                                  <p className="text-foreground">
                                    {comment.content}
                                  </p>
                                </div>

                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDeleteComment(post.id, comment.id)
                                    }
                                    title="Excluir comentário"
                                    className="text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <Input
                          placeholder="Escreva um comentário..."
                          value={commentDrafts[post.id] ?? ""}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }))
                          }
                          maxLength={500}
                          disabled={submittingCommentId === post.id}
                          className="h-8 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleCreateComment(post.id)}
                          disabled={
                            submittingCommentId === post.id ||
                            !(commentDrafts[post.id]?.trim())
                          }
                          className="h-8 px-3"
                        >
                          {submittingCommentId === post.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {nextCursor && (
        <div className="flex justify-center pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Carregando mais...
              </>
            ) : (
              "Carregar mais publicações"
            )}
          </Button>
        </div>
      )}
    </div>
  );
}