"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Crown,
  Edit3,
  GraduationCap,
  ImagePlus,
  Loader2,
  LogOut,
  MapPin,
  Shield,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  acceptFriendlyChallengeAction,
  cancelOrDeclineChallengeAction,
  createFriendlyChallengeAction,
} from "@/actions/friendly.actions";
import {
  deleteTeamAction,
  inviteTeamMemberAction,
  leaveTeamAction,
  respondTeamMembershipAction,
  updateTeamAction,
  updateTeamMemberAction,
} from "@/actions/team.actions";
import { LocationSelect } from "@/components/shared/location-select";
import { TeamTacticalBoard } from "@/components/shared/team-tactical-board";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ScoringType } from "@/generated/prisma/enums";
import { uploadPublicImage } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type {
  AthleteCardTier,
  AthleteSubAttribute,
} from "@/services/overall.service";
import type { BRAZILIAN_STATES } from "@/validations/profile.schema";

export type TeamSkillLevel =
  | "BEGINNER"
  | "INTERMEDIATE"
  | "ADVANCED"
  | "COMPETITIVE";

export interface TeamMemberItem {
  id: string;
  userId: string;
  role: string;
  position: string | null;
  dominantSide: string | null;
  jerseyNumber: number | null;
  isStarter: boolean;
  lineupSlot: number | null;
  joinedAt: string;
  overall: number;
  tier: AthleteCardTier;
  attributes: AthleteSubAttribute[];
  sportStats: {
    matchesPlayed: number;
    wins: number;
    draws: number;
    goalsOrPoints: number;
    assists: number;
    savesOrBlocks: number;
    mvpCount: number;
    titlesWon: number;
    ratingPoints: number;
  };
  user: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
    isFederated: boolean;
    federationName: string | null;
    federationCode: string | null;
  };
}

export interface TeamPendingInviteItem {
  id: string;
  status: string;
  position: string | null;
  createdAt: string;
  invitedUser: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
  };
}

export interface TeamMatchItem {
  id: string;
  type: string;
  status: string;
  scheduledAt: string | null;
  homeScore: number | null;
  awayScore: number | null;
  notes: string | null;
  homeTeam: {
    id: string;
    name: string;
    logoUrl: string | null;
  } | null;
  awayTeam: {
    id: string;
    name: string;
    logoUrl: string | null;
  } | null;
  venue: {
    id: string;
    name: string;
  } | null;
  championship: {
    id: string;
    name: string;
  } | null;
}

export interface TeamFriendlyChallengeItem {
  id: string;
  status: string;
  proposedDate: string;
  city: string;
  state: string;
  skillLevel: TeamSkillLevel;
  notes: string | null;
  challengerTeam: {
    id: string;
    name: string;
    logoUrl: string | null;
    skillLevel: TeamSkillLevel;
    ratingPoints: number;
  };
  challengedTeam: {
    id: string;
    name: string;
    logoUrl: string | null;
    skillLevel: TeamSkillLevel;
    ratingPoints: number;
  } | null;
  proposedVenue: {
    id: string;
    name: string;
    neighborhood: string | null;
  } | null;
}

export interface ViewerEligibleTeamOption {
  id: string;
  name: string;
  city: string;
  state: string;
  skillLevel: TeamSkillLevel;
}

export interface LocalVenueOption {
  id: string;
  name: string;
  neighborhood: string | null;
}

export interface TeamDetailData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  city: string;
  state: string;
  skillLevel: TeamSkillLevel;
  ratingPoints: number;
  isUniversityAthletic: boolean;
  universityName: string | null;
  formation: string | null;
  sport: {
    id: string;
    name: string;
    slug: string;
    teamSizeMin: number;
    scoringType: ScoringType;
  };
  members: TeamMemberItem[];
  pendingInvites: TeamPendingInviteItem[];
  matches: TeamMatchItem[];
  friendlyChallenges: TeamFriendlyChallengeItem[];
}

interface TeamDetailClientProps {
  team: TeamDetailData;
  currentUserId: string;
  isCaptain: boolean;
  canManageLineup: boolean;
  isMember: boolean;
  viewerPendingMembershipId: string | null;
  viewerEligibleTeams: ViewerEligibleTeamOption[];
  localVenues: LocalVenueOption[];
}

const SKILL_LEVEL_LABELS: Record<TeamSkillLevel, string> = {
  BEGINNER: "Iniciante",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo / Atlética",
};

const MATCH_STATUS_LABELS: Record<string, string> = {
  PENDING_APPROVAL: "Aguardando Aceite",
  SCHEDULED: "Agendada",
  IN_PROGRESS: "Em Andamento",
  FINISHED: "Finalizada",
  CANCELLED: "Cancelada",
  REJECTED: "Recusada",
};

function formatMatchDate(isoDate: string | null): string {
  if (!isoDate) return "Data a combinar";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "Data a combinar";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function getDefaultProposedDateTime(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(20, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(
    tomorrow.getDate()
  )}T${pad(tomorrow.getHours())}:${pad(tomorrow.getMinutes())}`;
}

export function TeamDetailClient({
  team,
  currentUserId,
  isCaptain,
  canManageLineup,
  isMember,
  viewerPendingMembershipId,
  viewerEligibleTeams,
  localVenues,
}: TeamDetailClientProps) {
  const router = useRouter();

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Estado de convite de jogador (Capitão/Co-Capitão)
  const [inviteTarget, setInviteTarget] = useState("");
  const [invitePosition, setInvitePosition] = useState("");
  const [inviteRole, setInviteRole] = useState<
    "MEMBER" | "CO_CAPTAIN" | "COACH"
  >("MEMBER");
  const [isInviting, setIsInviting] = useState(false);

  // Estado de edição de membro do elenco
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberEditRole, setMemberEditRole] = useState<
    "CAPTAIN" | "CO_CAPTAIN" | "COACH" | "MEMBER"
  >("MEMBER");
  const [memberEditPosition, setMemberEditPosition] = useState("");
  const [memberEditJersey, setMemberEditJersey] = useState("");
  const [isUpdatingMember, setIsUpdatingMember] = useState(false);

  // Estado de exclusão da equipe
  const [isDeletingTeam, setIsDeletingTeam] = useState(false);

  // Estado de resposta ao convite recebido (Atleta convidado)
  const [isRespondingInvite, setIsRespondingInvite] = useState(false);

  // Estado de remoção de membro ou saída voluntária
  const [removingMembershipId, setRemovingMembershipId] = useState<
    string | null
  >(null);
  const [isLeavingTeam, setIsLeavingTeam] = useState(false);

  // Estado de edição da equipe (Capitão / Co-Capitão)
  const [editTeamOpen, setEditTeamOpen] = useState(false);
  const [editName, setEditName] = useState(team.name);
  const [editCity, setEditCity] = useState(team.city);
  const [editState, setEditState] = useState(team.state);
  const [editSkillLevel, setEditSkillLevel] = useState<TeamSkillLevel>(
    team.skillLevel
  );
  const [editDescription, setEditDescription] = useState(
    team.description ?? ""
  );
  const [editLogoUrl, setEditLogoUrl] = useState<string | null>(team.logoUrl);
  const [editIsUniversityAthletic, setEditIsUniversityAthletic] = useState(
    team.isUniversityAthletic
  );
  const [editUniversityName, setEditUniversityName] = useState(
    team.universityName ?? ""
  );
  const [isUploadingEditLogo, setIsUploadingEditLogo] = useState(false);
  const [isSavingTeam, setIsSavingTeam] = useState(false);

  // Estado de desafio de amistoso (Capitão visitante)
  const [challengeFormOpen, setChallengeFormOpen] = useState(false);
  const [challengerTeamId, setChallengerTeamId] = useState<string>(
    viewerEligibleTeams[0]?.id ?? ""
  );
  const [proposedDateTime, setProposedDateTime] = useState<string>(
    getDefaultProposedDateTime
  );
  const [proposedVenueId, setProposedVenueId] = useState<string>("");
  const [challengeCity, setChallengeCity] = useState<string>(team.city);
  const [challengeState, setChallengeState] = useState<string>(team.state);
  const [challengeSkillLevel, setChallengeSkillLevel] =
    useState<TeamSkillLevel>(
      viewerEligibleTeams[0]?.skillLevel ?? team.skillLevel
    );
  const [challengeNotes, setChallengeNotes] = useState("");
  const [isSendingChallenge, setIsSendingChallenge] = useState(false);

  // Estado de resposta/cancelamento de desafios existentes
  const [processingChallengeId, setProcessingChallengeId] = useState<
    string | null
  >(null);
  const [acceptOpenWithTeamId, setAcceptOpenWithTeamId] = useState<string>(
    viewerEligibleTeams[0]?.id ?? ""
  );

  const isPrimaryCaptain = team.members.some(
    (m) => m.userId === currentUserId && m.role === "CAPTAIN"
  );

  const canChallengeThisTeam = !isMember && viewerEligibleTeams.length > 0;

  async function handleInvitePlayer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    const cleanedTarget = inviteTarget.trim().replace(/^@+/, "");
    if (!cleanedTarget) return;

    setIsInviting(true);
    try {
      const result = await inviteTeamMemberAction({
        teamId: team.id,
        targetUsernameOrEmail: cleanedTarget,
        role: inviteRole,
        position: invitePosition.trim() || null,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setInviteTarget("");
      setInvitePosition("");
      setInviteRole("MEMBER");
      setFeedbackSuccess(`Convite enviado com sucesso para ${cleanedTarget}.`);
      router.refresh();
    } finally {
      setIsInviting(false);
    }
  }

  async function handleRespondViewerInvite(decision: "ACCEPT" | "DECLINE") {
    if (!viewerPendingMembershipId) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsRespondingInvite(true);

    try {
      const result = await respondTeamMembershipAction({
        membershipId: viewerPendingMembershipId,
        decision,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        decision === "ACCEPT"
          ? `Você agora faz parte do elenco de ${team.name}!`
          : "Convite recusado."
      );
      router.refresh();
    } finally {
      setIsRespondingInvite(false);
    }
  }

  async function handleRemoveMember(membershipId: string, memberName: string) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setRemovingMembershipId(membershipId);

    try {
      const result = await updateTeamMemberAction({
        membershipId,
        removeMember: true,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(`${memberName} foi removido do elenco.`);
      router.refresh();
    } finally {
      setRemovingMembershipId(null);
    }
  }

  async function handleLeaveTeam() {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsLeavingTeam(true);

    try {
      const result = await leaveTeamAction(team.id);

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(`Você saiu da equipe ${team.name}.`);
      router.refresh();
    } finally {
      setIsLeavingTeam(false);
    }
  }

  async function handleEditLogoUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setFeedbackError(null);
    setIsUploadingEditLogo(true);
    try {
      const uploaded = await uploadPublicImage({
        bucket: "team-logos",
        folder: currentUserId,
        file,
      });
      setEditLogoUrl(uploaded.publicUrl);
    } catch (error) {
      setFeedbackError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar o escudo da equipe."
      );
    } finally {
      setIsUploadingEditLogo(false);
    }
  }

  async function handleSaveTeamEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsSavingTeam(true);

    try {
      const result = await updateTeamAction({
        teamId: team.id,
        name: editName,
        city: editCity,
        state: editState as (typeof BRAZILIAN_STATES)[number],
        skillLevel: editSkillLevel,
        description: editDescription.trim() || null,
        logoUrl: editLogoUrl,
        isUniversityAthletic: editIsUniversityAthletic,
        universityName: editIsUniversityAthletic
          ? editUniversityName.trim() || null
          : null,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setEditTeamOpen(false);
      setFeedbackSuccess("Dados da equipe atualizados com sucesso!");
      router.refresh();
    } finally {
      setIsSavingTeam(false);
    }
  }

  function startEditingMember(member: TeamMemberItem) {
    setEditingMemberId(member.id);
    setMemberEditRole(
      (member.role as "CAPTAIN" | "CO_CAPTAIN" | "COACH" | "MEMBER") ||
        "MEMBER"
    );
    setMemberEditPosition(member.position ?? "");
    setMemberEditJersey(
      typeof member.jerseyNumber === "number" ? String(member.jerseyNumber) : ""
    );
  }

  async function handleSaveMemberEdit(membershipId: string) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsUpdatingMember(true);

    try {
      const parsedJersey = memberEditJersey.trim()
        ? Number.parseInt(memberEditJersey.trim(), 10)
        : null;

      if (
        parsedJersey !== null &&
        (Number.isNaN(parsedJersey) || parsedJersey < 0 || parsedJersey > 999)
      ) {
        setFeedbackError("Informe um número de camisa válido entre 0 e 999.");
        return;
      }

      const result = await updateTeamMemberAction({
        membershipId,
        role: memberEditRole,
        position: memberEditPosition.trim() || null,
        jerseyNumber: parsedJersey,
        removeMember: false,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setEditingMemberId(null);
      setFeedbackSuccess("Dados do integrante atualizados!");
      router.refresh();
    } finally {
      setIsUpdatingMember(false);
    }
  }

  async function handleDeleteTeam() {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Tem certeza que deseja excluir definitivamente a equipe "${team.name}"? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }

    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsDeletingTeam(true);

    try {
      const result = await deleteTeamAction({ teamId: team.id });
      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      router.push("/teams");
      router.refresh();
    } finally {
      setIsDeletingTeam(false);
    }
  }

  async function handleSendFriendlyChallenge(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    if (!challengerTeamId) {
      setFeedbackError("Selecione qual das suas equipes enviará o desafio.");
      return;
    }

    const parsedDate = new Date(proposedDateTime);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
      setFeedbackError("Informe uma data e horário futuros para o amistoso.");
      return;
    }

    setIsSendingChallenge(true);
    try {
      const result = await createFriendlyChallengeAction({
        challengerTeamId,
        challengedTeamId: team.id,
        proposedVenueId: proposedVenueId || null,
        city: challengeCity,
        state: challengeState as Parameters<
          typeof createFriendlyChallengeAction
        >[0]["state"],
        proposedDate: parsedDate,
        skillLevel: challengeSkillLevel,
        notes: challengeNotes.trim() || null,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setChallengeFormOpen(false);
      setChallengeNotes("");
      setFeedbackSuccess(
        `Desafio de amistoso enviado para ${team.name}! Aguarde o aceite do capitão adversário.`
      );
      router.refresh();
    } finally {
      setIsSendingChallenge(false);
    }
  }

  async function handleAcceptChallenge(
    challengeId: string,
    acceptingTeamId: string
  ) {
    if (!acceptingTeamId) {
      setFeedbackError("Selecione uma equipe elegível para aceitar o desafio.");
      return;
    }

    setFeedbackError(null);
    setFeedbackSuccess(null);
    setProcessingChallengeId(challengeId);

    try {
      const result = await acceptFriendlyChallengeAction({
        challengeId,
        acceptingTeamId,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        "Amistoso confirmado! A partida já está agendada na lista de jogos."
      );
      router.refresh();
    } finally {
      setProcessingChallengeId(null);
    }
  }

  async function handleCancelOrDeclineChallenge(
    challengeId: string,
    action: "CANCEL" | "DECLINE"
  ) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setProcessingChallengeId(challengeId);

    try {
      const result = await cancelOrDeclineChallengeAction({
        challengeId,
        action,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        action === "CANCEL"
          ? "Proposta de amistoso cancelada."
          : "Convite de amistoso recusado."
      );
      router.refresh();
    } finally {
      setProcessingChallengeId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          href="/teams"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 text-muted-foreground"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Times</span>
        </Link>
      </div>

      {/* Alertas Globais */}
      {feedbackError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedbackError}</span>
        </div>
      )}

      {feedbackSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedbackSuccess}</span>
        </div>
      )}

      {/* Banner de Convite Pendente para o Usuário Logado */}
      {viewerPendingMembershipId && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="flex flex-col justify-between gap-4 pt-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                Você foi convidado para integrar {team.name}!
              </p>
              <p className="text-xs text-muted-foreground">
                Aceite o convite para entrar oficialmente no elenco e disputar
                amistosos e campeonatos pela equipe.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => handleRespondViewerInvite("ACCEPT")}
                disabled={isRespondingInvite}
                className="gap-1.5 font-semibold"
              >
                {isRespondingInvite ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Aceitar Convite</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleRespondViewerInvite("DECLINE")}
                disabled={isRespondingInvite}
                className="gap-1.5"
              >
                <X className="h-3.5 w-3.5" />
                <span>Recusar</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Cabeçalho Principal da Equipe */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted text-lg font-bold text-primary sm:h-20 sm:w-20">
              {team.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={team.logoUrl}
                  alt={`Escudo ${team.name}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{team.name.slice(0, 2).toUpperCase()}</span>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-2xl font-bold tracking-tight">
                  {team.name}
                </CardTitle>
                {isCaptain && (
                  <Badge className="gap-1">
                    <Crown className="h-3 w-3" />
                    <span>Gestão do Elenco</span>
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  {team.city}/{team.state}
                </span>
                <span>•</span>
                <Badge variant="secondary">{team.sport.name}</Badge>
                <Badge variant="outline">
                  {SKILL_LEVEL_LABELS[team.skillLevel]}
                </Badge>
                <Badge variant="secondary" className="gap-1">
                  <Trophy className="h-3 w-3 text-amber-500" />
                  <span>{team.ratingPoints} pts</span>
                </Badge>
                {team.isUniversityAthletic && (
                  <Badge variant="outline" className="gap-1">
                    <GraduationCap className="h-3 w-3 text-primary" />
                    <span>
                      {team.universityName
                        ? `Atlética • ${team.universityName}`
                        : "Atlética Universitária"}
                    </span>
                  </Badge>
                )}
              </div>

              {team.description && (
                <p className="max-w-2xl text-sm text-muted-foreground">
                  {team.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            {canChallengeThisTeam && (
              <Button
                type="button"
                onClick={() => setChallengeFormOpen((prev) => !prev)}
                className="gap-1.5 font-semibold"
              >
                <Swords className="h-4 w-4" />
                <span>
                  {challengeFormOpen
                    ? "Fechar Desafio"
                    : "Desafiar para Amistoso"}
                </span>
              </Button>
            )}

            {isCaptain && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant={editTeamOpen ? "secondary" : "outline"}
                  onClick={() => setEditTeamOpen((prev) => !prev)}
                  className="gap-1.5 font-semibold"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>{editTeamOpen ? "Fechar Edição" : "Editar Equipe"}</span>
                </Button>
                <Link
                  href="/championships"
                  className={cn(
                    buttonVariants({ variant: "default" }),
                    "gap-1.5 font-semibold"
                  )}
                >
                  <Trophy className="h-4 w-4" />
                  <span>Inscrever em Torneio</span>
                </Link>
              </>
            )}

            {isMember && !isPrimaryCaptain && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleLeaveTeam}
                disabled={isLeavingTeam}
                className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                {isLeavingTeam ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                <span>Sair da Equipe</span>
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Formulário de Edição da Equipe (Capitão / Co-Capitão) */}
      {isCaptain && editTeamOpen && (
        <Card className="border-primary/40 shadow-md">
          <form onSubmit={handleSaveTeamEdit}>
            <CardHeader>
              <CardTitle className="text-lg">
                Editar Informações da Equipe
              </CardTitle>
              <CardDescription>
                Atualize o escudo, sede (IBGE), nível competitivo e descrição de{" "}
                {team.name}.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted text-xs font-bold text-primary">
                  {editLogoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={editLogoUrl}
                      alt={editName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{editName.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Label
                    htmlFor="editTeamLogoUpload"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-accent"
                  >
                    {isUploadingEditLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {editLogoUrl ? "Alterar Escudo" : "Enviar Escudo"}
                    </span>
                  </Label>
                  <input
                    id="editTeamLogoUpload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleEditLogoUpload}
                    disabled={isUploadingEditLogo || isSavingTeam}
                    className="sr-only"
                  />
                  {editLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditLogoUrl(null)}
                      disabled={isUploadingEditLogo || isSavingTeam}
                      className="text-xs text-destructive hover:underline"
                    >
                      Remover escudo
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="editTeamName">Nome da Equipe *</Label>
                  <Input
                    id="editTeamName"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    minLength={3}
                    maxLength={80}
                    disabled={isSavingTeam}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="editTeamSkillLevel">
                    Nível Competitivo *
                  </Label>
                  <select
                    id="editTeamSkillLevel"
                    value={editSkillLevel}
                    onChange={(e) =>
                      setEditSkillLevel(e.target.value as TeamSkillLevel)
                    }
                    disabled={isSavingTeam}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="BEGINNER">Iniciante</option>
                    <option value="INTERMEDIATE">Intermediário</option>
                    <option value="ADVANCED">Avançado</option>
                    <option value="COMPETITIVE">Competitivo / Atlética</option>
                  </select>
                </div>
              </div>

              <LocationSelect
                stateValue={editState}
                cityValue={editCity}
                onStateChange={setEditState}
                onCityChange={setEditCity}
                stateLabel="Estado Sede (UF) *"
                cityLabel="Município Sede (IBGE) *"
                disabled={isSavingTeam}
              />

              <div className="space-y-1.5">
                <Label htmlFor="editTeamDescription">Descrição</Label>
                <textarea
                  id="editTeamDescription"
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  maxLength={500}
                  disabled={isSavingTeam}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={editIsUniversityAthletic}
                    onChange={(e) =>
                      setEditIsUniversityAthletic(e.target.checked)
                    }
                    disabled={isSavingTeam}
                  />
                  <span>Equipe é uma Atlética Universitária</span>
                </label>

                {editIsUniversityAthletic && (
                  <Input
                    placeholder="Nome da universidade ou faculdade"
                    value={editUniversityName}
                    onChange={(e) => setEditUniversityName(e.target.value)}
                    maxLength={120}
                    disabled={isSavingTeam}
                    className="h-8 text-xs"
                  />
                )}
              </div>
            </CardContent>

            <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              {isPrimaryCaptain ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={handleDeleteTeam}
                  disabled={isDeletingTeam || isSavingTeam}
                  className="gap-1.5"
                >
                  {isDeletingTeam ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>Excluir Equipe</span>
                </Button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditTeamOpen(false)}
                  disabled={isSavingTeam}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSavingTeam || isUploadingEditLogo}
                  className="font-semibold"
                >
                  {isSavingTeam ? "Salvando..." : "Salvar Alterações"}
                </Button>
              </div>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Formulário de Desafio de Amistoso (Capitão Visitante) */}
      {canChallengeThisTeam && challengeFormOpen && (
        <Card className="border-primary/40 shadow-md">
          <form onSubmit={handleSendFriendlyChallenge}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Swords className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">
                  Propor Amistoso contra {team.name}
                </CardTitle>
              </div>
              <CardDescription>
                Envie um convite oficial de partida amistosa de{" "}
                <strong>{team.sport.name}</strong> em {team.city}/{team.state}.
              </CardDescription>
            </CardHeader>

            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="challengerTeamId">Sua Equipe *</Label>
                <select
                  id="challengerTeamId"
                  value={challengerTeamId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setChallengerTeamId(nextId);
                    const found = viewerEligibleTeams.find(
                      (t) => t.id === nextId
                    );
                    if (found) {
                      setChallengeSkillLevel(found.skillLevel);
                    }
                  }}
                  disabled={isSendingChallenge}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {viewerEligibleTeams.map((myTeam) => (
                    <option key={myTeam.id} value={myTeam.id}>
                      {myTeam.name} ({myTeam.city}/{myTeam.state})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proposedDateTime">Data e Horário *</Label>
                <Input
                  id="proposedDateTime"
                  type="datetime-local"
                  value={proposedDateTime}
                  onChange={(e) => setProposedDateTime(e.target.value)}
                  required
                  disabled={isSendingChallenge}
                  className="h-9 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proposedVenueId">
                  Arena / Quadra Sugerida (Opcional)
                </Label>
                <select
                  id="proposedVenueId"
                  value={proposedVenueId}
                  onChange={(e) => setProposedVenueId(e.target.value)}
                  disabled={isSendingChallenge}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">A combinar entre os capitães</option>
                  {localVenues.map((venue) => (
                    <option key={venue.id} value={venue.id}>
                      {venue.name}
                      {venue.neighborhood ? ` (${venue.neighborhood})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="challengeSkillLevel">Nível do Confronto</Label>
                <select
                  id="challengeSkillLevel"
                  value={challengeSkillLevel}
                  onChange={(e) =>
                    setChallengeSkillLevel(e.target.value as TeamSkillLevel)
                  }
                  disabled={isSendingChallenge}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="BEGINNER">Iniciante</option>
                  <option value="INTERMEDIATE">Intermediário</option>
                  <option value="ADVANCED">Avançado</option>
                  <option value="COMPETITIVE">Competitivo / Atlética</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <LocationSelect
                  stateValue={challengeState}
                  cityValue={challengeCity}
                  onStateChange={setChallengeState}
                  onCityChange={setChallengeCity}
                  stateLabel="Estado da Partida (UF) *"
                  cityLabel="Município da Partida (IBGE) *"
                  disabled={isSendingChallenge}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="challengeNotes">
                  Observações para o Capitão (Opcional)
                </Label>
                <textarea
                  id="challengeNotes"
                  rows={2}
                  placeholder="Ex.: Divisão 50/50 do valor da quadra, uniforme principal azul..."
                  value={challengeNotes}
                  onChange={(e) => setChallengeNotes(e.target.value)}
                  maxLength={500}
                  disabled={isSendingChallenge}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
            </CardContent>

            <CardFooter className="justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setChallengeFormOpen(false)}
                disabled={isSendingChallenge}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isSendingChallenge || !challengerTeamId}
                className="gap-1.5 font-semibold"
              >
                {isSendingChallenge ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Enviando Desafio...</span>
                  </>
                ) : (
                  <>
                    <Swords className="h-4 w-4" />
                    <span>Enviar Desafio</span>
                  </>
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Caixa de Desafios de Amistoso Pendentes / Abertos */}
      {team.friendlyChallenges.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/[0.03]">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Swords className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <CardTitle className="text-lg">
                Desafios de Amistoso ({team.friendlyChallenges.length})
              </CardTitle>
            </div>
            <CardDescription>
              Propostas de amistosos aguardando resposta ou disponíveis para
              aceite imediato.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            {team.friendlyChallenges.map((challenge) => {
              const isIncomingForThisTeam =
                challenge.status === "PENDING_ACCEPTANCE" &&
                challenge.challengedTeam?.id === team.id;

              const isOutgoingFromThisTeam =
                challenge.challengerTeam.id === team.id;

              const isOpenChallengeByThisTeam =
                challenge.status === "OPEN" &&
                challenge.challengerTeam.id === team.id;

              const isBusy = processingChallengeId === challenge.id;

              return (
                <div
                  key={challenge.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border bg-background p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          challenge.status === "OPEN" ? "secondary" : "default"
                        }
                        className="text-[10px]"
                      >
                        {challenge.status === "OPEN"
                          ? "Desafio Aberto no Mural"
                          : "Convite Direto"}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {SKILL_LEVEL_LABELS[challenge.skillLevel]}
                      </Badge>
                    </div>

                    <p className="text-sm font-bold text-foreground">
                      <Link
                        href={`/teams/${challenge.challengerTeam.id}`}
                        className="hover:underline"
                      >
                        {challenge.challengerTeam.name}
                      </Link>{" "}
                      <span className="font-normal text-muted-foreground">
                        vs
                      </span>{" "}
                      {challenge.challengedTeam ? (
                        <Link
                          href={`/teams/${challenge.challengedTeam.id}`}
                          className="hover:underline"
                        >
                          {challenge.challengedTeam.name}
                        </Link>
                      ) : (
                        <span className="text-primary">Adversário em aberto</span>
                      )}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-primary" />
                        {formatMatchDate(challenge.proposedDate)}
                      </span>
                      {challenge.proposedVenue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-primary" />
                          {challenge.proposedVenue.name}
                        </span>
                      )}
                    </div>

                    {challenge.notes && (
                      <p className="pt-0.5 text-muted-foreground">
                        “{challenge.notes}”
                      </p>
                    )}
                  </div>

                  {/* Ações para Capitães desta Equipe */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {isCaptain && isIncomingForThisTeam && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            handleAcceptChallenge(challenge.id, team.id)
                          }
                          className="gap-1.5 font-semibold"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Aceitar Amistoso</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() =>
                            handleCancelOrDeclineChallenge(
                              challenge.id,
                              "DECLINE"
                            )
                          }
                          className="gap-1.5"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Recusar</span>
                        </Button>
                      </>
                    )}

                    {isCaptain && isOutgoingFromThisTeam && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                          handleCancelOrDeclineChallenge(challenge.id, "CANCEL")
                        }
                        className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <X className="h-3.5 w-3.5" />
                        )}
                        <span>Cancelar Proposta</span>
                      </Button>
                    )}

                    {/* Ação para Capitão Visitante aceitar um Desafio Aberto */}
                    {canChallengeThisTeam && isOpenChallengeByThisTeam && (
                      <div className="flex flex-wrap items-center gap-2">
                        {viewerEligibleTeams.length > 1 && (
                          <select
                            aria-label="Equipe para aceitar desafio"
                            value={acceptOpenWithTeamId}
                            onChange={(e) =>
                              setAcceptOpenWithTeamId(e.target.value)
                            }
                            disabled={isBusy}
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          >
                            {viewerEligibleTeams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy || !acceptOpenWithTeamId}
                          onClick={() =>
                            handleAcceptChallenge(
                              challenge.id,
                              acceptOpenWithTeamId
                            )
                          }
                          className="gap-1.5 font-semibold"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Swords className="h-3.5 w-3.5" />
                          )}
                          <span>Aceitar Desafio Aberto</span>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="tactical" className="space-y-6">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="tactical" className="gap-1.5 text-xs font-semibold">
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span>Escalação &amp; Cards</span>
          </TabsTrigger>
          <TabsTrigger value="roster" className="gap-1.5 text-xs font-semibold">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>Elenco &amp; Partidas ({team.members.length})</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tactical" className="mt-0">
          <TeamTacticalBoard
            teamId={team.id}
            teamName={team.name}
            teamLogoUrl={team.logoUrl}
            sportSlug={team.sport.slug}
            sportName={team.sport.name}
            teamSizeMin={team.sport.teamSizeMin}
            scoringType={team.sport.scoringType}
            initialFormation={team.formation}
            canManageLineup={canManageLineup}
            members={team.members.map((m) => ({
              id: m.id,
              userId: m.userId,
              fullName: m.user.fullName,
              username: m.user.username,
              avatarUrl: m.user.avatarUrl,
              position: m.position,
              dominantSide: m.dominantSide,
              jerseyNumber: m.jerseyNumber,
              role: m.role,
              isStarter: m.isStarter,
              lineupSlot: m.lineupSlot,
              isFederated: m.user.isFederated,
              federationName: m.user.federationName,
              federationCode: m.user.federationCode,
              overall: m.overall,
              tier: m.tier,
              attributes: m.attributes,
              sportStats: m.sportStats,
            }))}
          />
        </TabsContent>

        <TabsContent value="roster" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
        {/* Coluna Esquerda (2/3): Elenco e Convites */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">
                    Elenco Oficial ({team.members.length})
                  </CardTitle>
                </div>
              </div>
              <CardDescription>
                Atletas registrados e aptos a atuar pela equipe.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              {team.members.map((member) => {
                const memberIsCaptain = member.role === "CAPTAIN";
                const memberIsCoCaptain = member.role === "CO_CAPTAIN";
                const memberIsCoach = member.role === "COACH";
                const canRemoveThisMember =
                  isCaptain &&
                  !memberIsCaptain &&
                  member.userId !== currentUserId;
                const isEditingThisMember = editingMemberId === member.id;

                return (
                  <div
                    key={member.id}
                    className="space-y-3 rounded-lg border bg-background p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-xs font-bold text-primary">
                          {member.user.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={member.user.avatarUrl}
                              alt={member.user.fullName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>
                              {member.user.fullName.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/profile/${member.user.id}`}
                              className="truncate text-sm font-semibold hover:underline"
                            >
                              {member.user.fullName}
                            </Link>
                            {memberIsCaptain && (
                              <Badge variant="default" className="gap-1 text-[10px]">
                                <Crown className="h-2.5 w-2.5" />
                                <span>Capitão</span>
                              </Badge>
                            )}
                            {memberIsCoCaptain && (
                              <Badge variant="secondary" className="text-[10px]">
                                Sub-Capitão
                              </Badge>
                            )}
                            {memberIsCoach && (
                              <Badge variant="outline" className="text-[10px] border-primary/50 text-primary">
                                Técnico
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            @{member.user.username}
                            {member.position ? ` • ${member.position}` : ""}
                            {typeof member.jerseyNumber === "number"
                              ? ` • #${member.jerseyNumber}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {isCaptain && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              isEditingThisMember
                                ? setEditingMemberId(null)
                                : startEditingMember(member)
                            }
                            title="Editar função, posição ou camisa"
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                        )}

                        {canRemoveThisMember && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              handleRemoveMember(member.id, member.user.fullName)
                            }
                            disabled={removingMembershipId === member.id}
                            title="Remover integrante do elenco"
                            className="text-muted-foreground hover:text-destructive"
                          >
                            {removingMembershipId === member.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>

                    {isCaptain && isEditingThisMember && (
                      <div className="grid gap-2 border-t pt-3 sm:grid-cols-4">
                        <select
                          aria-label="Função"
                          value={memberEditRole}
                          onChange={(e) =>
                            setMemberEditRole(
                              e.target.value as
                                | "CAPTAIN"
                                | "CO_CAPTAIN"
                                | "COACH"
                                | "MEMBER"
                            )
                          }
                          disabled={isUpdatingMember || memberIsCaptain}
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                          <option value="MEMBER">Atleta</option>
                          <option value="CO_CAPTAIN">Sub-Capitão</option>
                          <option value="COACH">Técnico</option>
                          {isPrimaryCaptain && (
                            <option value="CAPTAIN">
                              Capitão (Transferir)
                            </option>
                          )}
                        </select>

                        <Input
                          placeholder="Posição"
                          value={memberEditPosition}
                          onChange={(e) =>
                            setMemberEditPosition(e.target.value)
                          }
                          maxLength={50}
                          disabled={isUpdatingMember}
                          className="h-8 text-xs"
                        />

                        <Input
                          type="number"
                          min={0}
                          max={999}
                          placeholder="Camisa #"
                          value={memberEditJersey}
                          onChange={(e) => setMemberEditJersey(e.target.value)}
                          disabled={isUpdatingMember}
                          className="h-8 text-xs"
                        />

                        <Button
                          type="button"
                          size="sm"
                          disabled={isUpdatingMember}
                          onClick={() => handleSaveMemberEdit(member.id)}
                          className="h-8 text-xs font-semibold"
                        >
                          {isUpdatingMember ? "Salvando..." : "Salvar"}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Gestão de Convites (Capitão / Co-Capitão) */}
          {isCaptain && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">
                    Convidar Atletas para o Elenco
                  </CardTitle>
                </div>
                <CardDescription>
                  Informe o @username ou e-mail do atleta cadastrado no Arena
                  Hub para enviar um convite oficial.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <form
                  onSubmit={handleInvitePlayer}
                  className="grid gap-3 sm:grid-cols-3"
                >
                  <div className="space-y-1">
                    <Label htmlFor="inviteTarget" className="text-xs">
                      @username ou E-mail *
                    </Label>
                    <Input
                      id="inviteTarget"
                      placeholder="Ex.: lucas_andrade"
                      value={inviteTarget}
                      onChange={(e) => setInviteTarget(e.target.value)}
                      required
                      disabled={isInviting}
                      className="h-9 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="invitePosition" className="text-xs">
                      Posição Sugerida (Opcional)
                    </Label>
                    <Input
                      id="invitePosition"
                      placeholder="Ex.: Goleiro, Ala, Levantador..."
                      value={invitePosition}
                      onChange={(e) => setInvitePosition(e.target.value)}
                      maxLength={50}
                      disabled={isInviting}
                      className="h-9 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="inviteRole" className="text-xs">
                      Função no Elenco
                    </Label>
                    <select
                      id="inviteRole"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(
                          e.target.value as "MEMBER" | "CO_CAPTAIN" | "COACH"
                        )
                      }
                      disabled={isInviting}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs"
                    >
                      <option value="MEMBER">Atleta (Membro)</option>
                      <option value="CO_CAPTAIN">Sub-Capitão</option>
                      <option value="COACH">Técnico da Equipe</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3 flex justify-end">
                    <Button
                      type="submit"
                      disabled={isInviting || !inviteTarget.trim()}
                      className="h-9 font-semibold"
                    >
                      {isInviting ? (
                        <>
                          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                          Enviando...
                        </>
                      ) : (
                        "Enviar Convite"
                      )}
                    </Button>
                  </div>
                </form>

                {team.pendingInvites.length > 0 && (
                  <div className="space-y-2 border-t pt-3">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Convites Aguardando Resposta ({team.pendingInvites.length})
                    </p>
                    <div className="space-y-2">
                      {team.pendingInvites.map((invite) => (
                        <div
                          key={invite.id}
                          className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold">
                              {invite.invitedUser.fullName}
                            </span>{" "}
                            <span className="text-muted-foreground">
                              (@{invite.invitedUser.username})
                            </span>
                            {invite.position && (
                              <span className="text-muted-foreground">
                                {" "}
                                • {invite.position}
                              </span>
                            )}
                          </div>
                          <Badge variant="outline" className="text-[11px]">
                            Pendente
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Coluna Direita (1/3): Agenda de Amistosos & Jogos */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Jogos & Amistosos</CardTitle>
              </div>
              <CardDescription>
                Confrontos recentes e partidas agendadas da equipe.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              {team.matches.length === 0 ? (
                <p className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                  Nenhuma partida registrada para esta equipe ainda.
                </p>
              ) : (
                team.matches.map((match) => (
                  <div
                    key={match.id}
                    className="space-y-2.5 rounded-lg border bg-background p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {match.type === "FRIENDLY"
                          ? "Amistoso"
                          : match.championship?.name ?? "Campeonato"}
                      </Badge>
                      <Badge
                        variant={
                          match.status === "FINISHED"
                            ? "secondary"
                            : "default"
                        }
                        className="text-[10px]"
                      >
                        {MATCH_STATUS_LABELS[match.status] ?? match.status}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-center font-bold">
                      <span className="flex-1 truncate">
                        {match.homeTeam?.name ?? "A definir"}
                      </span>
                      <span className="rounded bg-muted px-2 py-0.5 font-mono">
                        {match.homeScore ?? "-"} x {match.awayScore ?? "-"}
                      </span>
                      <span className="flex-1 truncate">
                        {match.awayTeam?.name ?? "A definir"}
                      </span>
                    </div>

                    <div className="space-y-0.5 text-[11px] text-muted-foreground">
                      <p className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        <span>{formatMatchDate(match.scheduledAt)}</span>
                      </p>
                      {match.venue && (
                        <p className="flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          <span>{match.venue.name}</span>
                        </p>
                      )}
                    </div>

                    <div className="pt-1 text-right">
                      <Link
                        href={`/matches/${match.id}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        Abrir súmula / partida →
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}