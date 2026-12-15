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
  ClipboardList,
  Copy,
  CreditCard,
  FileText,
  Flame,
  Globe2,
  Loader2,
  MapPin,
  Play,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  confirmMockPaymentAction,
  createBoostCampaignAction,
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
import {
  BRAZIL_REGIONS,
  BRAZIL_STATES,
  checkTeamChampionshipGeographicEligibility,
  type ChampionshipGeoScope,
} from "@/lib/geo/brazil-locations";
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
  scope: ChampionshipGeoScope;
  targetCities: string[];
  targetStates: string[];
  targetRegions: string[];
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
  sport: { id: string; name: string; scoringType: "GOALS" | "POINTS" | "SETS" };
  venue: { id: string; name: string; address: string } | null;
  organizer: {
    id: string;
    fullName: string;
    username: string;
    isVerifiedOrganizer?: boolean;
    organizerRatingAvg?: number;
    organizerRatingCount?: number;
  };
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

type ActiveTab =
  | "standings"
  | "matches"
  | "teams"
  | "rules"
  | "manage";

interface CheckoutFeedback {
  transactionId: string;
  title: string;
  grossAmountCents: number;
  pixCopyPaste: string | null;
  checkoutUrl: string | null;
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

const SCOPE_LABELS: Record<ChampionshipGeoScope, string> = {
  MUNICIPAL: "Municipal",
  INTERMUNICIPAL: "Intermunicipal",
  STATE: "Estadual",
  REGIONAL: "Regional",
  NATIONAL: "Nacional",
};

function describeChampionshipCoverage(championship: {
  city: string;
  state: string;
  scope: ChampionshipGeoScope;
  targetCities: string[];
  targetStates: string[];
  targetRegions: string[];
}): string {
  switch (championship.scope) {
    case "INTERMUNICIPAL":
      return championship.targetCities.length > 0
        ? `Municípios participantes: ${championship.targetCities.join(", ")}`
        : `Sede em ${championship.city}/${championship.state}`;
    case "STATE": {
      const statesList =
        championship.targetStates.length > 0
          ? championship.targetStates
          : [championship.state];
      const formatted = statesList.map((uf) => {
        const info = BRAZIL_STATES.find((s) => s.uf === uf.toUpperCase());
        return info ? `${info.name} (${info.uf})` : uf;
      });
      return `Todo o estado: ${formatted.join(", ")}`;
    }
    case "REGIONAL": {
      const regionNames = championship.targetRegions.map(
        (code) =>
          BRAZIL_REGIONS.find((r) => r.code === code.toUpperCase())?.name ?? code
      );
      return regionNames.length > 0
        ? `Macrorregiões: ${regionNames.join(", ")} (${championship.targetStates.join(", ")})`
        : `Estados abrangidos: ${championship.targetStates.join(", ")}`;
    }
    case "NATIONAL":
      return "Aberto a equipes de todos os estados e municípios do Brasil.";
    case "MUNICIPAL":
    default:
      return `Exclusivo para equipes de ${championship.city}/${championship.state}.`;
  }
}

const REGISTRATION_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  PENDING_PAYMENT: { label: "Aguardando Pagamento", variant: "outline" },
  PENDING_APPROVAL: { label: "Aguardando Aprovação", variant: "secondary" },
  APPROVED: { label: "Aprovada", variant: "default" },
  REJECTED: { label: "Recusada", variant: "destructive" },
  CANCELLED: { label: "Cancelada", variant: "outline" },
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
  IN_PROGRESS: "Ao Vivo",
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

function formatDate(iso: string | null, withTime = false): string {
  if (!iso) return "A definir";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "A definir";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(parsed);
}

function extractCheckoutData(
  payload: unknown,
  fallbackTitle: string,
  fallbackAmountCents: number
): CheckoutFeedback | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const tx =
    record.transaction && typeof record.transaction === "object"
      ? (record.transaction as Record<string, unknown>)
      : null;

  if (!tx || typeof tx.id !== "string") return null;

  return {
    transactionId: tx.id,
    title: fallbackTitle,
    grossAmountCents:
      typeof tx.grossAmountCents === "number"
        ? tx.grossAmountCents
        : fallbackAmountCents,
    pixCopyPaste:
      typeof tx.pixCopyPaste === "string" ? tx.pixCopyPaste : null,
    checkoutUrl: typeof tx.checkoutUrl === "string" ? tx.checkoutUrl : null,
  };
}

export function ChampionshipDetailClient({
  championship,
  isOrganizer,
  eligibleCaptainTeams,
  feeBreakdown,
}: ChampionshipDetailClientProps) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    isOrganizer && championship.status === "DRAFT"
      ? "manage"
      : championship.standings.length > 0
      ? "standings"
      : championship.matches.length > 0
      ? "matches"
      : "teams"
  );

  // Feedback global
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [checkoutInfo, setCheckoutInfo] = useState<CheckoutFeedback | null>(
    null
  );
  const [copiedPix, setCopiedPix] = useState(false);

  // Estado de inscrição de equipe
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    eligibleCaptainTeams[0]?.id ?? ""
  );
  const [registrationNotes, setRegistrationNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"PIX" | "CREDIT_CARD">(
    "PIX"
  );
  const [isRegistering, setIsRegistering] = useState(false);
  const [confirmingTxId, setConfirmingTxId] = useState<string | null>(null);

  // Estado de gerenciamento do organizador
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [reviewingRegId, setReviewingRegId] = useState<string | null>(null);

  const [groupCount, setGroupCount] = useState<number>(2);
  const [roundRobinLegs, setRoundRobinLegs] = useState<1 | 2>(1);
  const [includeThirdPlaceMatch, setIncludeThirdPlaceMatch] =
    useState<boolean>(true);
  const [shuffleTeams, setShuffleTeams] = useState<boolean>(true);
  const [isGeneratingSchedule, setIsGeneratingSchedule] = useState(false);

  const [qualifiersPerGroup, setQualifiersPerGroup] = useState<number>(2);
  const [isAdvancingKnockout, setIsAdvancingKnockout] = useState(false);
  const [isFinalizingChamp, setIsFinalizingChamp] = useState(false);

  // Impulsionamento (Boost)
  const [boostDays, setBoostDays] = useState<number>(7);
  const [boostPaymentMethod, setBoostPaymentMethod] = useState<
    "PIX" | "CREDIT_CARD"
  >("PIX");
  const [isCreatingBoost, setIsCreatingBoost] = useState(false);

  const approvedRegistrations = championship.registrations.filter(
    (r) => r.status === "APPROVED"
  );
  const pendingApprovalRegistrations = championship.registrations.filter(
    (r) => r.status === "PENDING_APPROVAL"
  );
  const viewerPendingPaymentRegs = championship.registrations.filter(
    (r) => r.status === "PENDING_PAYMENT" && r.pendingTransactionId
  );

  const isRegistrationOpen =
    championship.status === "OPEN_REGISTRATION" &&
    approvedRegistrations.length < championship.maxTeams;

  const selectedCaptainTeam = eligibleCaptainTeams.find(
    (t) => t.id === selectedTeamId
  );
  const selectedTeamGeoEligibility = selectedCaptainTeam
    ? checkTeamChampionshipGeographicEligibility(selectedCaptainTeam, championship)
    : null;

  const hasGroupMatchesPending = championship.matches.some(
    (m) =>
      m.bracketStage === "GROUP" &&
      m.status !== "FINISHED" &&
      m.status !== "WO" &&
      m.status !== "CANCELLED"
  );

  const hasKnockoutMatchesAlready = championship.matches.some(
    (m) => m.bracketStage !== null && m.bracketStage !== "GROUP"
  );

  const canAdvanceToKnockout =
    championship.status === "IN_PROGRESS" &&
    championship.format === "GROUP_KNOCKOUT" &&
    championship.groups.length > 0 &&
    !hasGroupMatchesPending &&
    !hasKnockoutMatchesAlready;

  async function handleRegisterTeam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTeamId) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setCheckoutInfo(null);
    setIsRegistering(true);

    try {
      const result = await registerTeamInChampionshipAction({
        championshipId: championship.id,
        teamId: selectedTeamId,
        notes: registrationNotes.trim() || null,
        paymentMethod,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      const txInfo = extractCheckoutData(
        result.data,
        `Inscrição • ${championship.name}`,
        championship.registrationFeeCents
      );

      if (txInfo) {
        setCheckoutInfo(txInfo);
        setSuccessMessage(
          "Pré-inscrição registrada! Conclua o pagamento abaixo para liberar a aprovação da equipe."
        );
      } else {
        setSuccessMessage(
          "Solicitação de inscrição enviada com sucesso! Aguarde a aprovação do organizador."
        );
      }

      setRegistrationNotes("");
      router.refresh();
    } finally {
      setIsRegistering(false);
    }
  }

  async function handleConfirmMockPayment(transactionId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setConfirmingTxId(transactionId);

    try {
      const result = await confirmMockPaymentAction({ transactionId });
      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setCheckoutInfo(null);
      setSuccessMessage(
        "Pagamento confirmado com sucesso! Status atualizado automaticamente."
      );
      router.refresh();
    } finally {
      setConfirmingTxId(null);
    }
  }

  async function handlePublishChampionship() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsUpdatingStatus(true);

    try {
      const result = await updateChampionshipAction({
        championshipId: championship.id,
        status: "OPEN_REGISTRATION",
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        "Inscrições abertas! O campeonato foi publicado no feed da cidade."
      );
      router.refresh();
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  async function handleReviewRegistration(
    registrationId: string,
    decision: "APPROVE" | "REJECT"
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setReviewingRegId(registrationId);

    try {
      const result = await reviewChampionshipRegistrationAction({
        registrationId,
        decision,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        decision === "APPROVE"
          ? "Equipe aprovada e confirmada no torneio."
          : "Inscrição recusada."
      );
      router.refresh();
    } finally {
      setReviewingRegId(null);
    }
  }

  async function handleGenerateSchedule() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsGeneratingSchedule(true);

    try {
      const result = await generateChampionshipScheduleAction({
        championshipId: championship.id,
        groupCount:
          championship.format === "GROUP_KNOCKOUT"
            ? Number(groupCount)
            : undefined,
        roundRobinLegs:
          championship.format === "LEAGUE" ||
          championship.format === "GROUP_KNOCKOUT"
            ? roundRobinLegs
            : 1,
        includeThirdPlaceMatch,
        shuffleTeams,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        "Tabela e confrontos gerados com sucesso! O campeonato está em andamento."
      );
      setActiveTab("matches");
      router.refresh();
    } finally {
      setIsGeneratingSchedule(false);
    }
  }

  async function handleAdvanceToKnockout() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsAdvancingKnockout(true);

    try {
      const result = await advanceGroupStageToKnockoutAction({
        championshipId: championship.id,
        qualifiersPerGroup: Number(qualifiersPerGroup),
        includeThirdPlaceMatch,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        `Fase eliminatória gerada com ${result.data.qualifiedCount} equipes classificadas!`
      );
      setActiveTab("matches");
      router.refresh();
    } finally {
      setIsAdvancingKnockout(false);
    }
  }

  async function handleFinalizeChampionship() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsFinalizingChamp(true);

    try {
      const result = await finalizeChampionshipAction({
        championshipId: championship.id,
        mvpPlayerId: null,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        "Campeonato encerrado oficialmente! Distintivos de campeão atribuídos ao elenco vencedor."
      );
      router.refresh();
    } finally {
      setIsFinalizingChamp(false);
    }
  }

  async function handleCreateBoost() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setCheckoutInfo(null);
    setIsCreatingBoost(true);

    try {
      const result = await createBoostCampaignAction({
        targetType: "CHAMPIONSHIP",
        championshipId: championship.id,
        venueId: null,
        durationDays: Number(boostDays),
        paymentMethod: boostPaymentMethod,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      const txInfo = extractCheckoutData(
        result.data,
        `Impulsionamento (${boostDays} dias) • ${championship.name}`,
        boostDays * 1990
      );

      if (txInfo) {
        setCheckoutInfo(txInfo);
        setSuccessMessage(
          "Campanha de destaque criada! Confirme o pagamento para fixar o torneio no topo da região."
        );
      } else {
        setSuccessMessage("Campanha de impulsionamento ativada com sucesso!");
      }

      router.refresh();
    } finally {
      setIsCreatingBoost(false);
    }
  }

  async function handleCopyPix(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      // Ignora falha de clipboard em contextos sem permissão
    }
  }

  function renderStandingsTable(
    title: string,
    rows: ChampionshipStandingItem[]
  ) {
    const scoringType = championship.sport.scoringType;
    const forHeader =
      scoringType === "SETS" ? "SP" : scoringType === "POINTS" ? "PP" : "GP";
    const againstHeader =
      scoringType === "SETS" ? "SC" : scoringType === "POINTS" ? "PC" : "GC";
    const diffHeader =
      scoringType === "SETS" ? "SS" : scoringType === "POINTS" ? "SP" : "SG";
    const forTitle =
      scoringType === "SETS"
        ? "Sets Pró"
        : scoringType === "POINTS"
          ? "Pontos Pró"
          : "Gols Pró";
    const againstTitle =
      scoringType === "SETS"
        ? "Sets Contra"
        : scoringType === "POINTS"
          ? "Pontos Contra"
          : "Gols Contra";
    const diffTitle =
      scoringType === "SETS"
        ? "Saldo de Sets"
        : scoringType === "POINTS"
          ? "Saldo de Pontos"
          : "Saldo de Gols";

    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{title}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-y bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Equipe</th>
                  <th className="px-2.5 py-2.5 text-center font-bold text-foreground">
                    PTS
                  </th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">J</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">V</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">E</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">D</th>
                  <th
                    className="px-2.5 py-2.5 text-center font-semibold"
                    title={forTitle}
                  >
                    {forHeader}
                  </th>
                  <th
                    className="px-2.5 py-2.5 text-center font-semibold"
                    title={againstTitle}
                  >
                    {againstHeader}
                  </th>
                  <th
                    className="px-2.5 py-2.5 text-center font-semibold"
                    title={diffTitle}
                  >
                    {diffHeader}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono font-bold">
                      {row.rank > 0 ? row.rank : idx + 1}º
                    </td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/teams/${row.team.id}`}
                        className="flex items-center gap-2 font-semibold hover:underline"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted text-[10px] font-bold text-primary">
                          {row.team.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={row.team.logoUrl}
                              alt={row.team.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            row.team.name.slice(0, 2).toUpperCase()
                          )}
                        </span>
                        <span>{row.team.name}</span>
                      </Link>
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono text-sm font-extrabold text-primary">
                      {row.points}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono">
                      {row.played}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono">
                      {row.won}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono">
                      {row.drawn}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono">
                      {row.lost}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono">
                      {row.goalsFor}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono">
                      {row.goalsAgainst}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono font-semibold">
                      {row.goalDifference > 0
                        ? `+${row.goalDifference}`
                        : row.goalDifference}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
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

      {/* Alertas e Feedbacks */}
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

      {/* Checkout / Pagamento Pix Pendente */}
      {checkoutInfo && (
        <Card className="border-amber-500/60 bg-amber-500/5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-amber-600" />
                <CardTitle className="text-base">{checkoutInfo.title}</CardTitle>
              </div>
              <Badge variant="outline" className="font-mono font-bold">
                {formatCurrencyBRL(checkoutInfo.grossAmountCents)}
              </Badge>
            </div>
            <CardDescription>
              Utilize o código Pix Copia e Cola abaixo ou confirme a liquidação
              de teste para ativar imediatamente.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            {checkoutInfo.pixCopyPaste && (
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={checkoutInfo.pixCopyPaste}
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopyPix(checkoutInfo.pixCopyPaste!)}
                  className="shrink-0 gap-1.5"
                >
                  {copiedPix ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar Pix</span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-wrap justify-between gap-2 border-t pt-3">
            {checkoutInfo.checkoutUrl ? (
              <a
                href={checkoutInfo.checkoutUrl}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "font-semibold"
                )}
              >
                Abrir Fatura Externa
              </a>
            ) : (
              <span />
            )}

            <Button
              type="button"
              size="sm"
              disabled={confirmingTxId === checkoutInfo.transactionId}
              onClick={() =>
                handleConfirmMockPayment(checkoutInfo.transactionId)
              }
              className="gap-1.5 font-semibold"
            >
              {confirmingTxId === checkoutInfo.transactionId ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Confirmando...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Confirmar Pagamento (Ambiente Teste)</span>
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Cabeçalho do Campeonato */}
      <Card className="overflow-hidden">
        {championship.bannerUrl && (
          <div className="h-44 w-full overflow-hidden border-b bg-muted sm:h-56">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={championship.bannerUrl}
              alt={championship.name}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{championship.sport.name}</Badge>
              <Badge variant="secondary">
                {FORMAT_LABELS[championship.format] ?? championship.format}
              </Badge>
              <Badge variant="outline" className="gap-1">
                <Globe2 className="h-3 w-3 text-primary" />
                <span>{SCOPE_LABELS[championship.scope] ?? championship.scope}</span>
              </Badge>
              <Badge
                variant={
                  championship.status === "OPEN_REGISTRATION"
                    ? "default"
                    : "outline"
                }
              >
                {STATUS_LABELS[championship.status] ?? championship.status}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                Organizado por{" "}
                <Link
                  href={`/profile/${championship.organizer.id}`}
                  className="font-semibold text-foreground hover:underline"
                >
                  {championship.organizer.fullName}
                </Link>
              </span>
              {championship.organizer.isVerifiedOrganizer && (
                <Badge variant="outline" className="text-[10px] text-emerald-600 dark:text-emerald-400">
                  Verificado
                </Badge>
              )}
              {(championship.organizer.organizerRatingCount ?? 0) > 0 && (
                <Badge variant="secondary" className="text-[10px]">
                  ★ {(championship.organizer.organizerRatingAvg ?? 0).toFixed(1)} (
                  {championship.organizer.organizerRatingCount})
                </Badge>
              )}
              {!isOrganizer && (
                <Link
                  href={`/profile/${championship.organizer.id}`}
                  className="font-medium text-primary hover:underline"
                >
                  Avaliar organizador
                </Link>
              )}
            </div>
          </div>

          <div>
            <CardTitle className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {championship.name}
            </CardTitle>
            {championship.description && (
              <CardDescription className="mt-2 whitespace-pre-line text-sm">
                {championship.description}
              </CardDescription>
            )}
          </div>

          <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-semibold text-foreground">Localização</p>
                <p className="text-muted-foreground">
                  {championship.city}/{championship.state}
                  {championship.venue ? ` • ${championship.venue.name}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-semibold text-foreground">Calendário</p>
                <p className="text-muted-foreground">
                  Início: {formatDate(championship.startDate)}
                  <br />
                  Inscrições até: {formatDate(championship.registrationDeadline)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-semibold text-foreground">Vagas</p>
                <p className="text-muted-foreground">
                  {approvedRegistrations.length}/{championship.maxTeams}{" "}
                  equipes confirmadas (mín. {championship.minTeams})
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-semibold text-foreground">
                  Inscrição & Premiação
                </p>
                <p className="text-muted-foreground">
                  Taxa: {formatCurrencyBRL(championship.registrationFeeCents)}
                  {championship.prizePoolDescription
                    ? ` • ${championship.prizePoolDescription}`
                    : ""}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border bg-muted/15 p-3.5 text-xs">
            <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">
                Abrangência {SCOPE_LABELS[championship.scope] ?? championship.scope}
              </p>
              <p className="text-muted-foreground">
                {describeChampionshipCoverage(championship)}
              </p>
            </div>
          </div>

          {championship.mvpPlayer && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <Award className="h-4 w-4 shrink-0" />
              <span>
                Craque / MVP Oficial do Campeonato:{" "}
                <Link
                  href={`/profile/${championship.mvpPlayer.id}`}
                  className="underline"
                >
                  {championship.mvpPlayer.fullName} (@
                  {championship.mvpPlayer.username})
                </Link>
              </span>
            </div>
          )}
        </CardHeader>
      </Card>

      {/* Pagamentos Pendentes do Usuário Logado */}
      {viewerPendingPaymentRegs.length > 0 && (
        <Card className="border-amber-500/50 bg-amber-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Inscrições Aguardando Confirmação de Pagamento
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {viewerPendingPaymentRegs.map((reg) => (
              <div
                key={reg.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-3 text-xs"
              >
                <div>
                  <p className="font-bold">{reg.team.name}</p>
                  <p className="text-muted-foreground">
                    Taxa:{" "}
                    {formatCurrencyBRL(championship.registrationFeeCents)}
                  </p>
                </div>
                {reg.pendingTransactionId && (
                  <Button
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
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Confirmar Pagamento</span>
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Card de Inscrição de Equipe (Para Capitães) */}
      {isRegistrationOpen && eligibleCaptainTeams.length > 0 && (
        <Card className="border-primary/40">
          <form onSubmit={handleRegisterTeam}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">
                  Inscrever Minha Equipe neste Campeonato
                </CardTitle>
              </div>
              <CardDescription>
                Selecione uma das suas equipes da modalidade{" "}
                <strong>{championship.sport.name}</strong> para disputar o
                torneio.
              </CardDescription>
            </CardHeader>

            <CardContent className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="registerTeamId">Equipe Elegível *</Label>
                <select
                  id="registerTeamId"
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  disabled={isRegistering}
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
                      setPaymentMethod(
                        e.target.value as "PIX" | "CREDIT_CARD"
                      )
                    }
                    disabled={isRegistering}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="PIX">Pix Instantâneo</option>
                    <option value="CREDIT_CARD">Cartão de Crédito</option>
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="registrationNotes">
                  Observação ao Organizador (Opcional)
                </Label>
                <Input
                  id="registrationNotes"
                  placeholder="Ex.: Uniforme principal azul..."
                  value={registrationNotes}
                  onChange={(e) => setRegistrationNotes(e.target.value)}
                  maxLength={300}
                  disabled={isRegistering}
                />
              </div>

              {championship.registrationFeeCents > 0 && (
                <div className="space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-muted-foreground sm:col-span-3">
                  <p>
                    Valor total da inscrição:{" "}
                    <strong className="text-foreground">
                      {formatCurrencyBRL(feeBreakdown.grossAmountCents)}
                    </strong>{" "}
                    (inclui taxa de serviço da plataforma de{" "}
                    {formatCurrencyBRL(feeBreakdown.platformFeeCents)} —{" "}
                    {feeBreakdown.feePercent}%).
                  </p>
                  <p>
                    <strong>Pagamento Protegido (Custódia):</strong> O valor fica
                    retido com segurança na Arena Hub e só é repassado ao
                    organizador após a conclusão oficial do campeonato. Consulte
                    nossa{" "}
                    <Link
                      href="/legal/payments-and-refunds"
                      className="font-semibold text-primary underline"
                    >
                      Política de Pagamentos e Reembolso
                    </Link>
                    .
                  </p>
                </div>
              )}

              {selectedTeamGeoEligibility && !selectedTeamGeoEligibility.eligible && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive sm:col-span-3"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{selectedTeamGeoEligibility.reason}</span>
                </div>
              )}
            </CardContent>

            <CardFooter className="justify-end border-t pt-4">
              <Button
                type="submit"
                disabled={
                  isRegistering ||
                  !selectedTeamId ||
                  Boolean(
                    selectedTeamGeoEligibility &&
                      !selectedTeamGeoEligibility.eligible
                  )
                }
                className="gap-1.5 font-semibold"
              >
                {isRegistering ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Processando Inscrição...</span>
                  </>
                ) : (
                  <>
                    <Shield className="h-4 w-4" />
                    <span>
                      {championship.registrationFeeCents > 0
                        ? "Confirmar Inscrição e Gerar Pagamento"
                        : "Confirmar Inscrição Gratuita"}
                    </span>
                  </>
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Navegação por Abas */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "standings" ? "default" : "outline"}
          onClick={() => setActiveTab("standings")}
          className="gap-1.5"
        >
          <Trophy className="h-3.5 w-3.5" />
          <span>Classificação</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant={activeTab === "matches" ? "default" : "outline"}
          onClick={() => setActiveTab("matches")}
          className="gap-1.5"
        >
          <Swords className="h-3.5 w-3.5" />
          <span>Jogos & Chaves ({championship.matches.length})</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant={activeTab === "teams" ? "default" : "outline"}
          onClick={() => setActiveTab("teams")}
          className="gap-1.5"
        >
          <Users className="h-3.5 w-3.5" />
          <span>Equipes ({approvedRegistrations.length})</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant={activeTab === "rules" ? "default" : "outline"}
          onClick={() => setActiveTab("rules")}
          className="gap-1.5"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Regulamento</span>
        </Button>

        {isOrganizer && (
          <Button
            type="button"
            size="sm"
            variant={activeTab === "manage" ? "default" : "secondary"}
            onClick={() => setActiveTab("manage")}
            className="gap-1.5 font-semibold"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>
              Gerenciar Torneio
              {pendingApprovalRegistrations.length > 0
                ? ` (${pendingApprovalRegistrations.length})`
                : ""}
            </span>
          </Button>
        )}
      </div>

      {/* ABA 1: CLASSIFICAÇÃO */}
      {activeTab === "standings" && (
        <div className="space-y-5">
          {championship.standings.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                A tabela de classificação será exibida assim que o organizador
                gerar os confrontos do campeonato.
              </CardContent>
            </Card>
          ) : championship.groups.length > 0 ? (
            championship.groups.map((group) => {
              const groupRows = championship.standings.filter(
                (s) => s.groupId === group.id
              );
              return (
                <div key={group.id}>
                  {renderStandingsTable(group.name, groupRows)}
                </div>
              );
            })
          ) : (
            renderStandingsTable(
              "Classificação Geral",
              championship.standings
            )
          )}
        </div>
      )}

      {/* ABA 2: JOGOS E CHAVEAMENTO */}
      {activeTab === "matches" && (
        <div className="space-y-4">
          {championship.matches.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                Nenhuma partida gerada até o momento.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {championship.matches.map((match) => (
                <Card key={match.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {match.group && (
                          <Badge variant="secondary">{match.group.name}</Badge>
                        )}
                        {match.bracketStage && (
                          <Badge variant="outline">
                            {BRACKET_STAGE_LABELS[match.bracketStage] ??
                              match.bracketStage}
                          </Badge>
                        )}
                        {typeof match.roundNumber === "number" && (
                          <span className="text-muted-foreground">
                            Rodada {match.roundNumber}
                          </span>
                        )}
                      </div>

                      <Badge
                        variant={
                          match.status === "FINISHED" ? "secondary" : "default"
                        }
                        className="text-[11px]"
                      >
                        {MATCH_STATUS_LABELS[match.status] ?? match.status}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="py-3">
                    <div className="grid grid-cols-3 items-center gap-2 text-center">
                      <div className="truncate text-sm font-bold">
                        {match.homeTeam?.name ?? "A definir"}
                      </div>

                      <div className="rounded-lg border bg-muted/30 px-2.5 py-1.5 font-mono text-base font-extrabold">
                        {match.homeScore ?? "-"} x {match.awayScore ?? "-"}
                        {match.homePenaltyScore !== null &&
                          match.awayPenaltyScore !== null && (
                            <span className="block text-[10px] font-normal text-primary">
                              ({match.homePenaltyScore} x{" "}
                              {match.awayPenaltyScore} pên.)
                            </span>
                          )}
                      </div>

                      <div className="truncate text-sm font-bold">
                        {match.awayTeam?.name ?? "A definir"}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>{formatDate(match.scheduledAt, true)}</span>
                      {match.venue && <span>{match.venue.name}</span>}
                    </div>
                  </CardContent>

                  <CardFooter className="border-t pt-2.5">
                    <Link
                      href={`/matches/${match.id}`}
                      className={cn(
                        buttonVariants({
                          variant:
                            isOrganizer && match.status !== "FINISHED"
                              ? "default"
                              : "outline",
                          size: "sm",
                        }),
                        "w-full gap-1.5 text-xs font-semibold"
                      )}
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      <span>
                        {isOrganizer && match.status !== "FINISHED"
                          ? "Lançar Súmula / Placar"
                          : "Ver Detalhes e Súmula"}
                      </span>
                    </Link>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: EQUIPES INSCRITAS */}
      {activeTab === "teams" && (
        <div className="space-y-4">
          {championship.registrations.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                Nenhuma equipe inscrita até o momento.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {championship.registrations.map((reg) => {
                const statusMeta = REGISTRATION_STATUS_META[reg.status] ?? {
                  label: reg.status,
                  variant: "outline" as const,
                };

                return (
                  <Card key={reg.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-xs font-bold text-primary">
                            {reg.team.logoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={reg.team.logoUrl}
                                alt={reg.team.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              reg.team.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div>
                            <Link
                              href={`/teams/${reg.team.id}`}
                              className="text-sm font-bold hover:underline"
                            >
                              {reg.team.name}
                            </Link>
                            <p className="text-xs text-muted-foreground">
                              {reg.team.city}/{reg.team.state} •{" "}
                              {reg.team.ratingPoints} pts
                            </p>
                          </div>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-wrap items-center gap-1.5 pt-0">
                      <Badge variant={statusMeta.variant} className="text-xs">
                        {statusMeta.label}
                      </Badge>
                      {reg.team.isUniversityAthletic && (
                        <Badge variant="outline" className="text-xs">
                          Atlética
                        </Badge>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ABA 4: REGULAMENTO */}
      {activeTab === "rules" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Regulamento e Critérios de Pontuação
            </CardTitle>
            <CardDescription>
              Vitória: <strong>{championship.pointsWin} pts</strong> • Empate:{" "}
              <strong>{championship.pointsDraw} pts</strong> • Derrota:{" "}
              <strong>{championship.pointsLoss} pts</strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {championship.rulesText ? (
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {championship.rulesText}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                O organizador ainda não adicionou um texto detalhado de
                regulamento para este campeonato.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* ABA 5: PAINEL DO ORGANIZADOR */}
      {activeTab === "manage" && isOrganizer && (
        <div className="space-y-6">
          {/* Publicar Rascunho */}
          {championship.status === "DRAFT" && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle className="text-base">
                  Publicar Campeonato e Abrir Inscrições
                </CardTitle>
                <CardDescription>
                  Este torneio ainda está salvo como rascunho. Publique-o para
                  permitir que capitães inscrevam suas equipes.
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={handlePublishChampionship}
                  className="gap-1.5 font-semibold"
                >
                  {isUpdatingStatus ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  <span>Abrir Inscrições Agora</span>
                </Button>
              </CardFooter>
            </Card>
          )}

          {/* Aprovação de Inscrições */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Análise de Inscrições ({pendingApprovalRegistrations.length}{" "}
                pendentes)
              </CardTitle>
              <CardDescription>
                Aprove ou recuse as equipes inscritas antes de gerar a tabela
                oficial.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              {pendingApprovalRegistrations.length === 0 ? (
                <p className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                  Nenhuma inscrição aguardando análise no momento.
                </p>
              ) : (
                pendingApprovalRegistrations.map((reg) => (
                  <div
                    key={reg.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold">{reg.team.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {reg.team.city}/{reg.team.state} • Rating{" "}
                        {reg.team.ratingPoints}
                        {reg.notes ? ` • Obs.: "${reg.notes}"` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={reviewingRegId === reg.id}
                        onClick={() =>
                          handleReviewRegistration(reg.id, "APPROVE")
                        }
                        className="gap-1 font-semibold"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Aprovar</span>
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={reviewingRegId === reg.id}
                        onClick={() =>
                          handleReviewRegistration(reg.id, "REJECT")
                        }
                        className="gap-1 font-semibold"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Recusar</span>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Geração de Tabela e Chaves */}
          {championship.status === "OPEN_REGISTRATION" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Gerar Tabela e Iniciar Campeonato
                </CardTitle>
                <CardDescription>
                  Equipes aprovadas:{" "}
                  <strong>
                    {approvedRegistrations.length} / {championship.maxTeams}
                  </strong>{" "}
                  (mínimo exigido: {championship.minTeams}).
                </CardDescription>
              </CardHeader>

              <CardContent className="grid gap-4 sm:grid-cols-2">
                {championship.format === "GROUP_KNOCKOUT" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="groupCount">Número de Grupos</Label>
                    <Input
                      id="groupCount"
                      type="number"
                      min={2}
                      max={8}
                      value={groupCount}
                      onChange={(e) => setGroupCount(Number(e.target.value))}
                      disabled={isGeneratingSchedule}
                    />
                  </div>
                )}

                {(championship.format === "LEAGUE" ||
                  championship.format === "GROUP_KNOCKOUT") && (
                  <div className="space-y-1.5">
                    <Label htmlFor="roundRobinLegs">Turnos</Label>
                    <select
                      id="roundRobinLegs"
                      value={roundRobinLegs}
                      onChange={(e) =>
                        setRoundRobinLegs(Number(e.target.value) as 1 | 2)
                      }
                      disabled={isGeneratingSchedule}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    >
                      <option value={1}>Turno Único (Ida)</option>
                      <option value={2}>Turno e Returno (Ida e Volta)</option>
                    </select>
                  </div>
                )}

                <div className="flex flex-col justify-center gap-2 text-xs sm:col-span-2">
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={shuffleTeams}
                      onChange={(e) => setShuffleTeams(e.target.checked)}
                      disabled={isGeneratingSchedule}
                    />
                    <span>Sortear cabeças de chave aleatoriamente</span>
                  </label>

                  {championship.format !== "LEAGUE" && (
                    <label className="flex cursor-pointer items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={includeThirdPlaceMatch}
                        onChange={(e) =>
                          setIncludeThirdPlaceMatch(e.target.checked)
                        }
                        disabled={isGeneratingSchedule}
                      />
                      <span>Incluir disputa de 3º lugar no mata-mata</span>
                    </label>
                  )}
                </div>
              </CardContent>

              <CardFooter className="border-t pt-4">
                <Button
                  type="button"
                  disabled={
                    isGeneratingSchedule ||
                    approvedRegistrations.length < championship.minTeams
                  }
                  onClick={handleGenerateSchedule}
                  className="gap-1.5 font-semibold"
                >
                  {isGeneratingSchedule ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Gerando Confrontos...</span>
                    </>
                  ) : (
                    <>
                      <Flame className="h-4 w-4" />
                      <span>Encerrar Inscrições e Gerar Tabela</span>
                    </>
                  )}
                </Button>
              </CardFooter>
            </Card>
          )}

          {/* Avançar Fase de Grupos -> Mata-Mata */}
          {canAdvanceToKnockout && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle className="text-base">
                  Avançar para a Fase Eliminatória (Mata-Mata)
                </CardTitle>
                <CardDescription>
                  Todas as partidas da fase de grupos foram concluídas. Gere o
                  cruzamento olímpico agora.
                </CardDescription>
              </CardHeader>

              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="qualifiersPerGroup">
                    Classificados por Grupo
                  </Label>
                  <Input
                    id="qualifiersPerGroup"
                    type="number"
                    min={1}
                    max={4}
                    value={qualifiersPerGroup}
                    onChange={(e) =>
                      setQualifiersPerGroup(Number(e.target.value))
                    }
                    disabled={isAdvancingKnockout}
                  />
                </div>
              </CardContent>

              <CardFooter className="border-t pt-4">
                <Button
                  type="button"
                  disabled={isAdvancingKnockout}
                  onClick={handleAdvanceToKnockout}
                  className="gap-1.5 font-semibold"
                >
                  {isAdvancingKnockout ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Swords className="h-4 w-4" />
                  )}
                  <span>Gerar Chaves do Mata-Mata</span>
                </Button>
              </CardFooter>
            </Card>
          )}

          {/* Encerrar Campeonato */}
          {championship.status === "IN_PROGRESS" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Encerrar Campeonato Oficialmente
                </CardTitle>
                <CardDescription>
                  Consagra a equipe campeã (líder dos pontos corridos ou
                  vencedora da final) e distribui os distintivos oficiais aos
                  atletas.
                </CardDescription>
              </CardHeader>

              <CardFooter>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isFinalizingChamp}
                  onClick={handleFinalizeChampionship}
                  className="gap-1.5 font-semibold"
                >
                  {isFinalizingChamp ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trophy className="h-4 w-4" />
                  )}
                  <span>Finalizar Torneio e Consagrar Campeão</span>
                </Button>
              </CardFooter>
            </Card>
          )}

          {/* Impulsionar Campeonato (Boost) */}
          <Card className="border-amber-500/40">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500" />
                <CardTitle className="text-base">
                  Impulsionar Campeonato na Região (Boost Local)
                </CardTitle>
              </div>
              <CardDescription>
                Destaque seu campeonato no topo do Feed e da busca em{" "}
                <strong>
                  {championship.city}/{championship.state}
                </strong>{" "}
                para atrair mais equipes.
              </CardDescription>
            </CardHeader>

            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="boostDays">Duração da Campanha</Label>
                <select
                  id="boostDays"
                  value={boostDays}
                  onChange={(e) => setBoostDays(Number(e.target.value))}
                  disabled={isCreatingBoost}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value={3}>3 dias (R$ 59,70)</option>
                  <option value={7}>7 dias (R$ 139,30)</option>
                  <option value={15}>15 dias (R$ 298,50)</option>
                  <option value={30}>30 dias (R$ 597,00)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="boostPaymentMethod">Forma de Pagamento</Label>
                <select
                  id="boostPaymentMethod"
                  value={boostPaymentMethod}
                  onChange={(e) =>
                    setBoostPaymentMethod(
                      e.target.value as "PIX" | "CREDIT_CARD"
                    )
                  }
                  disabled={isCreatingBoost}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="PIX">Pix Instantâneo</option>
                  <option value="CREDIT_CARD">Cartão de Crédito</option>
                </select>
              </div>
            </CardContent>

            <CardFooter className="border-t pt-4">
              <Button
                type="button"
                disabled={isCreatingBoost}
                onClick={handleCreateBoost}
                className="gap-1.5 font-semibold"
              >
                {isCreatingBoost ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>Contratar Destaque Local</span>
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </div>
  );
}