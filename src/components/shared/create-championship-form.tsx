"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Loader2,
  Trophy,
} from "lucide-react";
import { createChampionshipAction } from "@/actions/championship.actions";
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
import {
  CHAMPIONSHIP_FORMATS,
  type TiebreakerCriterion,
} from "@/validations/championship.schema";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

interface SportOption {
  id: string;
  name: string;
}

interface VenueOption {
  id: string;
  name: string;
  city: string;
  state: string;
}

interface CreateChampionshipFormProps {
  sports: SportOption[];
  venues: VenueOption[];
  defaultCity?: string;
  defaultState?: string;
}

type ChampionshipFormatValue = (typeof CHAMPIONSHIP_FORMATS)[number];

const FORMAT_OPTIONS: Array<{
  value: ChampionshipFormatValue;
  label: string;
  helper: string;
}> = [
  {
    value: "GROUP_KNOCKOUT",
    label: "Fase de Grupos + Mata-Mata",
    helper: "Chaves classificatórias seguidas de cruzamento olímpico.",
  },
  {
    value: "LEAGUE",
    label: "Pontos Corridos",
    helper: "Todos contra todos em turno único ou turno e returno.",
  },
  {
    value: "KNOCKOUT",
    label: "Mata-Mata Simples",
    helper: "Eliminatória direta com avanço automático até a final.",
  },
  {
    value: "DOUBLE_ELIMINATION",
    label: "Dupla Eliminação",
    helper: "Chave eliminatória estendida.",
  },
];

const TIEBREAKER_LABELS: Record<TiebreakerCriterion, string> = {
  POINTS: "Pontos Ganhos",
  WINS: "Número de Vitórias",
  GOAL_DIFF: "Saldo de Gols / Pontos",
  GOALS_FOR: "Gols / Pontos Pró",
  HEAD_TO_HEAD: "Confronto Direto",
  SET_DIFF: "Saldo de Sets",
  POINT_DIFF: "Saldo de Pontos",
  POINTS_FOR: "Pontos Pró",
  GAME_DIFF: "Saldo de Games",
  RED_CARDS: "Menor Nº de Cartões Vermelhos",
  YELLOW_CARDS: "Menor Nº de Cartões Amarelos",
};

const DEFAULT_TIEBREAKERS: TiebreakerCriterion[] = [
  "POINTS",
  "WINS",
  "GOAL_DIFF",
  "GOALS_FOR",
  "HEAD_TO_HEAD",
  "RED_CARDS",
  "YELLOW_CARDS",
];

function toDateTimeLocalInput(daysFromNow: number): string {
  const date = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  date.setHours(19, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CreateChampionshipForm({
  sports,
  venues,
  defaultCity = "",
  defaultState = "GO",
}: CreateChampionshipFormProps) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [sportId, setSportId] = useState(sports[0]?.id ?? "");
  const [venueId, setVenueId] = useState("");
  const [city, setCity] = useState(defaultCity);
  const [state, setState] = useState(
    BRAZILIAN_STATES.includes(
      defaultState as (typeof BRAZILIAN_STATES)[number]
    )
      ? defaultState
      : "GO"
  );
  const [format, setFormat] =
    useState<ChampionshipFormatValue>("GROUP_KNOCKOUT");
  const [minTeams, setMinTeams] = useState(4);
  const [maxTeams, setMaxTeams] = useState(16);
  const [registrationFeeReais, setRegistrationFeeReais] = useState("0");
  const [prizePoolDescription, setPrizePoolDescription] = useState("");
  const [registrationDeadline, setRegistrationDeadline] = useState(() =>
    toDateTimeLocalInput(7)
  );
  const [startDate, setStartDate] = useState(() => toDateTimeLocalInput(10));
  const [endDate, setEndDate] = useState("");
  const [pointsWin, setPointsWin] = useState(3);
  const [pointsDraw, setPointsDraw] = useState(1);
  const [pointsLoss, setPointsLoss] = useState(0);
  const [tiebreakerOrder, setTiebreakerOrder] =
    useState<TiebreakerCriterion[]>(DEFAULT_TIEBREAKERS);
  const [description, setDescription] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [publishImmediately, setPublishImmediately] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function moveTiebreaker(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= tiebreakerOrder.length) return;
    const updated = [...tiebreakerOrder];
    const [removed] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, removed);
    setTiebreakerOrder(updated);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsedFee = Number.parseFloat(
      registrationFeeReais.replace(",", ".") || "0"
    );
    if (Number.isNaN(parsedFee) || parsedFee < 0) {
      setErrorMessage("Informe um valor de taxa de inscrição válido.");
      return;
    }

    const deadlineDate = new Date(registrationDeadline);
    const parsedStartDate = new Date(startDate);
    const parsedEndDate = endDate ? new Date(endDate) : null;

    if (
      Number.isNaN(deadlineDate.getTime()) ||
      Number.isNaN(parsedStartDate.getTime())
    ) {
      setErrorMessage("Informe datas válidas para inscrições e início.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createChampionshipAction({
        name: name.trim(),
        sportId,
        venueId: venueId || null,
        description: description.trim() || null,
        rulesText: rulesText.trim() || null,
        bannerUrl: bannerUrl.trim() || null,
        city: city.trim(),
        state: state as (typeof BRAZILIAN_STATES)[number],
        format,
        minTeams: Number(minTeams),
        maxTeams: Number(maxTeams),
        registrationFeeCents: Math.round(parsedFee * 100),
        prizePoolDescription: prizePoolDescription.trim() || null,
        registrationDeadline: deadlineDate,
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        tiebreakerOrder,
        pointsWin: Number(pointsWin),
        pointsDraw: Number(pointsDraw),
        pointsLoss: Number(pointsLoss),
        publishImmediately,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      router.push(`/championships/${result.data.id}`);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit}>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-primary" />
            <CardTitle className="text-xl">Criar Novo Campeonato</CardTitle>
          </div>
          <CardDescription>
            Configure o regulamento, vagas, formato de disputa e critérios de
            desempate do seu torneio oficial.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Dados Principais */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="name">Nome do Campeonato *</Label>
              <Input
                id="name"
                placeholder="Ex.: Copa Universitária de Futsal 2026"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={4}
                maxLength={120}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sportId">Modalidade Esportiva *</Label>
              <select
                id="sportId"
                value={sportId}
                onChange={(e) => setSportId(e.target.value)}
                required
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {sports.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="venueId">Arena / Quadra Sede (Opcional)</Label>
              <select
                id="venueId"
                value={venueId}
                onChange={(e) => setVenueId(e.target.value)}
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Múltiplos locais / A definir</option>
                {venues.map((venue) => (
                  <option key={venue.id} value={venue.id}>
                    {venue.name} ({venue.city}/{venue.state})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="city">Cidade Sede *</Label>
              <Input
                id="city"
                placeholder="Ex.: Goiânia"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="state">Estado (UF) *</Label>
              <select
                id="state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {BRAZILIAN_STATES.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Formato e Vagas */}
          <div className="space-y-3 border-t pt-4">
            <Label>Formato de Disputa *</Label>
            <div className="grid gap-3 sm:grid-cols-2">
              {FORMAT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFormat(option.value)}
                  disabled={isSubmitting}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    format === option.value
                      ? "border-primary bg-primary/5"
                      : "border-input hover:bg-muted/40"
                  }`}
                >
                  <p className="text-sm font-semibold">{option.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {option.helper}
                  </p>
                </button>
              ))}
            </div>

            <div className="grid gap-4 pt-2 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="minTeams">Mínimo de Equipes *</Label>
                <Input
                  id="minTeams"
                  type="number"
                  min={2}
                  max={64}
                  value={minTeams}
                  onChange={(e) => setMinTeams(Number(e.target.value))}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="maxTeams">Máximo de Equipes *</Label>
                <Input
                  id="maxTeams"
                  type="number"
                  min={2}
                  max={64}
                  value={maxTeams}
                  onChange={(e) => setMaxTeams(Number(e.target.value))}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="registrationFeeReais">
                  Taxa por Equipe (R$)
                </Label>
                <Input
                  id="registrationFeeReais"
                  type="number"
                  step="0.01"
                  min={0}
                  value={registrationFeeReais}
                  onChange={(e) => setRegistrationFeeReais(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prizePoolDescription">
                  Premiação (Opcional)
                </Label>
                <Input
                  id="prizePoolDescription"
                  placeholder="Ex.: Troféu + R$ 1.500"
                  value={prizePoolDescription}
                  onChange={(e) => setPrizePoolDescription(e.target.value)}
                  maxLength={300}
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>

          {/* Datas */}
          <div className="grid gap-4 border-t pt-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="registrationDeadline">
                Prazo Limite de Inscrição *
              </Label>
              <Input
                id="registrationDeadline"
                type="datetime-local"
                value={registrationDeadline}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="startDate">Data de Início *</Label>
              <Input
                id="startDate"
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="endDate">Previsão de Término (Opcional)</Label>
              <Input
                id="endDate"
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Pontuação e Critérios de Desempate */}
          <div className="space-y-4 border-t pt-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pointsWin">Pontos por Vitória</Label>
                <Input
                  id="pointsWin"
                  type="number"
                  min={1}
                  max={10}
                  value={pointsWin}
                  onChange={(e) => setPointsWin(Number(e.target.value))}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pointsDraw">Pontos por Empate</Label>
                <Input
                  id="pointsDraw"
                  type="number"
                  min={0}
                  max={5}
                  value={pointsDraw}
                  onChange={(e) => setPointsDraw(Number(e.target.value))}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pointsLoss">Pontos por Derrota</Label>
                <Input
                  id="pointsLoss"
                  type="number"
                  min={0}
                  max={5}
                  value={pointsLoss}
                  onChange={(e) => setPointsLoss(Number(e.target.value))}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Ordem dos Critérios de Desempate</Label>
              <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3">
                {tiebreakerOrder.map((criterion, index) => (
                  <div
                    key={criterion}
                    className="flex items-center justify-between rounded-md border bg-background px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        {index + 1}º
                      </Badge>
                      <span className="font-medium">
                        {TIEBREAKER_LABELS[criterion]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => moveTiebreaker(index, -1)}
                        disabled={index === 0 || isSubmitting}
                        title="Subir prioridade"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => moveTiebreaker(index, 1)}
                        disabled={
                          index === tiebreakerOrder.length - 1 || isSubmitting
                        }
                        title="Descer prioridade"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Descrição, Regulamento e Publicação */}
          <div className="space-y-4 border-t pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="bannerUrl">URL do Banner (Opcional)</Label>
              <Input
                id="bannerUrl"
                type="url"
                placeholder="https://..."
                value={bannerUrl}
                onChange={(e) => setBannerUrl(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Apresentação do Torneio</Label>
              <textarea
                id="description"
                rows={2}
                placeholder="Resumo atrativo que aparecerá no card e no feed da cidade..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                disabled={isSubmitting}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rulesText">Regulamento Geral (Opcional)</Label>
              <textarea
                id="rulesText"
                rows={4}
                placeholder="Tempo de jogo, número mínimo de atletas em quadra, critérios disciplinares..."
                value={rulesText}
                onChange={(e) => setRulesText(e.target.value)}
                maxLength={10000}
                disabled={isSubmitting}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border bg-muted/20 p-3 text-sm">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(e) => setPublishImmediately(e.target.checked)}
                disabled={isSubmitting}
                className="h-4 w-4 rounded border-input"
              />
              <span>
                Abrir inscrições imediatamente e divulgar no feed regional
              </span>
            </label>
          </div>
        </CardContent>

        <CardFooter className="justify-end gap-2 border-t pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push("/championships")}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || !name.trim() || !sportId || !city.trim()}
            className="gap-1.5 font-semibold"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Criando Campeonato...</span>
              </>
            ) : (
              <>
                <Trophy className="h-4 w-4" />
                <span>Criar Campeonato</span>
              </>
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}