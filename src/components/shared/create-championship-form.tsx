"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Globe2,
  ImagePlus,
  Loader2,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import { createChampionshipAction } from "@/actions/championship.actions";
import { LocationSelect } from "@/components/shared/location-select";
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
  BRAZIL_REGIONS,
  BRAZIL_STATES,
  formatCityState,
  getRegionByState,
  getStatesByRegions,
  type RegionCode,
} from "@/lib/geo/brazil-locations";
import {
  getAllowedTiebreakersForSport,
  parseSportStatSchema,
  type SportScoringType,
} from "@/lib/sports/sport-schema";
import { uploadPublicImage } from "@/lib/supabase/client";
import {
  CHAMPIONSHIP_FORMATS,
  type TiebreakerCriterion,
} from "@/validations/championship.schema";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

interface SportOption {
  id: string;
  name: string;
  scoringType: SportScoringType;
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  defaultTiebreakers: unknown;
  statSchema: unknown;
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
type ChampionshipScopeValue =
  | "MUNICIPAL"
  | "INTERMUNICIPAL"
  | "STATE"
  | "REGIONAL"
  | "NATIONAL";

const SCOPE_OPTIONS: Array<{
  value: ChampionshipScopeValue;
  label: string;
  helper: string;
}> = [
  {
    value: "MUNICIPAL",
    label: "Municipal",
    helper: "Restrito às equipes do município sede.",
  },
  {
    value: "INTERMUNICIPAL",
    label: "Intermunicipal",
    helper: "Envolve um conjunto específico de cidades escolhidas.",
  },
  {
    value: "STATE",
    label: "Estadual",
    helper: "Aberto a equipes de todo o estado selecionado.",
  },
  {
    value: "REGIONAL",
    label: "Regional",
    helper: "Abrange uma ou mais macrorregiões (ex.: Norte + Centro-Oeste).",
  },
  {
    value: "NATIONAL",
    label: "Nacional",
    helper: "Aberto a equipes de todo o Brasil.",
  },
];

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

function resolveSportTiebreakers(sport?: SportOption): TiebreakerCriterion[] {
  if (!sport) return DEFAULT_TIEBREAKERS;
  const parsed = parseSportStatSchema(sport.statSchema, sport.scoringType);
  const allowed = getAllowedTiebreakersForSport({
    scoringType: sport.scoringType,
    hasCards: parsed.hasCards,
  });

  const rawDefaults = Array.isArray(sport.defaultTiebreakers)
    ? sport.defaultTiebreakers.filter(
        (item): item is TiebreakerCriterion =>
          typeof item === "string" &&
          allowed.includes(item as TiebreakerCriterion)
      )
    : [];

  if (rawDefaults.length === 0) return allowed;
  const missing = allowed.filter((item) => !rawDefaults.includes(item));
  return [...rawDefaults, ...missing];
}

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

  const initialUf = BRAZILIAN_STATES.includes(
    defaultState as (typeof BRAZILIAN_STATES)[number]
  )
    ? defaultState
    : "GO";

  const [name, setName] = useState("");
  const initialSport = sports[0];
  const [sportId, setSportId] = useState(initialSport?.id ?? "");
  const [venueId, setVenueId] = useState("");
  const [city, setCity] = useState(defaultCity);
  const [state, setState] = useState(initialUf);

  // Abrangência geográfica
  const [scope, setScope] = useState<ChampionshipScopeValue>("MUNICIPAL");
  const [extraCityState, setExtraCityState] = useState(initialUf);
  const [extraCityName, setExtraCityName] = useState("");
  const [targetCities, setTargetCities] = useState<string[]>([]);
  const [targetState, setTargetState] = useState(initialUf);
  const [targetRegions, setTargetRegions] = useState<RegionCode[]>(() => {
    const r = getRegionByState(initialUf);
    return r ? [r] : ["CENTRO_OESTE"];
  });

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
  const [pointsWin, setPointsWin] = useState(initialSport?.pointsWin ?? 3);
  const [pointsDraw, setPointsDraw] = useState(initialSport?.pointsDraw ?? 1);
  const [pointsLoss, setPointsLoss] = useState(initialSport?.pointsLoss ?? 0);
  const [tiebreakerOrder, setTiebreakerOrder] = useState<TiebreakerCriterion[]>(
    () => resolveSportTiebreakers(initialSport)
  );
  const [description, setDescription] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [publishImmediately, setPublishImmediately] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedSport = sports.find((s) => s.id === sportId);

  function handleSportChange(nextSportId: string) {
    setSportId(nextSportId);
    const nextSport = sports.find((s) => s.id === nextSportId);
    if (!nextSport) return;
    setPointsWin(nextSport.pointsWin);
    setPointsDraw(nextSport.pointsDraw);
    setPointsLoss(nextSport.pointsLoss);
    setTiebreakerOrder(resolveSportTiebreakers(nextSport));
  }

  function addTargetCity() {
    if (!extraCityState || !extraCityName) return;
    const formatted = formatCityState(extraCityName, extraCityState);
    if (!targetCities.includes(formatted)) {
      setTargetCities((prev) => [...prev, formatted]);
    }
    setExtraCityName("");
  }

  function removeTargetCity(item: string) {
    setTargetCities((prev) => prev.filter((c) => c !== item));
  }

  function toggleRegion(code: RegionCode) {
    setTargetRegions((prev) =>
      prev.includes(code) ? prev.filter((r) => r !== code) : [...prev, code]
    );
  }

  async function handleBannerUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setIsUploadingBanner(true);
    try {
      const uploaded = await uploadPublicImage({
        bucket: "championship-banners",
        folder: "banners",
        file,
      });
      setBannerUrl(uploaded.publicUrl);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Falha ao enviar banner do campeonato."
      );
    } finally {
      setIsUploadingBanner(false);
    }
  }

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

    if (!city.trim() || !state) {
      setErrorMessage("Selecione o estado e o município sede principal.");
      return;
    }

    const hostCityFormatted = formatCityState(city, state);
    let resolvedTargetCities: string[] = [];
    let resolvedTargetStates: string[] = [];
    let resolvedTargetRegions: string[] = [];

    if (scope === "MUNICIPAL") {
      resolvedTargetCities = [hostCityFormatted];
      resolvedTargetStates = [state];
    } else if (scope === "INTERMUNICIPAL") {
      const combined = Array.from(
        new Set([hostCityFormatted, ...targetCities])
      );
      if (combined.length < 2) {
        setErrorMessage(
          "Adicione pelo menos mais um município participante para campeonatos intermunicipais."
        );
        return;
      }
      resolvedTargetCities = combined;
      resolvedTargetStates = Array.from(
        new Set(combined.map((item) => item.split(" - ").pop() || state))
      );
    } else if (scope === "STATE") {
      resolvedTargetStates = [targetState || state];
    } else if (scope === "REGIONAL") {
      if (targetRegions.length === 0) {
        setErrorMessage("Selecione pelo menos uma macrorregião participante.");
        return;
      }
      resolvedTargetRegions = targetRegions;
      resolvedTargetStates = getStatesByRegions(targetRegions);
    } else if (scope === "NATIONAL") {
      resolvedTargetRegions = BRAZIL_REGIONS.map((r) => r.code);
      resolvedTargetStates = BRAZIL_STATES.map((s) => s.uf);
    }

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
        bannerUrl: bannerUrl || null,
        city: city.trim(),
        state: state as (typeof BRAZILIAN_STATES)[number],
        scope,
        targetCities: resolvedTargetCities,
        targetStates: resolvedTargetStates,
        targetRegions: resolvedTargetRegions,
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
            Configure o regulamento, abrangência geográfica, vagas, formato de
            disputa e critérios de desempate do seu torneio oficial.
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
                placeholder="Ex.: Copa Norte & Centro-Oeste de Futsal 2026"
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
                onChange={(e) => handleSportChange(e.target.value)}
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

            <div className="sm:col-span-2">
              <LocationSelect
                stateValue={state}
                cityValue={city}
                onStateChange={(uf) => {
                  setState(uf);
                  setTargetState(uf);
                }}
                onCityChange={setCity}
                stateLabel="Estado Sede Principal (UF) *"
                cityLabel="Município Sede Principal (IBGE) *"
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Abrangência Geográfica */}
          <div className="space-y-3 border-t pt-4">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-primary" />
              <Label>Abrangência Geográfica do Campeonato *</Label>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {SCOPE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setScope(option.value)}
                  disabled={isSubmitting}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${
                    scope === option.value
                      ? "border-primary bg-primary/5"
                      : "border-input hover:bg-muted/40"
                  }`}
                >
                  <p className="text-xs font-semibold">{option.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {option.helper}
                  </p>
                </button>
              ))}
            </div>

            {scope === "INTERMUNICIPAL" && (
              <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
                <p className="text-xs text-muted-foreground">
                  A cidade sede{" "}
                  <strong className="text-foreground">
                    {city ? formatCityState(city, state) : state}
                  </strong>{" "}
                  já está incluída. Adicione os demais municípios participantes:
                </p>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <LocationSelect
                      stateValue={extraCityState}
                      cityValue={extraCityName}
                      onStateChange={setExtraCityState}
                      onCityChange={setExtraCityName}
                      required={false}
                      stateLabel="UF do Município"
                      cityLabel="Município Participante"
                      disabled={isSubmitting}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={addTargetCity}
                    disabled={isSubmitting || !extraCityName}
                    className="gap-1.5"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Adicionar</span>
                  </Button>
                </div>

                {targetCities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {targetCities.map((item) => (
                      <Badge
                        key={item}
                        variant="secondary"
                        className="gap-1.5 py-1 pr-1.5 text-xs"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => removeTargetCity(item)}
                          className="rounded-full p-0.5 hover:bg-muted"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {scope === "STATE" && (
              <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3.5">
                <Label htmlFor="targetState">Estado Abrangido *</Label>
                <select
                  id="targetState"
                  value={targetState}
                  onChange={(e) => setTargetState(e.target.value)}
                  disabled={isSubmitting}
                  className="flex h-9 w-full max-w-xs rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {BRAZIL_STATES.map((st) => (
                    <option key={st.uf} value={st.uf}>
                      {st.uf} — {st.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scope === "REGIONAL" && (
              <div className="space-y-2 rounded-lg border bg-muted/20 p-3.5">
                <p className="text-xs text-muted-foreground">
                  Selecione uma ou mais macrorregiões do Brasil (ex.: Norte +
                  Centro-Oeste):
                </p>
                <div className="flex flex-wrap gap-2">
                  {BRAZIL_REGIONS.map((region) => {
                    const checked = targetRegions.includes(region.code);
                    return (
                      <button
                        key={region.code}
                        type="button"
                        onClick={() => toggleRegion(region.code)}
                        disabled={isSubmitting}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                          checked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-input bg-background hover:bg-muted"
                        }`}
                      >
                        {region.name} ({region.states.join(", ")})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Ordem dos Critérios de Desempate</Label>
                {selectedSport && (
                  <Badge variant="outline" className="text-[10px]">
                    Modo: {selectedSport.scoringType === "SETS" ? "Sets" : selectedSport.scoringType === "POINTS" ? "Pontos" : "Gols"}
                  </Badge>
                )}
              </div>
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

          {/* Banner, Descrição, Regulamento e Publicação */}
          <div className="space-y-4 border-t pt-4">
            <div className="space-y-2">
              <Label>Banner Oficial do Campeonato (Opcional)</Label>
              <div className="flex flex-wrap items-center gap-3">
                <Label
                  htmlFor="champBannerUpload"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-accent"
                >
                  {isUploadingBanner ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Enviando banner...</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>
                        {bannerUrl ? "Alterar banner" : "Enviar imagem do banner"}
                      </span>
                    </>
                  )}
                </Label>
                <input
                  id="champBannerUpload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleBannerUpload}
                  disabled={isUploadingBanner || isSubmitting}
                  className="sr-only"
                />

                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl(null)}
                    className="text-xs text-destructive hover:underline"
                  >
                    Remover banner
                  </button>
                )}
              </div>

              {bannerUrl && (
                <div className="overflow-hidden rounded-lg border bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={bannerUrl}
                    alt="Banner do campeonato"
                    className="max-h-48 w-full object-cover"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Apresentação do Torneio</Label>
              <textarea
                id="description"
                rows={2}
                placeholder="Resumo atrativo que aparecerá no card e no feed..."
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
                Abrir inscrições imediatamente e divulgar no feed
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
            disabled={
              isSubmitting ||
              isUploadingBanner ||
              !name.trim() ||
              !sportId ||
              !city.trim()
            }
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