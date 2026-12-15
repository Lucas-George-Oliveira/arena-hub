import Link from "next/link";
import {
  Calendar,
  Compass,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { EmptyStateCard } from "@/components/shared/empty-state-card";
import { ExploreFilterBar } from "@/components/shared/explore-filter-bar";
import { ExploreVenuesSection } from "@/components/shared/explore-venues-section";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChampionshipScope,
  ChampionshipStatus,
  SkillLevel,
  TeamMemberStatus,
  UserRole,
} from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import {
  formatCityState,
  getRegionByState,
  resolveOfficialCityName,
} from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import { searchLocalVenues } from "@/services/feed-boost.service";
import { cn } from "@/lib/utils";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export const dynamic = "force-dynamic";

interface ExplorePageProps {
  searchParams: Promise<{
    city?: string;
    state?: string;
    sportId?: string;
    q?: string;
  }>;
}

const CHAMPIONSHIP_STATUS_LABELS: Record<ChampionshipStatus, string> = {
  DRAFT: "Rascunho",
  OPEN_REGISTRATION: "Inscrições Abertas",
  IN_PROGRESS: "Em Andamento",
  FINISHED: "Encerrado",
  CANCELLED: "Cancelado",
};

const SKILL_LEVEL_LABELS: Record<SkillLevel, string> = {
  BEGINNER: "Iniciante",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo",
};

const SCOPE_LABELS: Record<ChampionshipScope, string> = {
  MUNICIPAL: "Municipal",
  INTERMUNICIPAL: "Intermunicipal",
  STATE: "Estadual",
  REGIONAL: "Regional",
  NATIONAL: "Nacional",
};

function formatCurrencyBRL(cents: number): string {
  if (cents <= 0) return "Gratuita";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const rawCity = params.city?.trim() || user.city;
  const rawState = params.state?.trim().toUpperCase() || user.state;
  const selectedState = (BRAZILIAN_STATES as readonly string[]).includes(
    rawState
  )
    ? rawState
    : user.state;
  const resolvedLocation = await resolveOfficialCityName(rawCity, selectedState);
  const selectedCity = resolvedLocation.city;
  const cityStateCandidates = Array.from(
    new Set([
      formatCityState(rawCity, selectedState),
      formatCityState(selectedCity, selectedState),
    ])
  );
  const selectedRegion = getRegionByState(selectedState);
  const selectedSportId = params.sportId?.trim() || "";
  const searchQuery = params.q?.trim() || "";

  const now = new Date();
  const canCreateChampionship = hasRole(user, UserRole.ORGANIZER);
  const canCreateVenue = hasRole(user, UserRole.VENUE_OWNER);

  const [sports, championships, venues, openTeams] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
      },
    }),
    prisma.championship.findMany({
      where: {
        OR: [
          {
            city: { equals: selectedCity, mode: "insensitive" },
            state: selectedState,
          },
          {
            scope: ChampionshipScope.INTERMUNICIPAL,
            targetCities: { hasSome: cityStateCandidates },
          },
          {
            scope: ChampionshipScope.STATE,
            OR: [
              { targetStates: { has: selectedState } },
              {
                AND: [
                  { targetStates: { isEmpty: true } },
                  { state: selectedState },
                ],
              },
            ],
          },
          {
            scope: ChampionshipScope.REGIONAL,
            OR: [
              { targetStates: { has: selectedState } },
              ...(selectedRegion
                ? [{ targetRegions: { has: selectedRegion } }]
                : []),
            ],
          },
          {
            scope: ChampionshipScope.NATIONAL,
          },
        ],
        status: {
          in: [
            ChampionshipStatus.OPEN_REGISTRATION,
            ChampionshipStatus.IN_PROGRESS,
          ],
        },
        ...(selectedSportId ? { sportId: selectedSportId } : {}),
        ...(searchQuery
          ? {
              OR: [
                { name: { contains: searchQuery, mode: "insensitive" } },
                {
                  description: { contains: searchQuery, mode: "insensitive" },
                },
              ],
            }
          : {}),
      },
      include: {
        sport: { select: { id: true, name: true } },
        _count: {
          select: {
            registrations: {
              where: {
                status: "APPROVED",
              },
            },
          },
        },
      },
      orderBy: [
        { isBoosted: "desc" },
        { boostedUntil: "desc" },
        { startDate: "asc" },
      ],
      take: 12,
    }),
    searchLocalVenues({
      city: selectedCity,
      state: selectedState,
      q: searchQuery || undefined,
      sportId: selectedSportId || undefined,
      limit: 12,
    }),
    prisma.team.findMany({
      where: {
        city: { equals: selectedCity, mode: "insensitive" },
        state: selectedState,
        ...(selectedSportId ? { sportId: selectedSportId } : {}),
        ...(searchQuery
          ? {
              OR: [
                { name: { contains: searchQuery, mode: "insensitive" } },
                {
                  description: { contains: searchQuery, mode: "insensitive" },
                },
              ],
            }
          : {}),
      },
      include: {
        sport: { select: { id: true, name: true } },
        _count: {
          select: {
            members: {
              where: { status: TeamMemberStatus.ACTIVE },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Cabeçalho */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Compass className="h-4 w-4" />
          <span>Descoberta Esportiva Regional</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Explorar • {selectedCity}/{selectedState}
        </h1>
        <p className="text-sm text-muted-foreground">
          Encontre torneios com inscrições abertas, arenas verificadas e times
          disponíveis para amistosos na região.
        </p>
      </div>

      {/* Formulário de Busca e Filtro Regional */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <ExploreFilterBar
            initialState={selectedState}
            initialCity={selectedCity}
            initialSportId={selectedSportId}
            initialQuery={searchQuery}
            sports={sports}
          />
        </CardContent>
      </Card>

      {/* Seção 1: Campeonatos na Região */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">
              Campeonatos em {selectedCity}/{selectedState}
            </h2>
          </div>
          <Link
            href="/championships"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Ver todos →
          </Link>
        </div>

        {championships.length === 0 ? (
          <EmptyStateCard
            icon={<Trophy className="h-6 w-6" />}
            title={`Nenhum campeonato ativo em ${selectedCity}/${selectedState}`}
            description="Ainda não há torneios abertos com esses filtros na sua região. Amplie a busca ou crie um novo campeonato."
            actionLabel={
              canCreateChampionship
                ? "+ Criar Novo Campeonato"
                : "Explorar Campeonatos"
            }
            actionHref={
              canCreateChampionship ? "/championships/new" : "/championships"
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {championships.map((champ) => {
              const isActivelyBoosted =
                champ.isBoosted &&
                (!champ.boostedUntil || champ.boostedUntil > now);

              return (
                <Card
                  key={champ.id}
                  className={cn(
                    "flex flex-col justify-between",
                    isActivelyBoosted &&
                      "border-amber-500/60 bg-amber-500/[0.03] shadow-sm"
                  )}
                >
                  <CardHeader className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isActivelyBoosted && (
                        <Badge className="gap-1 bg-amber-500 text-amber-950 hover:bg-amber-500">
                          <Sparkles className="h-3 w-3" />
                          <span>Destaque</span>
                        </Badge>
                      )}
                      <Badge variant="secondary" className="text-xs">
                        {champ.sport.name}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {SCOPE_LABELS[champ.scope]}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {CHAMPIONSHIP_STATUS_LABELS[champ.status]}
                      </Badge>
                    </div>
                    <CardTitle className="line-clamp-2 text-base">
                      {champ.name}
                    </CardTitle>
                    <CardDescription className="line-clamp-2 text-xs">
                      {champ.description ||
                        `Torneio oficial em ${champ.city}/${champ.state}`}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      <span>
                        Início:{" "}
                        <strong className="text-foreground">
                          {new Intl.DateTimeFormat("pt-BR").format(
                            champ.startDate
                          )}
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      <span>
                        Equipes inscritas:{" "}
                        <strong className="text-foreground">
                          {champ._count.registrations}
                          {champ.maxTeams ? ` / ${champ.maxTeams}` : ""}
                        </strong>
                      </span>
                    </div>
                    <p className="pt-1 text-xs">
                      Taxa de inscrição:{" "}
                      <strong className="text-foreground">
                        {formatCurrencyBRL(champ.registrationFeeCents)}
                      </strong>
                    </p>
                  </CardContent>

                  <CardFooter>
                    <Link
                      href={`/championships/${champ.id}`}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "w-full font-semibold"
                      )}
                    >
                      Acessar Campeonato
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Seção 2: Arenas e Quadras */}
      <ExploreVenuesSection
        key={`${selectedState}-${selectedCity}-${selectedSportId}-${searchQuery}`}
        initialVenues={venues}
        city={selectedCity}
        state={selectedState}
        sportId={selectedSportId}
        query={searchQuery}
        canCreateVenue={canCreateVenue}
      />

      {/* Seção 3: Equipes Abertas para Amistosos */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">
              Equipes Disponíveis para Amistosos
            </h2>
          </div>
          <Link
            href="/teams"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Ver equipes →
          </Link>
        </div>

        {openTeams.length === 0 ? (
          <EmptyStateCard
            icon={<Swords className="h-6 w-6" />}
            title="Nenhuma equipe disponível para amistosos"
            description="Crie sua equipe para desafiar times da cidade ou ajuste os filtros de região e modalidade."
            actionLabel="+ Criar Nova Equipe"
            actionHref="/teams/new"
            secondaryActionLabel="Ver Diretório de Times"
            secondaryActionHref="/teams"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {openTeams.map((team) => (
              <Card key={team.id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-xs">
                      {team.sport.name}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {SKILL_LEVEL_LABELS[team.skillLevel]}
                    </Badge>
                  </div>
                  <CardTitle className="text-base">{team.name}</CardTitle>
                  <CardDescription className="line-clamp-2 text-xs">
                    {team.description ||
                      `Equipe de ${team.sport.name} em ${team.city}/${team.state}`}
                  </CardDescription>
                </CardHeader>

                <CardContent className="text-xs text-muted-foreground">
                  <p>
                    Elenco ativo:{" "}
                    <strong className="text-foreground">
                      {team._count.members}{" "}
                      {team._count.members === 1 ? "atleta" : "atletas"}
                    </strong>
                  </p>
                </CardContent>

                <CardFooter>
                  <Link
                    href={`/teams/${team.id}`}
                    className={cn(
                      buttonVariants({ size: "sm", variant: "secondary" }),
                      "w-full font-semibold"
                    )}
                  >
                    Ver Equipe & Desafiar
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