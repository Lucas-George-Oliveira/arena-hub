import Link from "next/link";
import {
  Award,
  Medal,
  Search,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { getLocalRankings } from "@/services/gamification.service";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export const dynamic = "force-dynamic";

interface RankingsPageProps {
  searchParams: Promise<{
    city?: string;
    state?: string;
    sportId?: string;
    sortBy?: string;
  }>;
}

const VALID_SORT_OPTIONS = [
  "ratingPoints",
  "goalsOrPoints",
  "mvpCount",
] as const;

type AthleteSortOption = (typeof VALID_SORT_OPTIONS)[number];

export default async function RankingsPage({
  searchParams,
}: RankingsPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const sports = await prisma.sport.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const selectedCity = params.city?.trim() || user.city;
  const rawState = params.state?.trim().toUpperCase() || user.state;
  const selectedState = BRAZILIAN_STATES.includes(
    rawState as (typeof BRAZILIAN_STATES)[number]
  )
    ? rawState
    : user.state;

  const selectedSportId =
    params.sportId && sports.some((s) => s.id === params.sportId)
      ? params.sportId
      : (sports[0]?.id ?? "");

  const selectedSortBy: AthleteSortOption = VALID_SORT_OPTIONS.includes(
    params.sortBy as AthleteSortOption
  )
    ? (params.sortBy as AthleteSortOption)
    : "ratingPoints";

  const selectedSportName =
    sports.find((s) => s.id === selectedSportId)?.name ?? "Modalidade";

  const rankings = selectedSportId
    ? await getLocalRankings({
        city: selectedCity,
        state: selectedState,
        sportId: selectedSportId,
        athleteSortBy: selectedSortBy,
        limit: 20,
      })
    : { topAthletes: [], topTeams: [], topOrganizers: [] };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Trophy className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">
            Rankings Locais • {selectedCity}/{selectedState}
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Destaques da temporada em <strong>{selectedSportName}</strong>:
          atletas mais pontuados, equipes líderes e organizadores ativos na
          região.
        </p>
      </div>

      {/* Filtros de Cidade, UF, Modalidade e Critério */}
      <Card>
        <CardContent className="pt-5">
          <form method="GET" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
              <Input
                name="city"
                defaultValue={selectedCity}
                placeholder="Cidade..."
                required
                className="h-9 pl-9 text-sm"
              />
            </div>

            <select
              name="state"
              defaultValue={selectedState}
              aria-label="Estado (UF)"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {BRAZILIAN_STATES.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>

            <select
              name="sportId"
              defaultValue={selectedSportId}
              aria-label="Modalidade"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {sports.map((sport) => (
                <option key={sport.id} value={sport.id}>
                  {sport.name}
                </option>
              ))}
            </select>

            <select
              name="sortBy"
              defaultValue={selectedSortBy}
              aria-label="Critério de Atletas"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="ratingPoints">Atletas por Rating (Pontos)</option>
              <option value="goalsOrPoints">Atletas por Gols / Pontos</option>
              <option value="mvpCount">Atletas por Prêmios MVP</option>
            </select>

            <Button type="submit" size="sm" className="h-9 font-semibold">
              Atualizar Ranking
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Grid de 3 Colunas: Atletas, Equipes e Organizadores */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Top Atletas */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Medal className="h-5 w-5 text-amber-500" />
              <CardTitle className="text-base">Top Atletas</CardTitle>
            </div>
            <CardDescription>
              Classificação individual em {selectedSportName}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5">
            {rankings.topAthletes.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Nenhum atleta com partidas oficiais registradas nesta cidade.
              </p>
            ) : (
              rankings.topAthletes.map((entry, idx) => (
                <Link
                  key={entry.id}
                  href={`/profile/${entry.user.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs transition-colors hover:bg-accent/40"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-extrabold text-primary">
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <p className="truncate font-bold text-foreground">
                        {entry.user.fullName}
                      </p>
                      <p className="text-muted-foreground">
                        {entry.matchesPlayed} jogos • {entry.wins}V •{" "}
                        {entry.goalsOrPoints} gols/pts • {entry.mvpCount} MVP
                      </p>
                    </div>
                  </div>

                  <Badge variant="secondary" className="shrink-0 font-mono">
                    {selectedSortBy === "goalsOrPoints"
                      ? `${entry.goalsOrPoints} pts`
                      : selectedSortBy === "mvpCount"
                        ? `${entry.mvpCount} MVP`
                        : `${entry.ratingPoints} RP`}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Top Equipes */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Top Equipes</CardTitle>
            </div>
            <CardDescription>
              Times e atléticas líderes em {selectedCity}/{selectedState}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5">
            {rankings.topTeams.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Nenhuma equipe cadastrada nesta modalidade e cidade.
              </p>
            ) : (
              rankings.topTeams.map((team, idx) => (
                <Link
                  key={team.id}
                  href={`/teams/${team.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs transition-colors hover:bg-accent/40"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-extrabold text-primary">
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <p className="truncate font-bold text-foreground">
                        {team.name}
                      </p>
                      <p className="text-muted-foreground">
                        {team.wins}V • {team.draws}E • {team.losses}D
                        {team.isUniversityAthletic && team.universityName
                          ? ` • ${team.universityName}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <Badge variant="outline" className="shrink-0 font-mono">
                    {team.ratingPoints} RP
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Top Organizadores */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-600" />
              <CardTitle className="text-base">Top Organizadores</CardTitle>
            </div>
            <CardDescription>
              Promotores de campeonatos ativos na região
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5">
            {rankings.topOrganizers.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Nenhum organizador com torneios publicados nesta cidade.
              </p>
            ) : (
              rankings.topOrganizers.map((org, idx) => (
                <Link
                  key={org.id}
                  href={`/profile/${org.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs transition-colors hover:bg-accent/40"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <p className="truncate font-bold text-foreground">
                        {org.fullName}
                      </p>
                      <p className="text-muted-foreground">@{org.username}</p>
                    </div>
                  </div>

                  <Badge variant="secondary" className="shrink-0 gap-1">
                    <Award className="h-3 w-3" />
                    <span>
                      {org._count.organizedChamps}{" "}
                      {org._count.organizedChamps === 1
                        ? "torneio"
                        : "torneios"}
                    </span>
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}