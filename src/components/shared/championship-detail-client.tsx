"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Crown,
  FileText,
  Flag,
  Loader2,
  MapPin,
  Play,
  Shield,
  Trophy,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  confirmMockPaymentAction,
  registerTeamInChampionshipAction,
} from "@/actions/billing-boost.actions";
import {
  advanceGroupStageToKnockoutAction,
  finalizeChampionshipAction,
  generateChampionshipScheduleAction,
  reviewChampionshipRegistrationAction,
  updateChampionshipAction,
} from "@/actions/championship.actions";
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
import { cn } from "@/lib/utils";

export interface ChampionshipRegistrationItem {
  id: string;
  status: string;
  notes: string | null;
  createdAt: string;
  pendingTransactionId: string | null;
  team: {
    id: string;
    name: string;
    logoUrl: string | null;
    city: string;
    state: string;
    ratingPoints: number;
    isUniversityAthletic: boolean;
  };
}

export interface ChampionshipGroupItem {
  id: string;
  name: string;
  order: number;
}

export interface ChampionshipStandingItem {
  id: string;
  groupId: string | null;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  yellowCards: number;
  redCards: number;
  team: {
    id: string;
    name: string;
    logoUrl: string | null;
  };
}

export interface ChampionshipMatchItem {
  id: string;
  status: string;
  roundNumber: number | null;
  bracketStage: string | null;
  bracketPosition: number | null;
  scheduledAt: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homePenaltyScore: number | null;
  awayPenaltyScore: number | null;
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
  group: {
    id: string;
    name: string;
  } | null;
}

export interface EligibleCaptainTeamOption {
  id: string;
  name: string;
  city: string;
  state: string;
}

export interface ChampionshipDetailData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  rulesText: string | null;
  bannerUrl: string | null;
  city: string;
  state: string;
  format: string;
  status: string;
  minTeams: number;
  maxTeams: number;
  registrationFeeCents: number;
  prizePoolDescription: string | null;
  registrationDeadline: string;
  startDate: string;
  endDate: string | null;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  sport: { id: string; name: string };
  venue: { id: string; name: string; address: string } | null;
  organizer: { id: string; fullName: string; username: string };
  mvpPlayer: { id: string; fullName: string; username: string } | null;
  registrations: ChampionshipRegistrationItem[];
  groups: ChampionshipGroupItem[];
  standings: ChampionshipStandingItem[];
  matches: ChampionshipMatchItem[];
}

interface ChampionshipDetailClientProps {
  championship: ChampionshipDetailData;
  isOrganizer: boolean;
  eligibleCaptainTeams: EligibleCaptainTeamOption[];
  feeBreakdown: {
    grossAmountCents: number;
    platformFeeCents: number;
    netAmountCents: number;
    feePercent: number;
  };
}

const FORMAT_LABELS: Record<string, string> = {
  LEAGUE: "Pontos Corridos",
  KNOCKOUT: "Mata-Mata Simples",
  DOUBLE_ELIMINATION: "Dupla Eliminação",
  GROUP_KNOCKOUT: "Grupos + Mata-Mata",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Rascunho",
  OPEN_REGISTRATION: "Inscrições Abertas",
  IN_PROGRESS: "Em Andamento",
  FINISHED: "Encerrado",
  CANCELLED: "Cancelado",
};

const REGISTRATION_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Aguardando Pagamento",
  PENDING_APPROVAL: "Aguardando Aprovação",
  APPROVED: "Confirmada",
  REJECTED: "Recusada",
  CANCELLED: "Cancelada",
};

const BRACKET_STAGE_LABELS: Record<string, string> = {
  GROUP: "Fase de Grupos",
  ROUND_OF_32: "16-avos de Final",
  ROUND_OF_16: "Oitavas de Final",
  QUARTER_FINAL: "Quartas de Final",
  SEMI_FINAL: "Semifinal",
  THIRD_PLACE: "Disputa de 3º Lugar",
  FINAL: "Grande Final",
};

const MATCH_STATUS_LABELS: Record<string, string> = {
  SCHEDULED: "Agendada",
  IN_PROGRESS: "Em Andamento",
  FINISHED: "Encerrada",
  WO: "W.O.",
  CANCELLED: "Cancelada",
};

function formatCurrencyBRL(cents: number): string {
  if (cents <= 0) return "Gratuito";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "A definir";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "A definir";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

export function ChampionshipDetailClient({
  championship,
  isOrganizer,
  eligibleCaptainTeams,
  feeBreakdown,
}: ChampionshipDetailClientProps) {
  const router = useRouter();

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Estado de Inscrição de Equipe (Capitão)
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    eligibleCaptainTeams[0]?.id ?? ""
  );
  const [paymentMethod, setPaymentMethod] = useState<"PIX" | "CREDIT_CARD">(
    "PIX"
  );
  const [registrationNotes, setRegistrationNotes] = useState("");
  const [isRegisteringTeam, setIsRegisteringTeam] = useState(false);
  const [recentCheckoutInfo, setRecentCheckoutInfo] = useState<{
    transactionId: string | null;
    checkoutUrl: string | null;
    pixCode: string | null;
  } | null>(null);
  const [confirmingTxId, setConfirmingTxId] = useState<string | null>(null);

  // Estado de Painel do Organizador
  const [reviewingRegId, setReviewingRegId] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Geração de Tabela / Chaves
  const [groupCount, setGroupCount] = useState<number>(2);
  const [roundRobinLegs, setRoundRobinLegs] = useState<1 | 2>(1);
  const [includeThirdPlaceMatch, setIncludeThirdPlaceMatch] = useState(false);
  const [shuffleTeams, setShuffleTeams] = useState(true);
  const [isGeneratingSchedule, setIsGeneratingSchedule] = useState(false);

  // Avanço para Mata-Mata (GROUP_KNOCKOUT)
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState<number>(2);
  const [isAdvancingKnockout, setIsAdvancingKnockout] = useState(false);

  // Encerramento do Campeonato
  const [isFinalizing, setIsFinalizing] = useState(false);

  const approvedRegistrations = championship.registrations.filter(
    (r) => r.status === "APPROVED"
  );
  const pendingRegistrations = championship.registrations.filter(
    (r) => r.status === "PENDING_APPROVAL" || r.status === "PENDING_PAYMENT"
  );
  const myPendingPayments = championship.registrations.filter(
    (r) => r.status === "PENDING_PAYMENT" && r.pendingTransactionId
  );

  const canRegisterTeam =
    championship.status === "OPEN_REGISTRATION" &&
    eligibleCaptainTeams.length > 0 &&
    approvedRegistrations.length < championship.maxTeams;

  const canGenerateSchedule =
    isOrganizer &&
    (championship.status === "OPEN_REGISTRATION" ||
      championship.status === "DRAFT") &&
    approvedRegistrations.length >= championship.minTeams;

  const groupMatches = championship.matches.filter(
    (m) => m.bracketStage === "GROUP"
  );
  const knockoutMatches = championship.matches.filter(
    (m) => m.bracketStage !== null && m.bracketStage !== "GROUP"
  );
  const leagueMatches = championship.matches.filter(
    (m) => m.bracketStage === null
  );

  const allGroupMatchesFinished =
    groupMatches.length > 0 &&
    groupMatches.every(
      (m) =>
        m.status === "FINISHED" || m.status === "WO" || m.status === "CANCELLED"
    );

  const canAdvanceToKnockout =
    isOrganizer &&
    championship.status === "IN_PROGRESS" &&
    championship.format === "GROUP_KNOCKOUT" &&
    allGroupMatchesFinished &&
    knockoutMatches.length === 0;

  const allMatchesFinished =
    championship.matches.length > 0 &&
    championship.matches.every(
      (m) =>
        m.status === "FINISHED" || m.status === "WO" || m.status === "CANCELLED"
    );

  const canFinalizeChampionship =
    isOrganizer &&
    championship.status === "IN_PROGRESS" &&
    allMatchesFinished;

  async function handleRegisterTeam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setRecentCheckoutInfo(null);

    if (!selectedTeamId) {
      setFeedbackError("Selecione uma equipe para inscrever.");
      return;
    }

    setIsRegisteringTeam(true);
    try {
      const result = await registerTeamInChampionshipAction({
        championshipId: championship.id,
        teamId: selectedTeamId,
        notes: registrationNotes.trim() || null,
        paymentMethod,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      const rawData = result.data as Record<string, unknown>;
      const txObj =
        rawData.transaction && typeof rawData.transaction === "object"
          ? (rawData.transaction as Record<string, unknown>)
          : null;

      const transactionId =
        typeof rawData.transactionId === "string"
          ? rawData.transactionId
          : typeof txObj?.id === "string"
          ? txObj.id
          : null;

      const checkoutUrl =
        typeof rawData.checkoutUrl === "string"
          ? rawData.checkoutUrl
          : typeof txObj?.checkoutUrl === "string"
          ? txObj.checkoutUrl
          : null;

      const pixCode =
        typeof rawData.pixCopyPaste === "string"
          ? rawData.pixCopyPaste
          : typeof rawData.pixQrCode === "string"
          ? rawData.pixQrCode
          : typeof txObj?.pixCopyPaste === "string"
          ? txObj.pixCopyPaste
          : null;

      if (transactionId || checkoutUrl || pixCode) {
        setRecentCheckoutInfo({
          transactionId,
          checkoutUrl,
          pixCode,
        });
        setFeedbackSuccess(
          "Pré-inscrição registrada! Conclua o pagamento da taxa abaixo para liberar a vaga."
        );
      } else {
        setFeedbackSuccess(
          "Solicitação de inscrição enviada com sucesso! Aguarde a aprovação do organizador."
        );
      }

      setRegistrationNotes("");
      router.refresh();
    } finally {
      setIsRegisteringTeam(false);
    }
  }

  async function handleConfirmMockPayment(transactionId: string) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setConfirmingTxId(transactionId);

    try {
      const result = await confirmMockPaymentAction({ transactionId });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setRecentCheckoutInfo(null);
      setFeedbackSuccess(
        "Pagamento confirmado! Sua inscrição agora aguarda aprovação final do organizador."
      );
      router.refresh();
    } finally {
      setConfirmingTxId(null);
    }
  }

  async function handleReviewRegistration(
    registrationId: string,
    decision: "APPROVE" | "REJECT"
  ) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setReviewingRegId(registrationId);

    try {
      const result = await reviewChampionshipRegistrationAction({
        registrationId,
        decision,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        decision === "APPROVE"
          ? "Equipe aprovada e confirmada no campeonato!"
          : "Inscrição recusada."
      );
      router.refresh();
    } finally {
      setReviewingRegId(null);
    }
  }

  async function handleChangeChampionshipStatus(
    status: "OPEN_REGISTRATION" | "CANCELLED"
  ) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsUpdatingStatus(true);

    try {
      const result = await updateChampionshipAction({
        championshipId: championship.id,
        status,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        status === "OPEN_REGISTRATION"
          ? "Inscrições abertas e publicadas no feed!"
          : "Campeonato cancelado."
      );
      router.refresh();
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  async function handleGenerateSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsGeneratingSchedule(true);

    try {
      const result = await generateChampionshipScheduleAction({
        championshipId: championship.id,
        groupCount:
          championship.format === "GROUP_KNOCKOUT" ? groupCount : undefined,
        roundRobinLegs,
        includeThirdPlaceMatch,
        shuffleTeams,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        "Tabela de jogos e chaveamento gerados! O campeonato está oficialmente em andamento."
      );
      router.refresh();
    } finally {
      setIsGeneratingSchedule(false);
    }
  }

  async function handleAdvanceToKnockout() {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsAdvancingKnockout(true);

    try {
      const result = await advanceGroupStageToKnockoutAction({
        championshipId: championship.id,
        qualifiersPerGroup,
        includeThirdPlaceMatch,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        `Chaves eliminatórias geradas com ${result.data.qualifiedCount} equipes classificadas!`
      );
      router.refresh();
    } finally {
      setIsAdvancingKnockout(false);
    }
  }

  async function handleFinalizeChampionship() {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsFinalizing(true);

    try {
      const result = await finalizeChampionshipAction({
        championshipId: championship.id,
      });

      if (!result.success) {
        setFeedbackError(result.error);
        return;
      }

      setFeedbackSuccess(
        `Campeonato encerrado! ${result.data.championTeam.name} foi coroado campeão!`
      );
      router.refresh();
    } finally {
      setIsFinalizing(false);
    }
  }

  function renderStandingsTable(
    rows: ChampionshipStandingItem[],
    title?: string
  ) {
    return (
      <Card key={title ?? "geral"}>
        {title && (
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{title}</CardTitle>
          </CardHeader>
        )}
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2 pr-2 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">Equipe</th>
                <th className="px-2 py-2 text-center font-bold text-foreground">
                  P
                </th>
                <th className="px-2 py-2 text-center font-semibold">J</th>
                <th className="px-2 py-2 text-center font-semibold">V</th>
                <th className="px-2 py-2 text-center font-semibold">E</th>
                <th className="px-2 py-2 text-center font-semibold">D</th>
                <th className="px-2 py-2 text-center font-semibold">GP</th>
                <th className="px-2 py-2 text-center font-semibold">GC</th>
                <th className="px-2 py-2 text-center font-semibold">SG</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-muted/30">
                  <td className="py-2.5 pr-2 font-mono font-bold">
                    {row.rank}º
                  </td>
                  <td className="py-2.5 pr-3">
                    <Link
                      href={`/teams/${row.team.id}`}
                      className="font-semibold hover:underline"
                    >
                      {row.team.name}
                    </Link>
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono font-bold text-primary">
                    {row.points}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.played}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.won}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.drawn}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.lost}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.goalsFor}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.goalsAgainst}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.goalDifference > 0
                      ? `+${row.goalDifference}`
                      : row.goalDifference}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    );
  }

  function renderMatchCard(match: ChampionshipMatchItem) {
    const hasPenalties =
      match.homePenaltyScore !== null && match.awayPenaltyScore !== null;

    return (
      <div
        key={match.id}
        className="flex flex-col justify-between gap-2 rounded-lg border bg-background p-3 text-xs sm:flex-row sm:items-center"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {match.bracketStage && (
              <Badge variant="secondary" className="text-[10px]">
                {BRACKET_STAGE_LABELS[match.bracketStage] ?? match.bracketStage}
              </Badge>
            )}
            {match.group && (
              <Badge variant="outline" className="text-[10px]">
                {match.group.name}
              </Badge>
            )}
            {typeof match.roundNumber === "number" && (
              <span className="text-[11px] text-muted-foreground">
                Rodada {match.roundNumber}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <span>{match.homeTeam?.name ?? "A definir"}</span>
            <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
              {match.homeScore ?? "-"} x {match.awayScore ?? "-"}
              {hasPenalties
                ? ` (${match.homePenaltyScore}x${match.awayPenaltyScore} pên.)`
                : ""}
            </span>
            <span>{match.awayTeam?.name ?? "A definir"}</span>
          </div>

          <p className="text-[11px] text-muted-foreground">
            {formatDateTime(match.scheduledAt)}
            {match.venue ? ` • ${match.venue.name}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
          <Badge
            variant={
              match.status === "FINISHED" || match.status === "WO"
                ? "secondary"
                : "default"
            }
            className="text-[10px]"
          >
            {MATCH_STATUS_LABELS[match.status] ?? match.status}
          </Badge>

          <Link
            href={`/matches/${match.id}`}
            className="font-semibold text-primary hover:underline"
          >
            Súmula →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link
          href="/championships"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 text-muted-foreground"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Campeonatos</span>
        </Link>
      </div>

      {/* Alertas */}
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

      {/* Cabeçalho Principal do Campeonato */}
      <Card className="overflow-hidden">
        {championship.bannerUrl && (
          <div className="h-44 w-full overflow-hidden border-b bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={championship.bannerUrl}
              alt={championship.name}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  championship.status === "OPEN_REGISTRATION"
                    ? "default"
                    : "secondary"
                }
              >
                {STATUS_LABELS[championship.status] ?? championship.status}
              </Badge>
              <Badge variant="outline">{championship.sport.name}</Badge>
              <Badge variant="outline">
                {FORMAT_LABELS[championship.format] ?? championship.format}
              </Badge>
              {isOrganizer && (
                <Badge className="gap-1">
                  <Crown className="h-3 w-3" />
                  <span>Organizador</span>
                </Badge>
              )}
            </div>

            <CardTitle className="text-2xl font-bold tracking-tight">
              {championship.name}
            </CardTitle>

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                {championship.city}/{championship.state}
                {championship.venue ? ` • ${championship.venue.name}` : ""}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-primary" />
                {approvedRegistrations.length}/{championship.maxTeams} equipes
                confirmadas (mín. {championship.minTeams})
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <Wallet className="h-3.5 w-3.5 text-primary" />
                Taxa: {formatCurrencyBRL(championship.registrationFeeCents)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-primary" />
                Inscrições até{" "}
                {formatDateTime(championship.registrationDeadline)}
              </span>
              <span>•</span>
              <span>Início: {formatDateTime(championship.startDate)}</span>
              {championship.prizePoolDescription && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                    <Award className="h-3.5 w-3.5" />
                    Premiação: {championship.prizePoolDescription}
                  </span>
                </>
              )}
            </div>

            {championship.description && (
              <p className="max-w-3xl pt-1 text-sm text-muted-foreground">
                {championship.description}
              </p>
            )}
          </div>

          {isOrganizer && championship.status === "DRAFT" && (
            <Button
              type="button"
              onClick={() =>
                handleChangeChampionshipStatus("OPEN_REGISTRATION")
              }
              disabled={isUpdatingStatus}
              className="shrink-0 gap-1.5 font-semibold"
            >
              {isUpdatingStatus ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>Abrir Inscrições</span>
            </Button>
          )}
        </CardHeader>

        {championship.status === "FINISHED" && championship.mvpPlayer && (
          <CardContent className="border-t bg-amber-500/5 pt-4">
            <div className="flex items-center gap-2 text-sm">
              <Trophy className="h-5 w-5 text-amber-500" />
              <span className="font-semibold">MVP do Campeonato:</span>
              <Link
                href={`/profile/${championship.mvpPlayer.id}`}
                className="font-bold text-primary hover:underline"
              >
                {championship.mvpPlayer.fullName} (@
                {championship.mvpPlayer.username})
              </Link>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Card de Pagamentos Pendentes do Usuário Logado */}
      {(recentCheckoutInfo || myPendingPayments.length > 0) && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Pagamento Pendente de Inscrição
            </CardTitle>
            <CardDescription>
              Conclua o pagamento da taxa de inscrição para enviar sua equipe à
              fila de aprovação do organizador.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {recentCheckoutInfo?.pixCode && (
              <div className="space-y-1">
                <Label className="text-xs">Código Pix Copia e Cola</Label>
                <Input
                  readOnly
                  value={recentCheckoutInfo.pixCode}
                  className="font-mono text-xs"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {recentCheckoutInfo?.checkoutUrl && (
                <a
                  href={recentCheckoutInfo.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" })
                  )}
                >
                  Abrir Link de Checkout
                </a>
              )}

              {recentCheckoutInfo?.transactionId && (
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    confirmingTxId === recentCheckoutInfo.transactionId
                  }
                  onClick={() =>
                    handleConfirmMockPayment(recentCheckoutInfo.transactionId!)
                  }
                  className="gap-1.5 font-semibold"
                >
                  {confirmingTxId === recentCheckoutInfo.transactionId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Confirmar Pagamento (Ambiente Teste)</span>
                </Button>
              )}

              {!recentCheckoutInfo?.transactionId &&
                myPendingPayments.map(
                  (reg) =>
                    reg.pendingTransactionId && (
                      <Button
                        key={reg.id}
                        type="button"
                        size="sm"
                        disabled={confirmingTxId === reg.pendingTransactionId}
                        onClick={() =>
                          handleConfirmMockPayment(reg.pendingTransactionId!)
                        }
                        className="gap-1.5 font-semibold"
                      >
                        {confirmingTxId === reg.pendingTransactionId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>
                          Confirmar Pagamento • {reg.team.name} (Teste)
                        </span>
                      </Button>
                    )
                )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Formulário de Inscrição de Equipe (Capitão Visitante) */}
      {canRegisterTeam && (
        <Card className="border-primary/40">
          <form onSubmit={handleRegisterTeam}>
            <CardHeader>
              <CardTitle className="text-lg">
                Inscrever Minha Equipe neste Campeonato
              </CardTitle>
              <CardDescription>
                Selecione uma de suas equipes de{" "}
                <strong>{championship.sport.name}</strong> para disputar o
                torneio.
              </CardDescription>
            </CardHeader>

            <CardContent className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="selectedTeamId">Equipe *</Label>
                <select
                  id="selectedTeamId"
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  disabled={isRegisteringTeam}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {eligibleCaptainTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name} ({team.city}/{team.state})
                    </option>
                  ))}
                </select>
              </div>

              {championship.registrationFeeCents > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="paymentMethod">Forma de Pagamento</Label>
                  <select
                    id="paymentMethod"
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as "PIX" | "CREDIT_CARD")
                    }
                    disabled={isRegisteringTeam}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="PIX">Pix Instantâneo</option>
                    <option value="CREDIT_CARD">Cartão de Crédito</option>
                  </select>
                </div>
              )}

              <div
                className={
                  championship.registrationFeeCents > 0
                    ? "space-y-1.5"
                    : "space-y-1.5 sm:col-span-2"
                }
              >
                <Label htmlFor="registrationNotes">
                  Observações ao Organizador (Opcional)
                </Label>
                <Input
                  id="registrationNotes"
                  placeholder="Ex.: Restrição de horário aos sábados..."
                  value={registrationNotes}
                  onChange={(e) => setRegistrationNotes(e.target.value)}
                  maxLength={300}
                  disabled={isRegisteringTeam}
                  className="h-9 text-sm"
                />
              </div>

              {championship.registrationFeeCents > 0 && (
                <div className="rounded-lg border bg-muted/30 p-3 text-xs sm:col-span-3">
                  <p className="font-semibold text-foreground">
                    Resumo da Taxa de Inscrição:{" "}
                    {formatCurrencyBRL(feeBreakdown.grossAmountCents)}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    Inclui taxa administrativa da plataforma (
                    {feeBreakdown.feePercent}% ={" "}
                    {formatCurrencyBRL(feeBreakdown.platformFeeCents)}).
                  </p>
                </div>
              )}
            </CardContent>

            <CardFooter className="justify-end">
              <Button
                type="submit"
                disabled={isRegisteringTeam || !selectedTeamId}
                className="gap-1.5 font-semibold"
              >
                {isRegisteringTeam ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Processando Inscrição...</span>
                  </>
                ) : (
                  <>
                    <Trophy className="h-4 w-4" />
                    <span>Confirmar Inscrição</span>
                  </>
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Painel de Operação do Organizador */}
      {isOrganizer && (
        <Card className="border-primary/40 bg-primary/[0.02]">
          <CardHeader>
            <CardTitle className="text-lg">Painel do Organizador</CardTitle>
            <CardDescription>
              Aprove equipes inscritas, gere a tabela de jogos e conduza o
              encerramento do campeonato.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Inscrições Pendentes */}
            {pendingRegistrations.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Inscrições Pendentes ({pendingRegistrations.length})
                </p>
                <div className="space-y-2">
                  {pendingRegistrations.map((reg) => {
                    const isBusy = reviewingRegId === reg.id;
                    const awaitingPayment = reg.status === "PENDING_PAYMENT";

                    return (
                      <div
                        key={reg.id}
                        className="flex flex-col justify-between gap-3 rounded-lg border bg-background p-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/teams/${reg.team.id}`}
                              className="text-sm font-bold hover:underline"
                            >
                              {reg.team.name}
                            </Link>
                            <Badge variant="outline" className="text-[10px]">
                              {REGISTRATION_STATUS_LABELS[reg.status] ??
                                reg.status}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground">
                            {reg.team.city}/{reg.team.state} •{" "}
                            {reg.team.ratingPoints} pts
                            {reg.notes ? ` • “${reg.notes}”` : ""}
                          </p>
                        </div>

                        {!awaitingPayment && (
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                handleReviewRegistration(reg.id, "APPROVE")
                              }
                              className="gap-1 font-semibold"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              <span>Aprovar</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                handleReviewRegistration(reg.id, "REJECT")
                              }
                              className="gap-1"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Recusar</span>
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Gerador de Tabela e Chaves */}
            {canGenerateSchedule && (
              <form
                onSubmit={handleGenerateSchedule}
                className="space-y-4 rounded-lg border bg-background p-4"
              >
                <div>
                  <p className="text-sm font-bold">
                    Gerar Tabela de Jogos e Iniciar Campeonato
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {approvedRegistrations.length} equipes aprovadas prontas
                    para sorteio/chaveamento.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {championship.format === "GROUP_KNOCKOUT" && (
                    <div className="space-y-1">
                      <Label htmlFor="groupCount" className="text-xs">
                        Quantidade de Grupos
                      </Label>
                      <Input
                        id="groupCount"
                        type="number"
                        min={2}
                        max={16}
                        value={groupCount}
                        onChange={(e) => setGroupCount(Number(e.target.value))}
                        disabled={isGeneratingSchedule}
                        className="h-8 text-xs"
                      />
                    </div>
                  )}

                  {(championship.format === "LEAGUE" ||
                    championship.format === "GROUP_KNOCKOUT") && (
                    <div className="space-y-1">
                      <Label htmlFor="roundRobinLegs" className="text-xs">
                        Turnos da Fase de Liga/Grupos
                      </Label>
                      <select
                        id="roundRobinLegs"
                        value={roundRobinLegs}
                        onChange={(e) =>
                          setRoundRobinLegs(Number(e.target.value) as 1 | 2)
                        }
                        disabled={isGeneratingSchedule}
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                      >
                        <option value={1}>Turno Único</option>
                        <option value={2}>Turno e Returno</option>
                      </select>
                    </div>
                  )}

                  <div className="flex flex-col justify-center gap-2 pt-2 text-xs">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={shuffleTeams}
                        onChange={(e) => setShuffleTeams(e.target.checked)}
                        disabled={isGeneratingSchedule}
                      />
                      <span>Sortear ordem das equipes</span>
                    </label>

                    {championship.format !== "LEAGUE" && (
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={includeThirdPlaceMatch}
                          onChange={(e) =>
                            setIncludeThirdPlaceMatch(e.target.checked)
                          }
                          disabled={isGeneratingSchedule}
                        />
                        <span>Incluir disputa de 3º lugar</span>
                      </label>
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={isGeneratingSchedule}
                    className="gap-1.5 font-semibold"
                  >
                    {isGeneratingSchedule ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Gerando Tabela...</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        <span>Gerar Confrontos e Iniciar</span>
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}

            {/* Avanço da Fase de Grupos para o Mata-Mata */}
            {canAdvanceToKnockout && (
              <div className="flex flex-col justify-between gap-4 rounded-lg border bg-background p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <p className="text-sm font-bold">
                    Fase de Grupos Concluída!
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Gere as chaves eliminatórias com cruzamento olímpico entre
                    os melhores de cada grupo.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Classificados por grupo"
                    value={qualifiersPerGroup}
                    onChange={(e) =>
                      setQualifiersPerGroup(Number(e.target.value))
                    }
                    disabled={isAdvancingKnockout}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value={1}>1 classificado / grupo</option>
                    <option value={2}>2 classificados / grupo</option>
                    <option value={4}>4 classificados / grupo</option>
                  </select>

                  <Button
                    type="button"
                    disabled={isAdvancingKnockout}
                    onClick={handleAdvanceToKnockout}
                    className="gap-1.5 font-semibold"
                  >
                    {isAdvancingKnockout ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trophy className="h-4 w-4" />
                    )}
                    <span>Gerar Mata-Mata</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Encerramento Oficial do Campeonato */}
            {canFinalizeChampionship && (
              <div className="flex flex-col justify-between gap-4 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <p className="text-sm font-bold">
                    Todas as partidas foram finalizadas!
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Encerre o torneio para coroar oficialmente o campeão,
                    eleger o MVP e distribuir os troféus/badges aos atletas.
                  </p>
                </div>

                <Button
                  type="button"
                  disabled={isFinalizing}
                  onClick={handleFinalizeChampionship}
                  className="shrink-0 gap-1.5 font-semibold"
                >
                  {isFinalizing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Flag className="h-4 w-4" />
                  )}
                  <span>Encerrar e Coroar Campeão</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Classificação (Pontos Corridos ou Grupos) */}
      {championship.standings.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">Tabela de Classificação</h2>
          </div>

          {championship.groups.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {championship.groups.map((group) => {
                const groupRows = championship.standings.filter(
                  (s) => s.groupId === group.id
                );
                return renderStandingsTable(groupRows, group.name);
              })}
            </div>
          ) : (
            renderStandingsTable(championship.standings)
          )}
        </div>
      )}

      {/* Chaves Eliminatórias */}
      {knockoutMatches.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">Fase Eliminatória</CardTitle>
            </div>
            <CardDescription>
              Confrontos decisivos de mata-mata e disputa pelo título.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {knockoutMatches.map(renderMatchCard)}
          </CardContent>
        </Card>
      )}

      {/* Jogos da Fase de Grupos / Pontos Corridos */}
      {(groupMatches.length > 0 || leagueMatches.length > 0) && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">
                {groupMatches.length > 0
                  ? "Jogos da Fase de Grupos"
                  : "Tabela de Jogos"}
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(groupMatches.length > 0 ? groupMatches : leagueMatches).map(
              renderMatchCard
            )}
          </CardContent>
        </Card>
      )}

      {/* Equipes Confirmadas & Regulamento */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">
                Equipes Confirmadas ({approvedRegistrations.length}/
                {championship.maxTeams})
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {approvedRegistrations.length === 0 ? (
              <p className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                Nenhuma equipe confirmada até o momento.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {approvedRegistrations.map((reg) => (
                  <Link
                    key={reg.id}
                    href={`/teams/${reg.team.id}`}
                    className="flex items-center justify-between rounded-lg border bg-background p-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {reg.team.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {reg.team.city}/{reg.team.state} •{" "}
                        {reg.team.ratingPoints} pts
                      </p>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      Confirmada
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">Regulamento & Regras</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-muted-foreground">
            <div className="rounded-md border bg-muted/30 p-2.5">
              <p className="font-semibold text-foreground">
                Sistema de Pontuação
              </p>
              <p className="mt-0.5">
                Vitória: {championship.pointsWin} pts • Empate:{" "}
                {championship.pointsDraw} pt(s) • Derrota:{" "}
                {championship.pointsLoss} pt(s)
              </p>
            </div>

            {championship.rulesText ? (
              <p className="whitespace-pre-line leading-relaxed text-foreground">
                {championship.rulesText}
              </p>
            ) : (
              <p>
                Organizado por{" "}
                <strong className="text-foreground">
                  {championship.organizer.fullName}
                </strong>
                . Consulte o organizador para detalhes adicionais de arbitragem e
                uniformes.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}