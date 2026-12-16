"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  ImagePlus,
  Loader2,
  MapPin,
  Medal,
  MessageSquare,
  Plus,
  Shield,
  ShieldCheck,
  Star,
  Trophy,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import {
  manageUserRoleAction,
  submitFederationVerificationAction,
  updateProfileAction,
  upsertPlayerSportProfileAction,
} from "@/actions/profile.actions";
import {
  removeFriendAction,
  respondFriendRequestAction,
  sendFriendRequestAction,
} from "@/actions/social.actions";
import { submitVerificationRequestAction } from "@/actions/verification.actions";
import {
  EntityReviewsSection,
  type EntityReviewItem,
} from "@/components/shared/entity-reviews-section";
import { LocationSelect } from "@/components/shared/location-select";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VerificationType } from "@/generated/prisma/enums";
import { uploadPublicImage } from "@/lib/supabase/client";
import {
  BRAZILIAN_STATES,
  SELF_ASSIGNABLE_ROLES,
  SKILL_LEVELS,
} from "@/validations/profile.schema";

export interface ProfileSportStatItem {
  id: string;
  sportId: string;
  sportName: string;
  position: string | null;
  dominantSide: string | null;
  skillLevel: string;
  ratingPoints: number;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  championshipsPlayed: number;
  titlesWon: number;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  mvpCount: number;
}

export interface ProfileBadgeItem {
  id: string;
  awardedAt: string;
  badgeName: string;
  badgeDescription: string;
  championshipName: string | null;
}

export interface ProfileTeamMembershipItem {
  id: string;
  role: string;
  jerseyNumber: number | null;
  teamId: string;
  teamName: string;
  teamRatingPoints: number;
  sportName: string;
}

export interface ProfileRecentMatchItem {
  id: string;
  matchId: string;
  sportName: string;
  scheduledAt: string;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number | null;
  awayScore: number | null;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  isMvp: boolean;
}

export interface ProfileDetailData {
  id: string;
  fullName: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  city: string;
  state: string;
  role: string;
  roles: string[];
  isVerifiedOrganizer?: boolean;
  isFederated?: boolean;
  federationName?: string | null;
  federationCode?: string | null;
  organizerRatingAvg?: number;
  organizerRatingCount?: number;
  friendsCount?: number;
  totals: {
    matchesPlayed: number;
    wins: number;
    draws: number;
    losses: number;
    championshipsPlayed: number;
    titlesWon: number;
    goalsOrPoints: number;
    assists: number;
    savesOrBlocks: number;
    mvpCount: number;
  };
  sportProfiles: ProfileSportStatItem[];
  badges: ProfileBadgeItem[];
  teams: ProfileTeamMembershipItem[];
  recentMatches: ProfileRecentMatchItem[];
}

import type { RelationshipState } from "@/services/social.service";

export interface ProfileVerificationItem {
  id: string;
  type: string;
  status: string;
  legalName: string;
  rejectionReason: string | null;
  createdAt: string;
}

export interface ProfileFederationVerificationItem {
  id: string;
  federationName: string;
  federationCode: string;
  sportName: string | null;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
}

interface ProfileDetailClientProps {
  profile: ProfileDetailData;
  isOwnProfile: boolean;
  allSports: Array<{ id: string; name: string }>;
  relationship?: RelationshipState;
  friendshipId?: string | null;
  canSendMessage?: boolean;
  canViewStats?: boolean;
  organizerReviews?: EntityReviewItem[];
  myOrganizerReview?: { rating: number; comment: string };
  verificationRequests?: ProfileVerificationItem[];
  federationRequests?: ProfileFederationVerificationItem[];
}

const ROLE_LABELS: Record<string, string> = {
  PLAYER: "Atleta / Jogador",
  ORGANIZER: "Organizador de Campeonatos",
  VENUE_OWNER: "Proprietário de Arena",
  ADMIN: "Administrador",
};

const TEAM_MEMBER_ROLE_LABELS: Record<string, string> = {
  CAPTAIN: "Capitão",
  CO_CAPTAIN: "Sub-Capitão",
  COACH: "Técnico",
  MEMBER: "Atleta",
};

const SKILL_LABELS: Record<string, string> = {
  BEGINNER: "Iniciante",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo",
};

export function ProfileDetailClient({
  profile,
  isOwnProfile,
  allSports,
  relationship = "SELF",
  friendshipId = null,
  canSendMessage = false,
  canViewStats = true,
  organizerReviews = [],
  myOrganizerReview,
  verificationRequests = [],
  federationRequests = [],
}: ProfileDetailClientProps) {
  const router = useRouter();
  const [relationState, setRelationState] =
    useState<RelationshipState>(relationship);
  const [activeFriendshipId, setActiveFriendshipId] = useState<string | null>(
    friendshipId
  );
  const [isUpdatingFriend, setIsUpdatingFriend] = useState(false);

  // Verificação de Atleta Federado
  const [showFederationForm, setShowFederationForm] = useState(false);
  const [fedName, setFedName] = useState("");
  const [fedCode, setFedCode] = useState("");
  const [fedSportId, setFedSportId] = useState(allSports[0]?.id ?? "");
  const [fedDocPath, setFedDocPath] = useState("");
  const [isUploadingFedDoc, setIsUploadingFedDoc] = useState(false);
  const [isSubmittingFed, setIsSubmittingFed] = useState(false);

  // Credenciamento burocrático (Organizador / Arena)
  const [showVerificationForm, setShowVerificationForm] = useState(false);
  const [verType, setVerType] = useState<VerificationType>(
    VerificationType.ORGANIZER
  );
  const [verLegalName, setVerLegalName] = useState(profile.fullName);
  const [verDocument, setVerDocument] = useState("");
  const [verPhone, setVerPhone] = useState("");
  const [verState, setVerState] = useState(profile.state);
  const [verCity, setVerCity] = useState(profile.city);
  const [verAddress, setVerAddress] = useState("");
  const [verProofPath, setVerProofPath] = useState("");
  const [verNotes, setVerNotes] = useState("");
  const [isUploadingVerDoc, setIsUploadingVerDoc] = useState(false);
  const [isSubmittingVer, setIsSubmittingVer] = useState(false);

  // Edição de dados pessoais
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [city, setCity] = useState(profile.city);
  const [state, setState] = useState(profile.state);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Ficha técnica por modalidade
  const [showSportForm, setShowSportForm] = useState(false);
  const [selectedSportId, setSelectedSportId] = useState(
    allSports[0]?.id ?? ""
  );
  const [position, setPosition] = useState("");
  const [dominantSide, setDominantSide] = useState<
    "" | "Destro" | "Canhoto" | "Ambidestro"
  >("");
  const [skillLevel, setSkillLevel] =
    useState<(typeof SKILL_LEVELS)[number]>("INTERMEDIATE");
  const [isSavingSport, setIsSavingSport] = useState(false);

  // Papéis operacionais
  const [busyRole, setBusyRole] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const coachedTeams = profile.teams.filter((tm) => tm.role === "COACH");
  const coachAverageRating =
    coachedTeams.length > 0
      ? Math.round(
          coachedTeams.reduce((acc, tm) => acc + tm.teamRatingPoints, 0) /
            coachedTeams.length
        )
      : null;

  async function handleUploadAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setIsUploadingAvatar(true);

    try {
      const uploaded = await uploadPublicImage({
        bucket: "avatars",
        folder: profile.id,
        file,
      });
      setAvatarUrl(uploaded.publicUrl);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a foto de perfil."
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function handleFriendAction(
    action: "ADD" | "ACCEPT" | "REMOVE"
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsUpdatingFriend(true);
    try {
      if (action === "ADD") {
        const res = await sendFriendRequestAction({ targetUserId: profile.id });
        if (!res.success) {
          setErrorMessage(res.error);
          return;
        }
        setActiveFriendshipId(res.data.friendshipId);
        setRelationState(
          res.data.status === "ACCEPTED" ? "FRIENDS" : "PENDING_SENT"
        );
        setSuccessMessage(
          res.data.status === "ACCEPTED"
            ? "Vocês agora são amigos!"
            : "Solicitação de amizade enviada!"
        );
      } else if (action === "ACCEPT" && activeFriendshipId) {
        const res = await respondFriendRequestAction({
          friendshipId: activeFriendshipId,
          decision: "ACCEPT",
        });
        if (!res.success) {
          setErrorMessage(res.error);
          return;
        }
        setRelationState("FRIENDS");
        setSuccessMessage("Solicitação de amizade aceita!");
      } else if (action === "REMOVE") {
        const res = await removeFriendAction({ targetUserId: profile.id });
        if (!res.success) {
          setErrorMessage(res.error);
          return;
        }
        setRelationState("NONE");
        setActiveFriendshipId(null);
        setSuccessMessage("Vínculo de amizade removido.");
      }
      router.refresh();
    } finally {
      setIsUpdatingFriend(false);
    }
  }

  async function handleUploadVerificationDoc(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setIsUploadingVerDoc(true);
    try {
      const uploaded = await uploadPublicImage({
        bucket: "verification-docs",
        folder: profile.id,
        file,
      });
      setVerProofPath(uploaded.path);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar o comprovante."
      );
    } finally {
      setIsUploadingVerDoc(false);
    }
  }

  async function handleSubmitVerification(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmittingVer(true);
    try {
      const res = await submitVerificationRequestAction({
        type: verType,
        legalName: verLegalName,
        documentNumber: verDocument,
        phone: verPhone,
        city: verCity,
        state: verState as (typeof BRAZILIAN_STATES)[number],
        address: verAddress.trim() || null,
        documentProofUrl: verProofPath,
        notes: verNotes.trim() || null,
      });
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      setShowVerificationForm(false);
      setVerDocument("");
      setVerProofPath("");
      setVerNotes("");
      setSuccessMessage(
        "Solicitação de credenciamento enviada! Nossa equipe analisará seus dados em breve."
      );
      router.refresh();
    } finally {
      setIsSubmittingVer(false);
    }
  }

  async function handleUploadFederationDoc(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setIsUploadingFedDoc(true);
    try {
      const uploaded = await uploadPublicImage({
        bucket: "federation-docs",
        folder: profile.id,
        file,
      });
      setFedDocPath(uploaded.path);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a foto da carteirinha."
      );
    } finally {
      setIsUploadingFedDoc(false);
    }
  }

  async function handleSubmitFederation(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmittingFed(true);
    try {
      const res = await submitFederationVerificationAction({
        federationName: fedName,
        federationCode: fedCode,
        sportId: fedSportId || null,
        documentUrl: fedDocPath,
      });
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      setShowFederationForm(false);
      setFedName("");
      setFedCode("");
      setFedDocPath("");
      setSuccessMessage(
        "Solicitação de Atleta Federado enviada! Acompanhe a aprovação administrativa abaixo."
      );
      router.refresh();
    } finally {
      setIsSubmittingFed(false);
    }
  }

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingProfile(true);

    try {
      const result = await updateProfileAction({
        fullName,
        username,
        bio: bio.trim() || null,
        city,
        state: state as (typeof BRAZILIAN_STATES)[number],
        avatarUrl,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage("Perfil atualizado com sucesso!");
      setIsEditingProfile(false);
      router.refresh();
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleSaveSportProfile(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingSport(true);

    try {
      const result = await upsertPlayerSportProfileAction({
        sportId: selectedSportId,
        position: position.trim() || null,
        dominantSide: dominantSide || null,
        skillLevel,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage("Ficha técnica da modalidade salva!");
      setShowSportForm(false);
      setPosition("");
      router.refresh();
    } finally {
      setIsSavingSport(false);
    }
  }

  async function handleRoleMutation(
    role: (typeof SELF_ASSIGNABLE_ROLES)[number],
    action: "ENABLE" | "DISABLE" | "SET_PRIMARY" | "TOGGLE",
    setAsPrimary = true
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyRole(role);

    try {
      const result = await manageUserRoleAction({
        role,
        action,
        setAsPrimary,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      const roleLabel = ROLE_LABELS[role] ?? role;
      setSuccessMessage(
        action === "DISABLE"
          ? `Perfil "${roleLabel}" desativado da sua conta.`
          : action === "SET_PRIMARY"
            ? `Perfil "${roleLabel}" definido como principal!`
            : `Perfil "${roleLabel}" habilitado na sua conta!`
      );
      router.refresh();
    } finally {
      setBusyRole(null);
    }
  }

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Cabeçalho do Perfil */}
      <Card>
        <CardHeader className="flex flex-col items-center justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-primary/10 text-xl font-extrabold text-primary sm:h-16 sm:w-16 sm:text-lg">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{profile.fullName.slice(0, 2).toUpperCase()}</span>
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <CardTitle className="text-2xl font-extrabold">
                  {profile.fullName}
                </CardTitle>
                <Badge variant="secondary">
                  {ROLE_LABELS[profile.role] ?? profile.role}
                </Badge>
              </div>

              <p className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground sm:justify-start">
                <span>@{profile.username}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                  {profile.city}/{profile.state}
                </span>
              </p>

              {profile.bio && (
                <p className="pt-1 text-sm text-muted-foreground">
                  {profile.bio}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 sm:justify-start">
                <Link
                  href="/friends"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  <Users className="h-3 w-3 shrink-0 text-primary" />
                  <span>
                    {profile.friendsCount ?? 0}{" "}
                    {(profile.friendsCount ?? 0) === 1 ? "Amigo" : "Amigos"}
                  </span>
                </Link>
                {profile.roles.map((r) => (
                  <Badge key={r} variant="outline" className="text-[11px]">
                    {ROLE_LABELS[r] ?? r}
                  </Badge>
                ))}
                {profile.isVerifiedOrganizer && (
                  <Badge className="gap-1 bg-emerald-600 text-[11px] text-white">
                    <ShieldCheck className="h-3 w-3 shrink-0" />
                    Organizador Verificado
                  </Badge>
                )}
                {profile.isFederated && (
                  <Badge className="gap-1 bg-[#7C66DC] text-[11px] text-white">
                    <Award className="h-3 w-3 shrink-0" />
                    Atleta Federado
                    {profile.federationName ? ` • ${profile.federationName}` : ""}
                    {profile.federationCode ? ` (${profile.federationCode})` : ""}
                  </Badge>
                )}
                {(profile.organizerRatingCount ?? 0) > 0 && (
                  <Badge variant="secondary" className="gap-1 text-[11px]">
                    <Star className="h-3 w-3 shrink-0 fill-amber-500 text-amber-500" />
                    {(profile.organizerRatingAvg ?? 0).toFixed(1)} (
                    {profile.organizerRatingCount})
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {isOwnProfile ? (
            <Button
              type="button"
              size="sm"
              variant={isEditingProfile ? "secondary" : "outline"}
              onClick={() => setIsEditingProfile((prev) => !prev)}
              className="w-full shrink-0 gap-1.5 font-semibold sm:w-auto"
            >
              <Edit3 className="h-3.5 w-3.5 shrink-0" />
              <span>{isEditingProfile ? "Cancelar" : "Editar Perfil"}</span>
            </Button>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-center gap-2 sm:w-auto sm:justify-end">
              {relationState === "NONE" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleFriendAction("ADD")}
                  disabled={isUpdatingFriend}
                  className="gap-1.5 text-xs font-semibold"
                >
                  {isUpdatingFriend ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  Adicionar Amigo
                </Button>
              )}

              {relationState === "PENDING_SENT" && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleFriendAction("REMOVE")}
                  disabled={isUpdatingFriend}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Solicitado (Cancelar)
                </Button>
              )}

              {relationState === "PENDING_RECEIVED" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleFriendAction("ACCEPT")}
                  disabled={isUpdatingFriend}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <Check className="h-3.5 w-3.5" />
                  Aceitar Amizade
                </Button>
              )}

              {relationState === "FRIENDS" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleFriendAction("REMOVE")}
                  disabled={isUpdatingFriend}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  Amigos
                </Button>
              )}

              {canSendMessage && (
                <Link
                  href={`/messages?with=${profile.id}`}
                  className={buttonVariants({
                    size: "sm",
                    variant: "outline",
                    className: "gap-1.5 text-xs",
                  })}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Enviar Mensagem
                </Link>
              )}
            </div>
          )}
        </CardHeader>

        {/* Resumo de Estatísticas Totais */}
        <CardContent className="border-t pt-4">
          {!canViewStats ? (
            <p className="rounded-lg border bg-muted/20 p-3 text-center text-xs text-muted-foreground">
              Este usuário optou por manter suas estatísticas visíveis apenas para
              amigos aceitos.
            </p>
          ) : (
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold">
                {profile.totals.matchesPlayed}
              </p>
              <p className="text-[11px] text-muted-foreground">Jogos</p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                {profile.totals.wins}
              </p>
              <p className="text-[11px] text-muted-foreground">Vitórias</p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold">
                {profile.totals.goalsOrPoints}
              </p>
              <p className="text-[11px] text-muted-foreground">Gols / Pts</p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                {profile.totals.mvpCount}
              </p>
              <p className="text-[11px] text-muted-foreground">Prêmios MVP</p>
            </div>
            <div className="col-span-2 rounded-lg border bg-muted/20 p-2.5 sm:col-span-1">
              <p className="text-lg font-extrabold text-primary">
                {profile.totals.titlesWon}
              </p>
              <p className="text-[11px] text-muted-foreground">Títulos</p>
            </div>
          </div>
          )}
        </CardContent>
      </Card>

      {/* Formulário de Edição do Próprio Perfil */}
      {isOwnProfile && isEditingProfile && (
        <Card className="border-primary/40">
          <form onSubmit={handleSaveProfile}>
            <CardHeader>
              <CardTitle className="text-base">
                Editar Dados Cadastrais
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="profFullName">Nome Completo *</Label>
                  <Input
                    id="profFullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    minLength={3}
                    maxLength={100}
                    disabled={isSavingProfile}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="profUsername">Nome de Usuário (@) *</Label>
                  <Input
                    id="profUsername"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    minLength={3}
                    maxLength={30}
                    disabled={isSavingProfile}
                  />
                </div>

                <div className="sm:col-span-2">
                  <LocationSelect
                    stateValue={state}
                    cityValue={city}
                    onStateChange={setState}
                    onCityChange={setCity}
                    stateLabel="Estado (UF) *"
                    cityLabel="Município (IBGE) *"
                    disabled={isSavingProfile}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profBio">Biografia Esportiva</Label>
                <textarea
                  id="profBio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={300}
                  disabled={isSavingProfile}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-xs font-bold text-primary">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{fullName.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Label
                    htmlFor="profAvatarUpload"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-accent"
                  >
                    {isUploadingAvatar ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {avatarUrl
                        ? "Alterar Foto de Perfil"
                        : "Enviar Foto de Perfil"}
                    </span>
                  </Label>
                  <input
                    id="profAvatarUpload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadAvatar}
                    disabled={isUploadingAvatar || isSavingProfile}
                    className="sr-only"
                  />

                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      disabled={isUploadingAvatar || isSavingProfile}
                      className="text-xs text-destructive hover:underline"
                    >
                      Remover foto
                    </button>
                  )}
                </div>
              </div>
            </CardContent>
            <CardFooter className="justify-end gap-2 border-t pt-4">
              <Button
                type="submit"
                size="sm"
                disabled={isSavingProfile || isUploadingAvatar}
                className="font-semibold"
              >
                {isSavingProfile ? "Salvando..." : "Salvar Alterações"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Ativação e Credenciamento de Papéis Operacionais */}
      {isOwnProfile && (
        <Card>
          <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">
                  Papéis & Credenciamento na Plataforma
                </CardTitle>
              </div>
              <CardDescription>
                Alterne seu papel ativo ou solicite credenciamento (CPF/CNPJ +
                documento) para organizar campeonatos ou cadastrar arenas.
              </CardDescription>
            </div>

            {(!profile.roles.includes("ORGANIZER") ||
              !profile.roles.includes("VENUE_OWNER")) && (
              <Button
                type="button"
                size="sm"
                variant={showVerificationForm ? "secondary" : "default"}
                onClick={() => setShowVerificationForm((prev) => !prev)}
                className="shrink-0 gap-1.5 text-xs"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {showVerificationForm
                  ? "Fechar Formulário"
                  : "Solicitar Credenciamento"}
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-3">
              {SELF_ASSIGNABLE_ROLES.map((roleKey) => {
                const hasThisRole = profile.roles.includes(roleKey);
                const isPrimary = profile.role === roleKey;
                const isBusy = busyRole === roleKey;
                const hasApprovedVerification = verificationRequests.some(
                  (vr) => vr.type === roleKey && vr.status === "APPROVED"
                );
                const canDirectEnable =
                  roleKey === "PLAYER" || hasThisRole || hasApprovedVerification;
                const canDisable = hasThisRole && profile.roles.length > 1;

                return (
                  <div
                    key={roleKey}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-background/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          {ROLE_LABELS[roleKey]}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {isPrimary
                            ? "Perfil principal ativo"
                            : hasThisRole
                              ? "Perfil ativo na conta"
                              : canDirectEnable
                                ? "Disponível para ativação"
                                : "Requer credenciamento aprovado"}
                        </p>
                      </div>
                      {hasThisRole && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!hasThisRole ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => {
                            if (canDirectEnable) {
                              void handleRoleMutation(roleKey, "ENABLE", true);
                            } else {
                              setVerType(
                                roleKey === "ORGANIZER"
                                  ? VerificationType.ORGANIZER
                                  : VerificationType.VENUE_OWNER
                              );
                              setShowVerificationForm(true);
                            }
                          }}
                          className="w-full gap-1.5 text-xs"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>
                            {canDirectEnable
                              ? "Ativar Perfil"
                              : "Solicitar Credenciamento"}
                          </span>
                        </Button>
                      ) : (
                        <>
                          {!isPrimary && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isBusy}
                              onClick={() =>
                                void handleRoleMutation(
                                  roleKey,
                                  "SET_PRIMARY",
                                  true
                                )
                              }
                              className="flex-1 text-xs"
                            >
                              Tornar Principal
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy || !canDisable}
                            title={
                              canDisable
                                ? "Desativar este perfil"
                                : "Mantenha pelo menos um perfil ativo"
                            }
                            onClick={() =>
                              void handleRoleMutation(roleKey, "DISABLE", false)
                            }
                            className="flex-1 text-xs text-destructive hover:text-destructive disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                            ) : canDisable ? (
                              "Desativar"
                            ) : (
                              "Mínimo 1 ativo"
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {verificationRequests.length > 0 && (
              <div className="space-y-2 border-t pt-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  Histórico de Solicitações de Credenciamento:
                </p>
                {verificationRequests.map((vr) => (
                  <div
                    key={vr.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold">
                        {vr.type === "ORGANIZER"
                          ? "Organizador de Campeonatos"
                          : "Proprietário de Arena"}
                      </span>{" "}
                      • {vr.legalName}
                      {vr.rejectionReason && (
                        <p className="mt-0.5 text-destructive">
                          Motivo: {vr.rejectionReason}
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={
                        vr.status === "APPROVED"
                          ? "default"
                          : vr.status === "REJECTED"
                            ? "destructive"
                            : "secondary"
                      }
                      className="text-[10px]"
                    >
                      {vr.status === "APPROVED"
                        ? "Aprovado"
                        : vr.status === "REJECTED"
                          ? "Rejeitado"
                          : "Em Análise"}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            {/* Verificação de Atleta Federado */}
            <div className="space-y-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Verificação de Atleta Federado
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {profile.isFederated
                      ? `Perfil federado ativo: ${profile.federationName ?? "Federação"} (${profile.federationCode ?? "ID verificado"})`
                      : "Envie sua carteirinha ou registro oficial para receber o selo e a badge exclusiva nos cards de atleta."}
                  </p>
                </div>

                {!profile.isFederated && (
                  <Button
                    type="button"
                    size="sm"
                    variant={showFederationForm ? "secondary" : "outline"}
                    onClick={() => setShowFederationForm((prev) => !prev)}
                    className="gap-1.5 text-xs"
                  >
                    <Award className="h-3.5 w-3.5 text-primary" />
                    {showFederationForm
                      ? "Fechar Formulário"
                      : "Solicitar Verificação de Atleta Federado"}
                  </Button>
                )}
              </div>

              {federationRequests.length > 0 && (
                <div className="space-y-2">
                  {federationRequests.map((fr) => (
                    <div
                      key={fr.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold">
                          {fr.federationName} • ID {fr.federationCode}
                        </span>
                        {fr.sportName ? ` (${fr.sportName})` : ""}
                        {fr.rejectionReason && (
                          <p className="mt-0.5 text-destructive">
                            Motivo: {fr.rejectionReason}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant={
                          fr.status === "APPROVED"
                            ? "default"
                            : fr.status === "REJECTED"
                              ? "destructive"
                              : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {fr.status === "APPROVED"
                          ? "Aprovado"
                          : fr.status === "REJECTED"
                            ? "Recusado"
                            : "Em análise"}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}

              {showFederationForm && !profile.isFederated && (
                <form
                  onSubmit={handleSubmitFederation}
                  className="space-y-3 rounded-lg border border-primary/30 bg-muted/20 p-4"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Entidade / Federação *</Label>
                      <Input
                        placeholder="Ex.: FGFS, CBF, CBV, FPF"
                        value={fedName}
                        onChange={(e) => setFedName(e.target.value)}
                        required
                        disabled={isSubmittingFed}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Número de Registro / ID *
                      </Label>
                      <Input
                        placeholder="Ex.: 123456-TO"
                        value={fedCode}
                        onChange={(e) => setFedCode(e.target.value)}
                        required
                        disabled={isSubmittingFed}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Modalidade Principal</Label>
                      <select
                        value={fedSportId}
                        onChange={(e) => setFedSportId(e.target.value)}
                        disabled={isSubmittingFed}
                        className="flex h-9 w-full rounded-md border border-border bg-input px-3 py-1 text-sm"
                      >
                        <option value="">Geral / Não especificada</option>
                        {allSports.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      Foto da Carteirinha ou Comprovante da Federação (Envio
                      Privado) *
                    </Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Label
                        htmlFor="fedDocUpload"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
                      >
                        {isUploadingFedDoc ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {fedDocPath
                            ? "Carteirinha Anexada (Trocar)"
                            : "Selecionar Imagem (JPG/PNG/WEBP)"}
                        </span>
                      </Label>
                      {fedDocPath && (
                        <Badge variant="outline" className="text-[10px]">
                          Arquivo carregado com segurança
                        </Badge>
                      )}
                      <input
                        id="fedDocUpload"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleUploadFederationDoc}
                        className="sr-only"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        isSubmittingFed || isUploadingFedDoc || !fedDocPath
                      }
                      className="gap-1.5 text-xs"
                    >
                      {isSubmittingFed && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Enviar Solicitação de Federado
                    </Button>
                  </div>
                </form>
              )}
            </div>

            {showVerificationForm && (
              <form
                onSubmit={handleSubmitVerification}
                className="space-y-3 rounded-lg border border-primary/30 bg-muted/20 p-4"
              >
                <p className="text-xs font-bold text-foreground">
                  Formulário de Credenciamento (Análise pela Administração)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Função Solicitada *</Label>
                    <select
                      value={verType}
                      onChange={(e) =>
                        setVerType(e.target.value as VerificationType)
                      }
                      disabled={isSubmittingVer}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    >
                      {!profile.roles.includes("ORGANIZER") && (
                        <option value={VerificationType.ORGANIZER}>
                          Organizador de Campeonatos
                        </option>
                      )}
                      {!profile.roles.includes("VENUE_OWNER") && (
                        <option value={VerificationType.VENUE_OWNER}>
                          Proprietário de Arena / Quadra
                        </option>
                      )}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">
                      Nome Completo / Razão Social *
                    </Label>
                    <Input
                      value={verLegalName}
                      onChange={(e) => setVerLegalName(e.target.value)}
                      required
                      disabled={isSubmittingVer}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">CPF ou CNPJ *</Label>
                    <Input
                      placeholder="Somente números ou formatado"
                      value={verDocument}
                      onChange={(e) => setVerDocument(e.target.value)}
                      required
                      disabled={isSubmittingVer}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Telefone / WhatsApp *</Label>
                    <Input
                      placeholder="(62) 99999-9999"
                      value={verPhone}
                      onChange={(e) => setVerPhone(e.target.value)}
                      required
                      disabled={isSubmittingVer}
                    />
                  </div>
                </div>

                <LocationSelect
                  stateValue={verState}
                  cityValue={verCity}
                  onStateChange={(uf) => {
                    setVerState(uf);
                    setVerCity("");
                  }}
                  onCityChange={setVerCity}
                  disabled={isSubmittingVer}
                />

                <div className="space-y-1">
                  <Label className="text-xs">
                    Endereço Comercial / Referência (Opcional)
                  </Label>
                  <Input
                    value={verAddress}
                    onChange={(e) => setVerAddress(e.target.value)}
                    disabled={isSubmittingVer}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Documento com Foto ou Comprovante da Arena (Envio Privado) *
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Label
                      htmlFor="verDocUpload"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
                    >
                      {isUploadingVerDoc ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {verProofPath
                          ? "Documento Anexado (Trocar)"
                          : "Selecionar Imagem (JPG/PNG/WEBP)"}
                      </span>
                    </Label>
                    {verProofPath && (
                      <Badge variant="outline" className="text-[10px]">
                        Arquivo carregado com segurança
                      </Badge>
                    )}
                    <input
                      id="verDocUpload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadVerificationDoc}
                      className="sr-only"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    Observações / Links de Torneios ou Redes Sociais (Opcional)
                  </Label>
                  <Input
                    value={verNotes}
                    onChange={(e) => setVerNotes(e.target.value)}
                    disabled={isSubmittingVer}
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSubmittingVer || isUploadingVerDoc || !verProofPath}
                    className="gap-1.5 text-xs"
                  >
                    {isSubmittingVer && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Enviar para Aprovação
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* Fichas Técnicas por Modalidade */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Medal className="h-5 w-5 shrink-0 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base">
                Modalidades & Desempenho Técnico
              </CardTitle>
              <CardDescription>
                Estatísticas acumuladas e rating competitivo por esporte.
              </CardDescription>
            </div>
          </div>

          {isOwnProfile && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowSportForm((prev) => !prev)}
              className="w-full shrink-0 gap-1.5 text-xs sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Configurar Modalidade</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {isOwnProfile && showSportForm && (
            <form
              onSubmit={handleSaveSportProfile}
              className="grid gap-3 rounded-lg border bg-muted/20 p-4 sm:grid-cols-4"
            >
              <div className="space-y-1">
                <Label className="text-xs">Modalidade</Label>
                <select
                  value={selectedSportId}
                  onChange={(e) => setSelectedSportId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm"
                >
                  {allSports.map((sport) => (
                    <option key={sport.id} value={sport.id}>
                      {sport.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Posição Principal</Label>
                <Input
                  placeholder="Ex.: Fixo, Atacante, Levantador"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  maxLength={50}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Lado Dominante</Label>
                <select
                  value={dominantSide}
                  onChange={(e) =>
                    setDominantSide(
                      e.target.value as
                        | ""
                        | "Destro"
                        | "Canhoto"
                        | "Ambidestro"
                    )
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm"
                >
                  <option value="">Não informado</option>
                  <option value="Destro">Destro</option>
                  <option value="Canhoto">Canhoto</option>
                  <option value="Ambidestro">Ambidestro</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Nível Técnico</Label>
                <div className="flex gap-2">
                  <select
                    value={skillLevel}
                    onChange={(e) =>
                      setSkillLevel(
                        e.target.value as (typeof SKILL_LEVELS)[number]
                      )
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {SKILL_LABELS[lvl] ?? lvl}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSavingSport}
                    className="h-9 shrink-0"
                  >
                    Salvar
                  </Button>
                </div>
              </div>
            </form>
          )}

          {profile.sportProfiles.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma modalidade configurada ainda.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {profile.sportProfiles.map((sp) => (
                <div
                  key={sp.id}
                  className="space-y-2 rounded-lg border p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{sp.sportName}</span>
                    <Badge variant="secondary" className="font-mono">
                      {sp.ratingPoints} RP
                    </Badge>
                  </div>

                  <p className="text-muted-foreground">
                    Nível: {SKILL_LABELS[sp.skillLevel] ?? sp.skillLevel}
                    {sp.position ? ` • Posição: ${sp.position}` : ""}
                    {sp.dominantSide ? ` • ${sp.dominantSide}` : ""}
                  </p>

                  <div className="flex flex-wrap gap-3 pt-1 font-medium text-foreground">
                    <span>{sp.matchesPlayed} jogos</span>
                    <span>
                      {sp.wins}V / {sp.draws}E / {sp.losses}D
                    </span>
                    <span>{sp.goalsOrPoints} gols/pts</span>
                    <span>{sp.assists} assist.</span>
                    <span>{sp.mvpCount} MVP</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Conquistas (Badges) e Equipes Ativas */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-500" />
              <CardTitle className="text-base">
                Conquistas Desbloqueadas ({profile.badges.length})
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profile.badges.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhuma conquista desbloqueada ainda. Participe de partidas
                oficiais para ganhar badges!
              </p>
            ) : (
              profile.badges.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs"
                >
                  <p className="font-bold text-foreground">{item.badgeName}</p>
                  <p className="text-muted-foreground">
                    {item.badgeDescription}
                  </p>
                  {item.championshipName && (
                    <p className="mt-1 text-[11px] font-medium text-primary">
                      Torneio: {item.championshipName}
                    </p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Equipes Ativas ({profile.teams.length})
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {coachAverageRating !== null && (
              <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
                <div>
                  <p className="font-bold text-foreground">
                    Nota como Técnico ({coachedTeams.length}{" "}
                    {coachedTeams.length === 1 ? "equipe" : "equipes"})
                  </p>
                  <p className="text-muted-foreground">
                    Média oficial de rating das equipes treinadas
                  </p>
                </div>
                <Badge className="font-mono">{coachAverageRating} RP</Badge>
              </div>
            )}

            {profile.teams.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Este atleta não está vinculado a nenhuma equipe ativa.
              </p>
            ) : (
              profile.teams.map((tm) => (
                <Link
                  key={tm.id}
                  href={`/teams/${tm.teamId}`}
                  className="flex items-center justify-between rounded-lg border p-3 text-xs transition-colors hover:bg-accent/40"
                >
                  <div>
                    <p className="font-bold text-foreground">{tm.teamName}</p>
                    <p className="text-muted-foreground">
                      {tm.sportName} •{" "}
                      {TEAM_MEMBER_ROLE_LABELS[tm.role] ?? tm.role}
                      {tm.role === "COACH"
                        ? ` • Nota equipe: ${tm.teamRatingPoints} RP`
                        : ""}
                    </p>
                  </div>
                  {tm.jerseyNumber !== null && (
                    <Badge variant="outline" className="font-mono">
                      #{tm.jerseyNumber}
                    </Badge>
                  )}
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Últimas Partidas Disputadas */}
      {profile.recentMatches.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Últimas Partidas Oficiais
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profile.recentMatches.map((rm) => (
              <Link
                key={rm.id}
                href={`/matches/${rm.matchId}`}
                className="flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs transition-colors hover:bg-accent/40 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-bold text-foreground">
                    {rm.homeTeamName} {rm.homeScore ?? "-"} x{" "}
                    {rm.awayScore ?? "-"} {rm.awayTeamName}
                  </p>
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    <span>
                      {rm.sportName} •{" "}
                      {new Intl.DateTimeFormat("pt-BR").format(
                        new Date(rm.scheduledAt)
                      )}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">
                    {rm.goalsOrPoints} gols/pts • {rm.assists} assist.
                  </Badge>
                  {rm.isMvp && (
                    <Badge className="bg-amber-500 text-amber-950 hover:bg-amber-500">
                      MVP
                    </Badge>
                  )}
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {(profile.roles.includes("ORGANIZER") ||
        organizerReviews.length > 0) && (
        <EntityReviewsSection
          title="Reputação e Avaliações como Organizador"
          targetType="ORGANIZER"
          targetUserId={profile.id}
          ratingAvg={profile.organizerRatingAvg ?? 0}
          ratingCount={profile.organizerRatingCount ?? organizerReviews.length}
          reviews={organizerReviews}
          canReview={!isOwnProfile}
          initialMyRating={myOrganizerReview?.rating}
          initialMyComment={myOrganizerReview?.comment}
        />
      )}
    </div>
  );
}