"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Shield,
  Swords,
  X,
} from "lucide-react";
import {
  acceptFriendlyChallengeAction,
  cancelOrDeclineChallengeAction,
  createFriendlyChallengeAction,
  searchFriendlyChallengesAction,
} from "@/actions/friendly.actions";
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
import { cn } from "@/lib/utils";
import { SKILL_LEVELS, type BRAZILIAN_STATES } from "@/validations/profile.schema";

type SkillLevelOption = (typeof SKILL_LEVELS)[number];

export interface MatchChallengeItem {
  id: string;
  status: string;
  city: string;
  state: string;
  proposedDate: string;
  skillLevel: SkillLevelOption;
  notes: string | null;
  sport: {
    id: string;
    name: string;
  };
  challengerTeam: {
    id: string;
    name: string;
    logoUrl: string | null;
    skillLevel: SkillLevelOption;
    ratingPoints: number;
  };
  challengedTeam: {
    id: string;
    name: string;
    logoUrl: string | null;
  } | null;
  proposedVenue: {
    id: string;
    name: string;
    neighborhood: string | null;
  } | null;
}

export interface FriendlyMatchSummaryItem {
  id: string;
  type: string;
  status: string;
  scheduledAt: string | null;
  homeScore: number | null;
  awayScore: number | null;
  sport: {
    id: string;
    name: string;
  };
  homeTeam: {
    id: string;
    name: string;
    city: string;
    state: string;
  } | null;
  awayTeam: {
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

export interface ManagedTeamOption {
  id: string;
  name: string;
  sportId: string;
  sportName: string;
  city: string;
  state: string;
  skillLevel: SkillLevelOption;
}

export interface VenueFilterOption {
  id: string;
  name: string;
  city: string;
  state: string;
}

interface MatchesExplorerClientProps {
  initialState: string;
  initialCity: string;
  initialSportId: string;
  initialSkillLevel: string;
  sports: Array<{ id: string; name: string }>;
  managedTeams: ManagedTeamOption[];
  venues: VenueFilterOption[];
  initialChallenges: MatchChallengeItem[];
  initialMatches: FriendlyMatchSummaryItem[];
}

const SKILL_LEVEL_LABELS: Record<SkillLevelOption, string> = {
  BEGINNER: "Iniciante",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo / Atlética",
};

const MATCH_STATUS_LABELS: Record<string, string> = {
  SCHEDULED: "Agendada",
  IN_PROGRESS: "Ao Vivo",
  FINISHED: "Encerrada",
  WO: "W.O.",
  CANCELLED: "Cancelada",
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "Data a combinar";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Data a combinar";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getDefaultProposedDate(): string {
  const date = new Date(Date.now() + 48 * 60 * 60 * 1000);
  date.setHours(20, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function MatchesExplorerClient({
  initialState,
  initialCity,
  initialSportId,
  initialSkillLevel,
  sports,
  managedTeams,
  venues,
  initialChallenges,
  initialMatches,
}: MatchesExplorerClientProps) {
  const router = useRouter();

  const [challenges, setChallenges] =
    useState<MatchChallengeItem[]>(initialChallenges);
  const [filterState, setFilterState] = useState(initialState);
  const [filterCity, setFilterCity] = useState(initialCity);
  const [filterSportId, setFilterSportId] = useState(initialSportId);
  const [filterSkillLevel, setFilterSkillLevel] = useState(initialSkillLevel);
  const [isSearching, setIsSearching] = useState(false);

  // Criar desafio aberto
  const [createOpen, setCreateOpen] = useState(false);
  const [challengerTeamId, setChallengerTeamId] = useState(
    managedTeams[0]?.id ?? ""
  );
  const [challengeState, setChallengeState] = useState(
    managedTeams[0]?.state || initialState || "GO"
  );
  const [challengeCity, setChallengeCity] = useState(
    managedTeams[0]?.city || initialCity || ""
  );
  const [proposedVenueId, setProposedVenueId] = useState("");
  const [proposedDate, setProposedDate] = useState(getDefaultProposedDate);
  const [challengeSkillLevel, setChallengeSkillLevel] =
    useState<SkillLevelOption>(
      managedTeams[0]?.skillLevel ?? "INTERMEDIATE"
    );
  const [notes, setNotes] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // Aceite / Cancelamento
  const [acceptTeamByChallenge, setAcceptTeamByChallenge] = useState<
    Record<string, string>
  >({});
  const [busyChallengeId, setBusyChallengeId] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const managedTeamIds = new Set(managedTeams.map((t) => t.id));

  async function runFilterSearch(params: {
    nextState: string;
    nextCity: string;
    nextSportId: string;
    nextSkillLevel: string;
  }) {
    setErrorMessage(null);
    setIsSearching(true);

    try {
      const urlParams = new URLSearchParams();
      urlParams.set("state", params.nextState);
      urlParams.set("city", params.nextCity);
      if (params.nextSportId) urlParams.set("sportId", params.nextSportId);
      if (params.nextSkillLevel) {
        urlParams.set("skillLevel", params.nextSkillLevel);
      }

      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/matches?${urlParams.toString()}`);
      }

      const result = await searchFriendlyChallengesAction({
        city: params.nextCity.trim() || undefined,
        state: (params.nextState.trim().toUpperCase() || undefined) as
          | (typeof BRAZILIAN_STATES)[number]
          | undefined,
        sportId: params.nextSportId || undefined,
        skillLevel: (params.nextSkillLevel || undefined) as
          | SkillLevelOption
          | undefined,
        limit: 30,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setChallenges(
        result.data.map((item) => ({
          id: item.id,
          status: item.status,
          city: item.city,
          state: item.state,
          proposedDate: new Date(item.proposedDate).toISOString(),
          skillLevel: item.skillLevel as SkillLevelOption,
          notes: item.notes,
          sport: {
            id: item.sport.id,
            name: item.sport.name,
          },
          challengerTeam: {
            id: item.challengerTeam.id,
            name: item.challengerTeam.name,
            logoUrl: item.challengerTeam.logoUrl,
            skillLevel: item.challengerTeam.skillLevel as SkillLevelOption,
            ratingPoints: item.challengerTeam.ratingPoints,
          },
          challengedTeam: item.challengedTeam
            ? {
                id: item.challengedTeam.id,
                name: item.challengedTeam.name,
                logoUrl: item.challengedTeam.logoUrl,
              }
            : null,
          proposedVenue: item.proposedVenue
            ? {
                id: item.proposedVenue.id,
                name: item.proposedVenue.name,
                neighborhood: item.proposedVenue.neighborhood,
              }
            : null,
        }))
      );
      router.refresh();
    } finally {
      setIsSearching(false);
    }
  }

  async function handleFilterSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runFilterSearch({
      nextState: filterState,
      nextCity: filterCity,
      nextSportId: filterSportId,
      nextSkillLevel: filterSkillLevel,
    });
  }

  async function handleClearFilters() {
    setFilterState("");
    setFilterCity("");
    setFilterSportId("");
    setFilterSkillLevel("");
    await runFilterSearch({
      nextState: "",
      nextCity: "",
      nextSportId: "",
      nextSkillLevel: "",
    });
  }

  async function handleCreateChallenge(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!challengerTeamId || !challengeCity.trim() || !challengeState) {
      setErrorMessage("Selecione sua equipe, estado e município da partida.");
      return;
    }

    const parsedDate = new Date(proposedDate);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
      setErrorMessage("Informe uma data e horário futuros para o amistoso.");
      return;
    }

    setIsCreating(true);
    try {
      const result = await createFriendlyChallengeAction({
        challengerTeamId,
        challengedTeamId: null,
        proposedVenueId: proposedVenueId || null,
        city: challengeCity,
        state: challengeState as (typeof BRAZILIAN_STATES)[number],
        proposedDate: parsedDate,
        skillLevel: challengeSkillLevel,
        notes: notes.trim() || null,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setCreateOpen(false);
      setNotes("");
      setSuccessMessage("Desafio aberto publicado no mural de amistosos!");
      await runFilterSearch({
        nextState: filterState,
        nextCity: filterCity,
        nextSportId: filterSportId,
        nextSkillLevel: filterSkillLevel,
      });
    } finally {
      setIsCreating(false);
    }
  }

  async function handleAcceptChallenge(
    challengeId: string,
    acceptingTeamId: string
  ) {
    if (!acceptingTeamId) {
      setErrorMessage("Selecione uma equipe compatível para aceitar.");
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyChallengeId(challengeId);

    try {
      const result = await acceptFriendlyChallengeAction({
        challengeId,
        acceptingTeamId,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        "Amistoso aceito! A partida foi agendada e já está disponível na agenda."
      );
      await runFilterSearch({
        nextState: filterState,
        nextCity: filterCity,
        nextSportId: filterSportId,
        nextSkillLevel: filterSkillLevel,
      });
    } finally {
      setBusyChallengeId(null);
    }
  }

  async function handleCancelOrDecline(
    challengeId: string,
    action: "CANCEL" | "DECLINE"
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyChallengeId(challengeId);

    try {
      const result = await cancelOrDeclineChallengeAction({
        challengeId,
        action,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        action === "CANCEL"
          ? "Desafio cancelado com sucesso."
          : "Convite recusado."
      );
      await runFilterSearch({
        nextState: filterState,
        nextCity: filterCity,
        nextSportId: filterSportId,
        nextSkillLevel: filterSkillLevel,
      });
    } finally {
      setBusyChallengeId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho com Ação de Criar Desafio */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Swords className="h-4 w-4" />
            <span>Matchmaking de Amistosos & Súmulas</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Partidas & Desafios Amistosos
          </h1>
          <p className="text-sm text-muted-foreground">
            Encontre adversários na sua cidade/UF, publique desafios abertos no
            mural e acompanhe as partidas agendadas.
          </p>
        </div>

        {managedTeams.length > 0 ? (
          <Button
            type="button"
            onClick={() => setCreateOpen((prev) => !prev)}
            className="shrink-0 gap-1.5 font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>
              {createOpen ? "Fechar Formulário" : "Publicar Desafio Aberto"}
            </span>
          </Button>
        ) : (
          <Link
            href="/teams/new"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "shrink-0 text-xs font-semibold"
            )}
          >
            Crie uma equipe para publicar desafios →
          </Link>
        )}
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

      {/* Formulário de Novo Desafio Aberto */}
      {createOpen && managedTeams.length > 0 && (
        <Card className="border-primary/40 shadow-md">
          <form onSubmit={handleCreateChallenge}>
            <CardHeader>
              <CardTitle className="text-lg">
                Publicar Desafio Aberto de Amistoso
              </CardTitle>
              <CardDescription>
                Qualquer equipe compatível da cidade e modalidade poderá aceitar
                sua proposta.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="matchChallengerTeam">Sua Equipe *</Label>
                  <select
                    id="matchChallengerTeam"
                    value={challengerTeamId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setChallengerTeamId(nextId);
                      const team = managedTeams.find((t) => t.id === nextId);
                      if (team) {
                        setChallengeState(team.state);
                        setChallengeCity(team.city);
                        setChallengeSkillLevel(team.skillLevel);
                      }
                    }}
                    disabled={isCreating}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    {managedTeams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name} ({team.sportName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="matchProposedDate">Data e Horário *</Label>
                  <Input
                    id="matchProposedDate"
                    type="datetime-local"
                    value={proposedDate}
                    onChange={(e) => setProposedDate(e.target.value)}
                    required
                    disabled={isCreating}
                  />
                </div>
              </div>

              <LocationSelect
                stateValue={challengeState}
                cityValue={challengeCity}
                onStateChange={setChallengeState}
                onCityChange={setChallengeCity}
                stateLabel="Estado da Partida (UF) *"
                cityLabel="Município da Partida (IBGE) *"
                disabled={isCreating}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="matchProposedVenue">
                    Arena / Quadra Sugerida (Opcional)
                  </Label>
                  <select
                    id="matchProposedVenue"
                    value={proposedVenueId}
                    onChange={(e) => setProposedVenueId(e.target.value)}
                    disabled={isCreating}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">A combinar entre os capitães</option>
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.city}/{v.state})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="matchSkillLevel">Nível do Confronto</Label>
                  <select
                    id="matchSkillLevel"
                    value={challengeSkillLevel}
                    onChange={(e) =>
                      setChallengeSkillLevel(e.target.value as SkillLevelOption)
                    }
                    disabled={isCreating}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {SKILL_LEVEL_LABELS[lvl]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="matchNotes">Observações (Opcional)</Label>
                <textarea
                  id="matchNotes"
                  rows={2}
                  placeholder="Ex.: Racha da quadra 50/50, jogo 2x25min..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={400}
                  disabled={isCreating}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
            </CardContent>

            <CardFooter className="justify-end gap-2 border-t pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
                disabled={isCreating}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isCreating}
                className="gap-1.5 font-semibold"
              >
                {isCreating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Swords className="h-4 w-4" />
                )}
                <span>Publicar Desafio</span>
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Filtros de Busca por Localidade (IBGE), Modalidade e Nível */}
      <Card>
        <CardContent className="pt-5">
          <form onSubmit={handleFilterSubmit} className="space-y-3">
            <LocationSelect
              stateValue={filterState}
              cityValue={filterCity}
              onStateChange={setFilterState}
              onCityChange={setFilterCity}
              allowEmptyState
              allowEmptyCity
              statePlaceholder="Todas as UFs"
              cityPlaceholder="Todos os municípios"
              stateLabel="Estado (UF)"
              cityLabel="Município (IBGE)"
              disabled={isSearching}
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={filterSportId}
                onChange={(e) => setFilterSportId(e.target.value)}
                aria-label="Modalidade"
                disabled={isSearching}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Todas as modalidades</option>
                {sports.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.name}
                  </option>
                ))}
              </select>

              <select
                value={filterSkillLevel}
                onChange={(e) => setFilterSkillLevel(e.target.value)}
                aria-label="Nível técnico"
                disabled={isSearching}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Todos os níveis</option>
                {SKILL_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {SKILL_LEVEL_LABELS[lvl]}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSearching}
                  className="h-9 flex-1 font-semibold"
                >
                  {isSearching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Filtrar Desafios"
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleClearFilters}
                  disabled={isSearching}
                  className="h-9"
                >
                  Limpar
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Mural de Desafios Abertos */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold">
          Mural de Desafios ({challenges.length})
        </h2>

        {challenges.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nenhum desafio aberto encontrado para os filtros selecionados.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {challenges.map((challenge) => {
              const isOwnOutgoing = managedTeamIds.has(
                challenge.challengerTeam.id
              );
              const eligibleAcceptTeams = managedTeams.filter(
                (t) =>
                  t.sportId === challenge.sport.id &&
                  t.id !== challenge.challengerTeam.id &&
                  (!challenge.challengedTeam ||
                    challenge.challengedTeam.id === t.id)
              );
              const selectedAcceptTeamId =
                acceptTeamByChallenge[challenge.id] ??
                eligibleAcceptTeams[0]?.id ??
                "";
              const isBusy = busyChallengeId === challenge.id;

              return (
                <Card
                  key={challenge.id}
                  className="flex flex-col justify-between"
                >
                  <CardHeader className="space-y-2 pb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="default" className="text-xs">
                        {challenge.sport.name}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {SKILL_LEVEL_LABELS[challenge.skillLevel]}
                      </Badge>
                      <Badge variant="secondary" className="text-xs">
                        {challenge.status === "OPEN"
                          ? "Aberto"
                          : "Convite Direto"}
                      </Badge>
                    </div>

                    <CardTitle className="text-base">
                      <Link
                        href={`/teams/${challenge.challengerTeam.id}`}
                        className="hover:underline"
                      >
                        {challenge.challengerTeam.name}
                      </Link>
                      {challenge.challengedTeam
                        ? ` vs ${challenge.challengedTeam.name}`
                        : " busca adversário"}
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-primary" />
                      <span>
                        {challenge.city}/{challenge.state}
                        {challenge.proposedVenue
                          ? ` • ${challenge.proposedVenue.name}`
                          : ""}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      <span>{formatDateTime(challenge.proposedDate)}</span>
                    </p>
                    {challenge.notes && (
                      <p className="rounded-md bg-muted/40 p-2 text-foreground">
                        “{challenge.notes}”
                      </p>
                    )}
                  </CardContent>

                  <CardFooter className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
                    {isOwnOutgoing && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                          handleCancelOrDecline(challenge.id, "CANCEL")
                        }
                        className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancelar Desafio</span>
                      </Button>
                    )}

                    {!isOwnOutgoing && eligibleAcceptTeams.length > 0 && (
                      <div className="flex w-full flex-wrap items-center gap-2">
                        {eligibleAcceptTeams.length > 1 && (
                          <select
                            value={selectedAcceptTeamId}
                            onChange={(e) =>
                              setAcceptTeamByChallenge((prev) => ({
                                ...prev,
                                [challenge.id]: e.target.value,
                              }))
                            }
                            disabled={isBusy}
                            className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                          >
                            {eligibleAcceptTeams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy || !selectedAcceptTeamId}
                          onClick={() =>
                            handleAcceptChallenge(
                              challenge.id,
                              selectedAcceptTeamId
                            )
                          }
                          className="ml-auto gap-1.5 font-semibold"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Aceitar Amistoso</span>
                        </Button>
                      </div>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Partidas Agendadas e Recentes */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold">
            Partidas Amistosas Agendadas e Recentes ({initialMatches.length})
          </h2>
        </div>

        {initialMatches.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma partida amistosa registrada ainda para os filtros atuais.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {initialMatches.map((match) => (
              <Card key={match.id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="text-xs">
                      {match.sport.name}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {MATCH_STATUS_LABELS[match.status] ?? match.status}
                    </Badge>
                  </div>
                  <CardTitle className="text-sm font-bold">
                    {match.homeTeam?.name ?? "A definir"} vs{" "}
                    {match.awayTeam?.name ?? "A definir"}
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-1.5 text-xs text-muted-foreground">
                  <p className="font-mono text-sm font-extrabold text-foreground">
                    Placar: {match.homeScore ?? "-"} x {match.awayScore ?? "-"}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    <span>{formatDateTime(match.scheduledAt)}</span>
                  </p>
                  {match.venue && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-primary" />
                      <span>
                        {match.venue.name} ({match.venue.city}/
                        {match.venue.state})
                      </span>
                    </p>
                  )}
                </CardContent>

                <CardFooter className="border-t pt-3">
                  <Link
                    href={`/matches/${match.id}`}
                    className={cn(
                      buttonVariants({ size: "sm", variant: "outline" }),
                      "w-full font-semibold"
                    )}
                  >
                    Abrir Súmula / Detalhes
                  </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
