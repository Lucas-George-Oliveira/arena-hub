"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MapPin,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import { recordChampionshipMatchResultAction } from "@/actions/championship.actions";
import { recordFriendlyResultAction } from "@/actions/friendly.actions";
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
import type {
  ParsedSportStatSchema,
  SportScoringType,
} from "@/lib/sports/sport-schema";
import { cn } from "@/lib/utils";

export interface MatchRosterPlayerItem {
  userId: string;
  teamId: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  position: string | null;
  jerseyNumber: number | null;
}

export interface MatchRecordedStatItem {
  id: string;
  userId: string;
  teamId: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  attended: boolean;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  setsWon: number;
  yellowCards: number;
  redCards: number;
  isMvp: boolean;
}

export interface MatchVenueOption {
  id: string;
  name: string;
  neighborhood: string | null;
}

export interface MatchDetailData {
  id: string;
  type: string;
  status: string;
  roundNumber: number | null;
  bracketStage: string | null;
  scheduledAt: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homePenaltyScore: number | null;
  awayPenaltyScore: number | null;
  scoresheetNotes: string | null;
  challengeNotes: string | null;
  verifiedByOrganizer: boolean;
  sport: {
    id: string;
    name: string;
    scoringType: SportScoringType;
    statSchema: ParsedSportStatSchema;
  };
  venue: { id: string; name: string; address: string } | null;
  championship: { id: string; name: string } | null;
  homeTeam: { id: string; name: string; logoUrl: string | null } | null;
  awayTeam: { id: string; name: string; logoUrl: string | null } | null;
  mvpPlayer: { id: string; fullName: string; username: string } | null;
  homeRoster: MatchRosterPlayerItem[];
  awayRoster: MatchRosterPlayerItem[];
  recordedStats: MatchRecordedStatItem[];
}

interface MatchDetailClientProps {
  match: MatchDetailData;
  canRecordResult: boolean;
  localVenues: MatchVenueOption[];
}

interface PlayerStatFormRow {
  userId: string;
  teamId: string;
  fullName: string;
  username: string;
  position: string | null;
  jerseyNumber: number | null;
  attended: boolean;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  setsWon: number;
  yellowCards: number;
  redCards: number;
}

const STATUS_LABELS: Record<string, string> = {
  SCHEDULED: "Agendada",
  IN_PROGRESS: "Em Andamento",
  FINISHED: "Finalizada",
  WO: "Encerrada (W.O.)",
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

function formatDateTime(iso: string | null): string {
  if (!iso) return "Data a combinar";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Data a combinar";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function buildInitialRosterStats(
  roster: MatchRosterPlayerItem[]
): PlayerStatFormRow[] {
  return roster.map((player) => ({
    userId: player.userId,
    teamId: player.teamId,
    fullName: player.fullName,
    username: player.username,
    position: player.position,
    jerseyNumber: player.jerseyNumber,
    attended: true,
    goalsOrPoints: 0,
    assists: 0,
    savesOrBlocks: 0,
    setsWon: 0,
    yellowCards: 0,
    redCards: 0,
  }));
}

export function MatchDetailClient({
  match,
  canRecordResult,
  localVenues,
}: MatchDetailClientProps) {
  const router = useRouter();

  const [homeScore, setHomeScore] = useState<number>(match.homeScore ?? 0);
  const [awayScore, setAwayScore] = useState<number>(match.awayScore ?? 0);
  const [usePenalties, setUsePenalties] = useState<boolean>(false);
  const [homePenaltyScore, setHomePenaltyScore] = useState<number>(0);
  const [awayPenaltyScore, setAwayPenaltyScore] = useState<number>(0);
  const [isWalkover, setIsWalkover] = useState<boolean>(false);
  const [venueId, setVenueId] = useState<string>(match.venue?.id ?? "");
  const [mvpPlayerId, setMvpPlayerId] = useState<string>("");
  const [scoresheetNotes, setScoresheetNotes] = useState<string>("");

  const [homeStats, setHomeStats] = useState<PlayerStatFormRow[]>(() =>
    buildInitialRosterStats(match.homeRoster)
  );
  const [awayStats, setAwayStats] = useState<PlayerStatFormRow[]>(() =>
    buildInitialRosterStats(match.awayRoster)
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isChampionship = match.type === "CHAMPIONSHIP";
  const isKnockout =
    isChampionship &&
    match.bracketStage !== null &&
    match.bracketStage !== "GROUP";

  const isFinished =
    match.status === "FINISHED" || match.status === "WO";
  const statSchema = match.sport.statSchema;
  const allowPenalties = match.sport.scoringType !== "SETS";

  const backHref = match.championship
    ? `/championships/${match.championship.id}`
    : match.homeTeam
    ? `/teams/${match.homeTeam.id}`
    : "/feed";

  const backLabel = match.championship
    ? `Voltar para ${match.championship.name}`
    : match.homeTeam
    ? `Voltar para ${match.homeTeam.name}`
    : "Voltar para o Feed";

  const allAttendedPlayers = [...homeStats, ...awayStats].filter(
    (p) => p.attended
  );

  function updateStatRow(
    side: "HOME" | "AWAY",
    userId: string,
    patch: Partial<PlayerStatFormRow>
  ) {
    const updater = (rows: PlayerStatFormRow[]) =>
      rows.map((row) => (row.userId === userId ? { ...row, ...patch } : row));

    if (side === "HOME") {
      setHomeStats(updater);
    } else {
      setAwayStats(updater);
    }

    if (patch.attended === false && mvpPlayerId === userId) {
      setMvpPlayerId("");
    }
  }

  async function handleSubmitScoresheet(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (isKnockout && homeScore === awayScore && !usePenalties) {
      setErrorMessage(
        "Em partidas eliminatórias empatadas no tempo normal, marque a opção de pênaltis/desempate e informe o placar."
      );
      return;
    }

    if (usePenalties && homePenaltyScore === awayPenaltyScore) {
      setErrorMessage(
        "A disputa de pênaltis/desempate não pode terminar empatada."
      );
      return;
    }

    const combinedStats = [...homeStats, ...awayStats].map((row) => ({
      userId: row.userId,
      teamId: row.teamId,
      attended: row.attended,
      goalsOrPoints: Math.max(0, Number(row.goalsOrPoints) || 0),
      assists: Math.max(0, Number(row.assists) || 0),
      savesOrBlocks: Math.max(0, Number(row.savesOrBlocks) || 0),
      setsWon: Math.max(0, Number(row.setsWon) || 0),
      yellowCards: Math.max(0, Number(row.yellowCards) || 0),
      redCards: Math.max(0, Number(row.redCards) || 0),
      isMvp: Boolean(mvpPlayerId && mvpPlayerId === row.userId),
    }));

    setIsSubmitting(true);
    try {
      if (isChampionship) {
        const result = await recordChampionshipMatchResultAction({
          matchId: match.id,
          homeScore: Number(homeScore),
          awayScore: Number(awayScore),
          homePenaltyScore: usePenalties ? Number(homePenaltyScore) : null,
          awayPenaltyScore: usePenalties ? Number(awayPenaltyScore) : null,
          isWalkover,
          venueId: venueId.trim() ? venueId : undefined,
          mvpPlayerId: mvpPlayerId || null,
          scoresheetNotes: scoresheetNotes.trim() || null,
          playerStats: combinedStats,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }
      } else {
        const result = await recordFriendlyResultAction({
          matchId: match.id,
          homeScore: Number(homeScore),
          awayScore: Number(awayScore),
          venueId: venueId.trim() ? venueId : undefined,
          mvpPlayerId: mvpPlayerId || null,
          scoresheetNotes: scoresheetNotes.trim() || null,
          playerStats: combinedStats,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }
      }

      setSuccessMessage(
        "Súmula oficial salva com sucesso! Estatísticas, classificação e ranking atualizados."
      );
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  function renderEditableRosterTable(
    teamName: string,
    side: "HOME" | "AWAY",
    rows: PlayerStatFormRow[]
  ) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">{teamName}</h3>
          <span className="text-xs text-muted-foreground">
            {rows.filter((r) => r.attended).length}/{rows.length} presentes
          </span>
        </div>

        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed py-4 text-center text-xs text-muted-foreground">
            Nenhum atleta ativo cadastrado no elenco desta equipe.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Presença</th>
                  <th className="px-3 py-2 font-semibold">Atleta</th>
                  <th className="px-2 py-2 text-center font-semibold">
                    {statSchema.primaryScoreLabel}
                  </th>
                  <th className="px-2 py-2 text-center font-semibold">
                    {statSchema.assistsLabel}
                  </th>
                  <th className="px-2 py-2 text-center font-semibold">
                    {statSchema.defenseLabel}
                  </th>
                  {statSchema.hasSets && (
                    <th className="px-2 py-2 text-center font-semibold">
                      Sets
                    </th>
                  )}
                  {statSchema.hasCards && (
                    <>
                      <th className="px-2 py-2 text-center font-semibold">
                        CA
                      </th>
                      <th className="px-2 py-2 text-center font-semibold">
                        CV
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr
                    key={row.userId}
                    className={cn(
                      "transition-colors",
                      !row.attended && "bg-muted/20 opacity-60"
                    )}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={row.attended}
                        disabled={isSubmitting}
                        aria-label={`Presença de ${row.fullName}`}
                        onChange={(e) =>
                          updateStatRow(side, row.userId, {
                            attended: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-input"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-semibold">
                        {row.fullName}
                        {typeof row.jerseyNumber === "number"
                          ? ` (#${row.jerseyNumber})`
                          : ""}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        @{row.username}
                        {row.position ? ` • ${row.position}` : ""}
                      </p>
                    </td>
                    <td className="px-1.5 py-2 text-center">
                      <Input
                        type="number"
                        min={0}
                        max={200}
                        disabled={!row.attended || isSubmitting}
                        value={row.goalsOrPoints}
                        onChange={(e) =>
                          updateStatRow(side, row.userId, {
                            goalsOrPoints: Number(e.target.value),
                          })
                        }
                        className="mx-auto h-7 w-14 text-center text-xs"
                      />
                    </td>
                    <td className="px-1.5 py-2 text-center">
                      <Input
                        type="number"
                        min={0}
                        max={200}
                        disabled={!row.attended || isSubmitting}
                        value={row.assists}
                        onChange={(e) =>
                          updateStatRow(side, row.userId, {
                            assists: Number(e.target.value),
                          })
                        }
                        className="mx-auto h-7 w-14 text-center text-xs"
                      />
                    </td>
                    <td className="px-1.5 py-2 text-center">
                      <Input
                        type="number"
                        min={0}
                        max={200}
                        disabled={!row.attended || isSubmitting}
                        value={row.savesOrBlocks}
                        onChange={(e) =>
                          updateStatRow(side, row.userId, {
                            savesOrBlocks: Number(e.target.value),
                          })
                        }
                        className="mx-auto h-7 w-14 text-center text-xs"
                      />
                    </td>
                    {statSchema.hasSets && (
                      <td className="px-1.5 py-2 text-center">
                        <Input
                          type="number"
                          min={0}
                          max={20}
                          disabled={!row.attended || isSubmitting}
                          value={row.setsWon}
                          onChange={(e) =>
                            updateStatRow(side, row.userId, {
                              setsWon: Number(e.target.value),
                            })
                          }
                          className="mx-auto h-7 w-14 text-center text-xs"
                        />
                      </td>
                    )}
                    {statSchema.hasCards && (
                      <>
                        <td className="px-1.5 py-2 text-center">
                          <Input
                            type="number"
                            min={0}
                            max={5}
                            disabled={!row.attended || isSubmitting}
                            value={row.yellowCards}
                            onChange={(e) =>
                              updateStatRow(side, row.userId, {
                                yellowCards: Number(e.target.value),
                              })
                            }
                            className="mx-auto h-7 w-12 text-center text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-2 text-center">
                          <Input
                            type="number"
                            min={0}
                            max={2}
                            disabled={!row.attended || isSubmitting}
                            value={row.redCards}
                            onChange={(e) =>
                              updateStatRow(side, row.userId, {
                                redCards: Number(e.target.value),
                              })
                            }
                            className="mx-auto h-7 w-12 text-center text-xs"
                          />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  function renderRecordedStatsSection(
    teamName: string,
    stats: MatchRecordedStatItem[]
  ) {
    return (
      <div className="space-y-2">
        <h3 className="text-sm font-bold">{teamName}</h3>
        {stats.length === 0 ? (
          <p className="rounded-lg border border-dashed py-4 text-center text-xs text-muted-foreground">
            Nenhuma estatística individual lançada para esta equipe.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Atleta</th>
                  <th className="px-2 py-2 text-center font-semibold">
                    Status
                  </th>
                  <th className="px-2 py-2 text-center font-semibold">
                    {statSchema.primaryScoreLabel}
                  </th>
                  <th className="px-2 py-2 text-center font-semibold">
                    {statSchema.assistsLabel}
                  </th>
                  <th className="px-2 py-2 text-center font-semibold">
                    {statSchema.defenseLabel}
                  </th>
                  {statSchema.hasSets && (
                    <th className="px-2 py-2 text-center font-semibold">
                      Sets
                    </th>
                  )}
                  {statSchema.hasCards && (
                    <th className="px-2 py-2 text-center font-semibold">
                      Cartões
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {stats.map((stat) => (
                  <tr key={stat.id}>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/profile/${stat.userId}`}
                          className="font-semibold hover:underline"
                        >
                          {stat.fullName}
                        </Link>
                        {stat.isMvp && (
                          <Badge className="gap-1 text-[10px]">
                            <Award className="h-2.5 w-2.5" />
                            <span>MVP</span>
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        @{stat.username}
                      </p>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <Badge
                        variant={stat.attended ? "secondary" : "outline"}
                        className="text-[10px]"
                      >
                        {stat.attended ? "Presente" : "Ausente"}
                      </Badge>
                    </td>
                    <td className="px-2 py-2 text-center font-mono font-bold">
                      {stat.goalsOrPoints}
                    </td>
                    <td className="px-2 py-2 text-center font-mono">
                      {stat.assists}
                    </td>
                    <td className="px-2 py-2 text-center font-mono">
                      {stat.savesOrBlocks}
                    </td>
                    {statSchema.hasSets && (
                      <td className="px-2 py-2 text-center font-mono">
                        {stat.setsWon}
                      </td>
                    )}
                    {statSchema.hasCards && (
                      <td className="px-2 py-2 text-center font-mono">
                        {stat.yellowCards > 0 ? `🟨${stat.yellowCards} ` : ""}
                        {stat.redCards > 0 ? `🟥${stat.redCards}` : ""}
                        {stat.yellowCards === 0 && stat.redCards === 0
                          ? "-"
                          : ""}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          href={backHref}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 text-muted-foreground"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </Link>
      </div>

      {/* Alertas */}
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

      {/* Placar & Metadados da Partida */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {isChampionship
                  ? match.championship?.name ?? "Campeonato"
                  : "Partida Amistosa"}
              </Badge>
              <Badge variant="secondary">{match.sport.name}</Badge>
              {match.bracketStage && (
                <Badge variant="outline">
                  {BRACKET_STAGE_LABELS[match.bracketStage] ??
                    match.bracketStage}
                </Badge>
              )}
              {typeof match.roundNumber === "number" && (
                <Badge variant="outline">Rodada {match.roundNumber}</Badge>
              )}
            </div>

            <Badge variant={isFinished ? "secondary" : "default"}>
              {STATUS_LABELS[match.status] ?? match.status}
            </Badge>
          </div>

          {/* Placar Central */}
          <div className="grid grid-cols-3 items-center gap-3 rounded-xl border bg-muted/20 p-4 text-center sm:p-6">
            {/* Mandante */}
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border bg-background text-base font-bold text-primary sm:h-16 sm:w-16">
                {match.homeTeam?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={match.homeTeam.logoUrl}
                    alt={match.homeTeam.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>
                    {(match.homeTeam?.name ?? "MD").slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              {match.homeTeam ? (
                <Link
                  href={`/teams/${match.homeTeam.id}`}
                  className="text-sm font-bold hover:underline sm:text-base"
                >
                  {match.homeTeam.name}
                </Link>
              ) : (
                <span className="text-sm font-semibold text-muted-foreground">
                  A definir
                </span>
              )}
            </div>

            {/* Resultado */}
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-3 font-mono text-3xl font-extrabold sm:text-4xl">
                <span>{match.homeScore ?? "-"}</span>
                <span className="text-lg font-normal text-muted-foreground">
                  x
                </span>
                <span>{match.awayScore ?? "-"}</span>
              </div>

              {match.homePenaltyScore !== null &&
                match.awayPenaltyScore !== null && (
                  <p className="text-xs font-semibold text-primary">
                    Pênaltis: {match.homePenaltyScore} x{" "}
                    {match.awayPenaltyScore}
                  </p>
                )}
            </div>

            {/* Visitante */}
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border bg-background text-base font-bold text-primary sm:h-16 sm:w-16">
                {match.awayTeam?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={match.awayTeam.logoUrl}
                    alt={match.awayTeam.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>
                    {(match.awayTeam?.name ?? "VS").slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              {match.awayTeam ? (
                <Link
                  href={`/teams/${match.awayTeam.id}`}
                  className="text-sm font-bold hover:underline sm:text-base"
                >
                  {match.awayTeam.name}
                </Link>
              ) : (
                <span className="text-sm font-semibold text-muted-foreground">
                  A definir
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              {formatDateTime(match.scheduledAt)}
            </span>

            {match.venue && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                {match.venue.name} ({match.venue.address})
              </span>
            )}

            {match.mvpPlayer && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                <Trophy className="h-3.5 w-3.5" />
                MVP:{" "}
                <Link
                  href={`/profile/${match.mvpPlayer.id}`}
                  className="underline"
                >
                  {match.mvpPlayer.fullName}
                </Link>
              </span>
            )}
          </div>

          {(match.scoresheetNotes || match.challengeNotes) && (
            <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">
                Observações da Partida
              </p>
              <p className="mt-0.5 whitespace-pre-line">
                {match.scoresheetNotes ?? match.challengeNotes}
              </p>
            </div>
          )}
        </CardHeader>
      </Card>

      {/* Formulário de Súmula Digital (Capitães no Amistoso ou Organizador no Campeonato) */}
      {canRecordResult && match.homeTeam && match.awayTeam && (
        <Card className="border-primary/40">
          <form onSubmit={handleSubmitScoresheet}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">
                  Registrar Placar e Súmula Oficial
                </CardTitle>
              </div>
              <CardDescription>
                {isChampionship
                  ? "Lance o placar oficial e as estatísticas individuais para atualizar a classificação/chaveamento do torneio."
                  : "Lance o resultado final e as estatísticas dos atletas para atualizar o histórico, rating Elo e distintivos."}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-6">
              {/* Placar Principal */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="homeScore">
                    Placar • {match.homeTeam.name} *
                  </Label>
                  <Input
                    id="homeScore"
                    type="number"
                    min={0}
                    max={300}
                    value={homeScore}
                    onChange={(e) => setHomeScore(Number(e.target.value))}
                    required
                    disabled={isSubmitting}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="awayScore">
                    Placar • {match.awayTeam.name} *
                  </Label>
                  <Input
                    id="awayScore"
                    type="number"
                    min={0}
                    max={300}
                    value={awayScore}
                    onChange={(e) => setAwayScore(Number(e.target.value))}
                    required
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              {/* Opções de Campeonato (Pênaltis / W.O.) */}
              {isChampionship && (
                <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
                  <div className="flex flex-wrap items-center gap-5 text-xs">
                    {allowPenalties && (
                      <label className="flex cursor-pointer items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={usePenalties}
                          onChange={(e) => setUsePenalties(e.target.checked)}
                          disabled={isSubmitting}
                        />
                        <span>Houve disputa de pênaltis / desempate</span>
                      </label>
                    )}

                    <label className="flex cursor-pointer items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={isWalkover}
                        onChange={(e) => setIsWalkover(e.target.checked)}
                        disabled={isSubmitting}
                      />
                      <span>Encerrar por W.O.</span>
                    </label>
                  </div>

                  {allowPenalties && usePenalties && (
                    <div className="grid gap-3 pt-1 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label
                          htmlFor="homePenaltyScore"
                          className="text-xs"
                        >
                          Pênaltis • {match.homeTeam.name}
                        </Label>
                        <Input
                          id="homePenaltyScore"
                          type="number"
                          min={0}
                          max={50}
                          value={homePenaltyScore}
                          onChange={(e) =>
                            setHomePenaltyScore(Number(e.target.value))
                          }
                          disabled={isSubmitting}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="awayPenaltyScore"
                          className="text-xs"
                        >
                          Pênaltis • {match.awayTeam.name}
                        </Label>
                        <Input
                          id="awayPenaltyScore"
                          type="number"
                          min={0}
                          max={50}
                          value={awayPenaltyScore}
                          onChange={(e) =>
                            setAwayPenaltyScore(Number(e.target.value))
                          }
                          disabled={isSubmitting}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Local e MVP */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="venueId">Arena / Quadra da Partida</Label>
                  <select
                    id="venueId"
                    value={venueId}
                    onChange={(e) => setVenueId(e.target.value)}
                    disabled={isSubmitting}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Manter local atual / Não informado</option>
                    {localVenues.map((venue) => (
                      <option key={venue.id} value={venue.id}>
                        {venue.name}
                        {venue.neighborhood ? ` (${venue.neighborhood})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mvpPlayerId">
                    Destaque / MVP da Partida (Opcional)
                  </Label>
                  <select
                    id="mvpPlayerId"
                    value={mvpPlayerId}
                    onChange={(e) => setMvpPlayerId(e.target.value)}
                    disabled={isSubmitting}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Nenhum MVP selecionado</option>
                    {allAttendedPlayers.map((player) => (
                      <option key={player.userId} value={player.userId}>
                        {player.fullName} (@{player.username})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Súmula Individual por Elenco */}
              <div className="space-y-5 border-t pt-4">
                <div>
                  <h2 className="text-base font-bold">
                    Estatísticas Individuais dos Atletas
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Marque quem esteve presente e registre gols/pontos,
                    assistências, defesas/bloqueios e cartões.
                  </p>
                </div>

                {renderEditableRosterTable(
                  match.homeTeam.name,
                  "HOME",
                  homeStats
                )}

                {renderEditableRosterTable(
                  match.awayTeam.name,
                  "AWAY",
                  awayStats
                )}
              </div>

              {/* Relatório / Observações */}
              <div className="space-y-1.5 border-t pt-4">
                <Label htmlFor="scoresheetNotes">
                  Relatório / Observações da Súmula (Opcional)
                </Label>
                <textarea
                  id="scoresheetNotes"
                  rows={2}
                  placeholder="Ex.: Jogo muito disputado, sem ocorrências disciplinares..."
                  value={scoresheetNotes}
                  onChange={(e) => setScoresheetNotes(e.target.value)}
                  maxLength={800}
                  disabled={isSubmitting}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
            </CardContent>

            <CardFooter className="justify-end border-t pt-4">
              <Button
                type="submit"
                disabled={isSubmitting}
                className="gap-1.5 font-semibold"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Salvando Súmula...</span>
                  </>
                ) : (
                  <>
                    <Shield className="h-4 w-4" />
                    <span>Encerrar Partida e Publicar Súmula</span>
                  </>
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Exibição da Súmula Registrada (Quando Finalizada) */}
      {isFinished && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">
                Súmula & Estatísticas da Partida
              </CardTitle>
            </div>
            <CardDescription>
              Desempenho individual registrado oficialmente neste confronto.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {match.homeTeam &&
              renderRecordedStatsSection(
                match.homeTeam.name,
                match.recordedStats.filter(
                  (s) => s.teamId === match.homeTeam?.id
                )
              )}

            {match.awayTeam &&
              renderRecordedStatsSection(
                match.awayTeam.name,
                match.recordedStats.filter(
                  (s) => s.teamId === match.awayTeam?.id
                )
              )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}