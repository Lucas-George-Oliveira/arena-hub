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
  Loader2,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import {
  moderateBoostCampaignAction,
  moderateUserBanAction,
  refundTransactionAction,
  updatePlatformConfigAction,
  verifyVenueAction,
} from "@/actions/admin.actions";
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
}: AdminDashboardClientProps) {
  const router = useRouter();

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
                      <span className="text-muted-foreground">{tx.type}</span>
                    </div>
                    <p className="text-muted-foreground">
                      Pagador: {tx.payer.fullName} ({tx.payer.email}) • Taxa
                      Plataforma: {formatCurrencyBRL(tx.platformFeeCents)} •{" "}
                      {formatDateTimeBR(tx.createdAt)}
                    </p>
                  </div>

                  {tx.status === "PAID" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleRefundTransaction(tx.id)}
                      className="h-7 shrink-0 gap-1 text-xs text-destructive hover:text-destructive"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      <span>Estornar</span>
                    </Button>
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
    </div>
  );
}