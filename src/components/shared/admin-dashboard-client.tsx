"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  Coins,
  CreditCard,
  ExternalLink,
  LifeBuoy,
  Loader2,
  Newspaper,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Users,
} from "lucide-react";
import {
  adminDeleteFeedPostAction,
  moderateBoostCampaignAction,
  moderateSupportTicketAction,
  moderateUserBanAction,
  refundTransactionAction,
  releaseEscrowTransactionAction,
  resolveVerificationRequestAction,
  updatePlatformConfigAction,
  verifyVenueAction,
} from "@/actions/admin.actions";
import { getVerificationDocSignedUrlAction } from "@/actions/verification.actions";
import { SupportTicketStatus } from "@/generated/prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export interface AdminEngagementMetrics {
  totalUsers: number;
  bannedUsers: number;
  totalTeams: number;
  totalVenues: number;
  unverifiedVenues: number;
  activeChampionships: number;
  finishedMatches: number;
  activeBoostsCount: number;
}

export interface AdminFinancialMetrics {
  totalPaidTransactions: number;
  grossVolumeCents: number;
  totalPlatformRevenueCents: number;
  organizerPayoutsCents: number;
  registrationFeesRevenueCents: number;
  boostsRevenueCents: number;
}

export interface AdminPlatformConfigData {
  registrationFeePercent: number;
  minRegistrationFeeCents: number;
  boostDailyPriceCents: number;
  updatedAt: string;
}

export interface AdminVenueModerationItem {
  id: string;
  name: string;
  city: string;
  state: string;
  address: string;
  isVerified: boolean;
  createdAt: string;
  owner: {
    id: string;
    fullName: string;
    username: string;
  };
}

export interface AdminUserModerationItem {
  id: string;
  fullName: string;
  username: string;
  email: string;
  city: string;
  state: string;
  role: string;
  isBanned: boolean;
  createdAt: string;
}

export interface AdminBoostModerationItem {
  id: string;
  targetType: string;
  status: string;
  durationDays: number;
  endsAt: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
  };
  championship: {
    id: string;
    name: string;
    city: string;
    state: string;
  } | null;
  venue: {
    id: string;
    name: string;
    city: string;
    state: string;
  } | null;
}

export interface AdminTransactionItem {
  id: string;
  type: string;
  status: string;
  escrowStatus?: string;
  grossAmountCents: number;
  platformFeeCents: number;
  netAmountCents: number;
  createdAt: string;
  payer: {
    id: string;
    fullName: string;
    username: string;
    email: string;
  };
  recipientUser: {
    id: string;
    fullName: string;
    username: string;
  } | null;
  championshipName?: string | null;
}

export interface AdminVerificationItem {
  id: string;
  type: string;
  status: string;
  legalName: string;
  documentNumber: string;
  phone: string;
  city: string;
  state: string;
  address: string | null;
  notes: string | null;
  rejectionReason: string | null;
  hasProof: boolean;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
    email: string;
  };
}

export interface AdminSupportTicketItem {
  id: string;
  category: string;
  subject: string;
  description: string;
  status: string;
  adminResponse: string | null;
  transactionId: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
    email: string;
  };
}

export interface AdminFeedPostItem {
  id: string;
  title: string;
  content: string;
  city: string;
  state: string;
  createdAt: string;
  author: {
    id: string;
    fullName: string;
    username: string;
  };
}

interface AdminDashboardClientProps {
  currentAdminId: string;
  engagement: AdminEngagementMetrics;
  financials: AdminFinancialMetrics;
  platformConfig: AdminPlatformConfigData;
  venues: AdminVenueModerationItem[];
  users: AdminUserModerationItem[];
  boostCampaigns: AdminBoostModerationItem[];
  transactions: AdminTransactionItem[];
  verificationRequests?: AdminVerificationItem[];
  supportTickets?: AdminSupportTicketItem[];
  feedPosts?: AdminFeedPostItem[];
}

function formatCurrencyBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

function formatDateTimeBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function AdminDashboardClient({
  currentAdminId,
  engagement,
  financials,
  platformConfig,
  venues,
  users,
  boostCampaigns,
  transactions,
  verificationRequests = [],
  supportTickets = [],
  feedPosts = [],
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [rejectionReasons, setRejectionReasons] = useState<
    Record<string, string>
  >({});
  const [ticketResponses, setTicketResponses] = useState<
    Record<string, string>
  >({});
  const [ticketStatuses, setTicketStatuses] = useState<
    Record<string, SupportTicketStatus>
  >({});

  const [feePercent, setFeePercent] = useState(
    String(platformConfig.registrationFeePercent)
  );
  const [minFeeReais, setMinFeeReais] = useState(
    (platformConfig.minRegistrationFeeCents / 100).toFixed(2)
  );
  const [boostDailyReais, setBoostDailyReais] = useState(
    (platformConfig.boostDailyPriceCents / 100).toFixed(2)
  );

  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSaveConfig(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingConfig(true);

    try {
      const parsedPercent = Number(feePercent.replace(",", "."));
      const parsedMinCents = Math.round(
        Number(minFeeReais.replace(",", ".")) * 100
      );
      const parsedBoostCents = Math.round(
        Number(boostDailyReais.replace(",", ".")) * 100
      );

      if (
        Number.isNaN(parsedPercent) ||
        Number.isNaN(parsedMinCents) ||
        Number.isNaN(parsedBoostCents)
      ) {
        setErrorMessage("Informe valores numéricos válidos nas taxas.");
        return;
      }

      const result = await updatePlatformConfigAction({
        registrationFeePercent: parsedPercent,
        minRegistrationFeeCents: parsedMinCents,
        boostDailyPriceCents: parsedBoostCents,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage("Parâmetros globais de monetização atualizados.");
      router.refresh();
    } finally {
      setIsSavingConfig(false);
    }
  }

  async function handleToggleVenueVerification(
    venueId: string,
    nextVerified: boolean
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`venue-${venueId}`);

    try {
      const result = await verifyVenueAction({
        venueId,
        isVerified: nextVerified,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        nextVerified
          ? "Selo de arena verificada concedido."
          : "Selo de verificação revogado."
      );
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleModerateBoost(
    boostCampaignId: string,
    decision: "APPROVE" | "REJECT"
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`boost-${boostCampaignId}`);

    try {
      const result = await moderateBoostCampaignAction({
        boostCampaignId,
        decision,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        decision === "APPROVE"
          ? "Campanha de Boost ativada manualmente."
          : "Campanha de Boost rejeitada/encerrada."
      );
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleToggleUserBan(targetUserId: string, nextBan: boolean) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`user-${targetUserId}`);

    try {
      const result = await moderateUserBanAction({
        targetUserId,
        isBanned: nextBan,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        nextBan
          ? "Conta de usuário suspensa com sucesso."
          : "Acesso do usuário reativado."
      );
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleRefundTransaction(transactionId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`tx-${transactionId}`);

    try {
      const result = await refundTransactionAction({ transactionId });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage("Transação estornada e status sincronizado.");
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleReleaseEscrow(transactionId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`release-${transactionId}`);
    try {
      const res = await releaseEscrowTransactionAction(transactionId);
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      setSuccessMessage("Custódia liberada para o organizador.");
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleOpenVerificationDoc(requestId: string) {
    setErrorMessage(null);
    setBusyActionKey(`doc-${requestId}`);
    try {
      const res = await getVerificationDocSignedUrlAction(requestId);
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      window.open(res.data.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleResolveVerification(
    requestId: string,
    decision: "APPROVE" | "REJECT"
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`ver-${requestId}`);
    try {
      const res = await resolveVerificationRequestAction({
        requestId,
        decision,
        rejectionReason: rejectionReasons[requestId] ?? null,
      });
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      setSuccessMessage(
        decision === "APPROVE"
          ? "Credenciamento aprovado e perfil desbloqueado!"
          : "Solicitação de credenciamento recusada."
      );
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleSaveTicketModeration(
    ticketId: string,
    defaultStatus: string
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`ticket-${ticketId}`);
    try {
      const status =
        ticketStatuses[ticketId] ??
        (SupportTicketStatus.RESOLVED as SupportTicketStatus);
      const adminResponse = ticketResponses[ticketId] ?? "";
      const res = await moderateSupportTicketAction({
        ticketId,
        status: status || (defaultStatus as SupportTicketStatus),
        adminResponse,
      });
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      setSuccessMessage("Resposta ao chamado registrada!");
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  async function handleDeleteFeedPost(postId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyActionKey(`post-${postId}`);
    try {
      const res = await adminDeleteFeedPostAction(postId);
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      setSuccessMessage("Publicação removida pela moderação.");
      router.refresh();
    } finally {
      setBusyActionKey(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">
              Painel Super Admin • Arena Hub
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Indicadores financeiros, regras de split/taxas, verificação de
            arenas e moderação da plataforma.
          </p>
        </div>
      </div>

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

      {/* Métricas Financeiras */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Coins className="h-3.5 w-3.5 text-primary" />
              <span>Receita Líquida Plataforma</span>
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatCurrencyBRL(financials.totalPlatformRevenueCents)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Taxas Inscrição:{" "}
            {formatCurrencyBRL(financials.registrationFeesRevenueCents)} •
            Boosts: {formatCurrencyBRL(financials.boostsRevenueCents)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <CreditCard className="h-3.5 w-3.5 text-primary" />
              <span>Volume Bruto Transacionado</span>
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold">
              {formatCurrencyBRL(financials.grossVolumeCents)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {financials.totalPaidTransactions} pagamentos confirmados • Repasse
            Organizadores: {formatCurrencyBRL(financials.organizerPayoutsCents)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Users className="h-3.5 w-3.5 text-primary" />
              <span>Comunidade e Equipes</span>
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold">
              {engagement.totalUsers} usuários
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {engagement.totalTeams} equipes • {engagement.bannedUsers}{" "}
            suspensos
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Trophy className="h-3.5 w-3.5 text-primary" />
              <span>Operação Esportiva</span>
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold">
              {engagement.activeChampionships} torneios
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {engagement.finishedMatches} jogos encerrados •{" "}
            {engagement.totalVenues} arenas ({engagement.unverifiedVenues}{" "}
            pendentes) • {engagement.activeBoostsCount} boosts ativos
          </CardContent>
        </Card>
      </div>

      {/* Parâmetros de Monetização */}
      <Card>
        <form onSubmit={handleSaveConfig}>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Parâmetros Globais de Monetização
              </CardTitle>
            </div>
            <CardDescription>
              Última atualização em {formatDateTimeBR(platformConfig.updatedAt)}
            </CardDescription>
          </CardHeader>

          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="cfgFeePercent">
                Taxa sobre Inscrições (%)
              </Label>
              <Input
                id="cfgFeePercent"
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={feePercent}
                onChange={(e) => setFeePercent(e.target.value)}
                disabled={isSavingConfig}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cfgMinFee">Taxa Mínima Fixa (R$)</Label>
              <Input
                id="cfgMinFee"
                type="number"
                step="0.01"
                min="0"
                value={minFeeReais}
                onChange={(e) => setMinFeeReais(e.target.value)}
                disabled={isSavingConfig}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cfgBoostDaily">Diária do Boost Local (R$)</Label>
              <Input
                id="cfgBoostDaily"
                type="number"
                step="0.01"
                min="1"
                value={boostDailyReais}
                onChange={(e) => setBoostDailyReais(e.target.value)}
                disabled={isSavingConfig}
              />
            </div>
          </CardContent>

          <CardFooter className="border-t pt-4">
            <Button
              type="submit"
              size="sm"
              disabled={isSavingConfig}
              className="font-semibold"
            >
              {isSavingConfig ? (
                <>
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                "Salvar Regras Financeiras"
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Moderação de Arenas e Campanhas de Boost */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Verificação de Arenas ({venues.length})
              </CardTitle>
            </div>
            <CardDescription>
              Conceda ou revogue o selo oficial das quadras cadastradas.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {venues.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhuma arena cadastrada.
              </p>
            ) : (
              venues.map((venue) => {
                const isBusy = busyActionKey === `venue-${venue.id}`;
                return (
                  <div
                    key={venue.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/venues/${venue.id}`}
                          className="font-bold hover:underline"
                        >
                          {venue.name}
                        </Link>
                        {venue.isVerified && (
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                      </div>
                      <p className="text-muted-foreground">
                        {venue.city}/{venue.state} • Resp.:{" "}
                        {venue.owner.fullName}
                      </p>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant={venue.isVerified ? "outline" : "default"}
                      disabled={isBusy}
                      onClick={() =>
                        handleToggleVenueVerification(
                          venue.id,
                          !venue.isVerified
                        )
                      }
                      className="h-7 shrink-0 text-xs"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : venue.isVerified ? (
                        "Revogar Selo"
                      ) : (
                        "Verificar Arena"
                      )}
                    </Button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <CardTitle className="text-base">
                Campanhas de Impulsionamento ({boostCampaigns.length})
              </CardTitle>
            </div>
            <CardDescription>
              Aprove manualmente ou encerre destaques locais ativos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {boostCampaigns.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhuma campanha de Boost registrada.
              </p>
            ) : (
              boostCampaigns.map((camp) => {
                const isBusy = busyActionKey === `boost-${camp.id}`;
                const targetLabel =
                  camp.championship?.name ??
                  camp.venue?.name ??
                  camp.targetType;
                return (
                  <div
                    key={camp.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold">{targetLabel}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {camp.status}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">
                        {camp.durationDays} dias • por @{camp.user.username}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {camp.status !== "ACTIVE" && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            handleModerateBoost(camp.id, "APPROVE")
                          }
                          className="h-7 text-xs"
                        >
                          Ativar
                        </Button>
                      )}
                      {camp.status === "ACTIVE" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() => handleModerateBoost(camp.id, "REJECT")}
                          className="h-7 text-xs"
                        >
                          Encerrar
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Transações Financeiras Recentes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Transações Financeiras Recentes ({transactions.length})
          </CardTitle>
          <CardDescription>
            Histórico de inscrições e impulsionamentos com opção de estorno.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {transactions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma transação registrada.
            </p>
          ) : (
            transactions.map((tx) => {
              const isBusy = busyActionKey === `tx-${tx.id}`;
              return (
                <div
                  key={tx.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">
                        {formatCurrencyBRL(tx.grossAmountCents)}
                      </span>
                      <Badge
                        variant={
                          tx.status === "PAID"
                            ? "default"
                            : tx.status === "REFUNDED"
                              ? "destructive"
                              : "outline"
                        }
                        className="text-[10px]"
                      >
                        {tx.status}
                      </Badge>
                      {tx.escrowStatus && tx.escrowStatus !== "NONE" && (
                        <Badge variant="secondary" className="text-[10px]">
                          Custódia: {tx.escrowStatus}
                        </Badge>
                      )}
                      <span className="text-muted-foreground">{tx.type}</span>
                    </div>
                    <p className="text-muted-foreground">
                      Pagador: {tx.payer.fullName} ({tx.payer.email}) • Taxa
                      Plataforma: {formatCurrencyBRL(tx.platformFeeCents)} •{" "}
                      {formatDateTimeBR(tx.createdAt)}
                      {tx.championshipName ? ` • ${tx.championshipName}` : ""}
                    </p>
                  </div>

                  {tx.status === "PAID" && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {(tx.escrowStatus === "HELD_IN_ESCROW" ||
                        tx.escrowStatus === "DISPUTED") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busyActionKey === `release-${tx.id}`}
                          onClick={() => handleReleaseEscrow(tx.id)}
                          className="h-7 gap-1 text-xs"
                        >
                          <Unlock className="h-3 w-3" />
                          <span>Liberar Custódia</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleRefundTransaction(tx.id)}
                        className="h-7 gap-1 text-xs text-destructive hover:text-destructive"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        <span>Estornar</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Moderação de Usuários */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Usuários Recentes & Moderação ({users.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {users.map((item) => {
            const isBusy = busyActionKey === `user-${item.id}`;
            const isSelf = item.id === currentAdminId;

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/profile/${item.id}`}
                      className="font-bold hover:underline"
                    >
                      {item.fullName}
                    </Link>
                    <span className="text-muted-foreground">
                      @{item.username}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {item.role}
                    </Badge>
                    {item.isBanned && (
                      <Badge variant="destructive" className="text-[10px]">
                        SUSPENSO
                      </Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    {item.email} • {item.city}/{item.state}
                  </p>
                </div>

                {!isSelf && (
                  <Button
                    type="button"
                    size="sm"
                    variant={item.isBanned ? "outline" : "destructive"}
                    disabled={isBusy}
                    onClick={() =>
                      handleToggleUserBan(item.id, !item.isBanned)
                    }
                    className="h-7 shrink-0 gap-1 text-xs"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Ban className="h-3 w-3" />
                    )}
                    <span>{item.isBanned ? "Reativar" : "Suspender"}</span>
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Fila de Credenciamento (Organizadores & Arenas) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Solicitações de Credenciamento ({verificationRequests.length})
          </CardTitle>
          <CardDescription>
            Valide CPF/CNPJ, telefone e comprovante antes de liberar a criação
            de campeonatos e arenas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {verificationRequests.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma solicitação de credenciamento pendente ou recente.
            </p>
          ) : (
            verificationRequests.map((vr) => {
              const isBusy = busyActionKey === `ver-${vr.id}`;
              return (
                <div
                  key={vr.id}
                  className="space-y-2.5 rounded-lg border p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        {vr.legalName} (@{vr.user.username})
                      </p>
                      <p className="text-muted-foreground">
                        Tipo:{" "}
                        {vr.type === "ORGANIZER"
                          ? "Organizador"
                          : "Dono de Arena"}{" "}
                        • CPF/CNPJ: {vr.documentNumber} • Tel: {vr.phone} •{" "}
                        {vr.city}/{vr.state}
                      </p>
                      {vr.address && (
                        <p className="text-muted-foreground">
                          End.: {vr.address}
                        </p>
                      )}
                      {vr.notes && (
                        <p className="mt-1 text-muted-foreground">
                          Obs.: {vr.notes}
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
                      {vr.status}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {vr.hasProof && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenVerificationDoc(vr.id)}
                        disabled={busyActionKey === `doc-${vr.id}`}
                        className="h-7 gap-1 text-xs"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ver Comprovante Privado
                      </Button>
                    )}

                    {vr.status === "PENDING" && (
                      <>
                        <Input
                          placeholder="Motivo caso recuse..."
                          value={rejectionReasons[vr.id] ?? ""}
                          onChange={(e) =>
                            setRejectionReasons((prev) => ({
                              ...prev,
                              [vr.id]: e.target.value,
                            }))
                          }
                          className="h-7 max-w-xs text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            handleResolveVerification(vr.id, "APPROVE")
                          }
                          className="h-7 text-xs"
                        >
                          Aprovar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() =>
                            handleResolveVerification(vr.id, "REJECT")
                          }
                          className="h-7 text-xs"
                        >
                          Recusar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Chamados de Suporte & Disputas */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LifeBuoy className="h-4 w-4 text-primary" />
            Chamados de Suporte & Disputas ({supportTickets.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {supportTickets.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhum chamado de suporte registrado.
            </p>
          ) : (
            supportTickets.map((st) => {
              const isBusy = busyActionKey === `ticket-${st.id}`;
              return (
                <div
                  key={st.id}
                  className="space-y-2 rounded-lg border p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{st.subject}</p>
                      <p className="text-muted-foreground">
                        {st.category} • por {st.user.fullName} (@
                        {st.user.username}) • {formatDateTimeBR(st.createdAt)}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {st.status}
                    </Badge>
                  </div>
                  <p className="whitespace-pre-wrap text-muted-foreground">
                    {st.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={
                        ticketStatuses[st.id] ??
                        (st.status === "OPEN" ? "RESOLVED" : st.status)
                      }
                      onChange={(e) =>
                        setTicketStatuses((prev) => ({
                          ...prev,
                          [st.id]: e.target.value as SupportTicketStatus,
                        }))
                      }
                      className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="IN_REVIEW">Em Análise</option>
                      <option value="RESOLVED">Resolvido</option>
                      <option value="CLOSED">Encerrado</option>
                    </select>
                    <Input
                      placeholder="Resposta oficial para o usuário..."
                      value={
                        ticketResponses[st.id] ?? st.adminResponse ?? ""
                      }
                      onChange={(e) =>
                        setTicketResponses((prev) => ({
                          ...prev,
                          [st.id]: e.target.value,
                        }))
                      }
                      className="h-8 flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() =>
                        handleSaveTicketModeration(st.id, st.status)
                      }
                      className="h-8 text-xs"
                    >
                      Responder
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Moderação de Publicações do Feed */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Newspaper className="h-4 w-4 text-primary" />
            Moderação do Feed ({feedPosts.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {feedPosts.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma publicação recente.
            </p>
          ) : (
            feedPosts.map((fp) => (
              <div
                key={fp.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">{fp.title}</p>
                  <p className="truncate text-muted-foreground">
                    por @{fp.author.username} • {fp.city}/{fp.state} •{" "}
                    {fp.content}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busyActionKey === `post-${fp.id}`}
                  onClick={() => handleDeleteFeedPost(fp.id)}
                  className="h-7 shrink-0 gap-1 text-xs text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}