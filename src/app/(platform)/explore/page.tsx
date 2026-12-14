import Link from "next/link";
import {
  Calendar,
  Compass,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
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
import {
  ChampionshipStatus,
  SkillLevel,
  TeamMemberStatus,
} from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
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

  const selectedCity = params.city?.trim() || user.city;
  const rawState = params.state?.trim().toUpperCase() || user.state;
  const selectedState = (BRAZILIAN_STATES as readonly string[]).includes(
    rawState
  )
    ? rawState
    : user.state;
  const selectedSportId = params.sportId?.trim() || "";
  const searchQuery = params.q?.trim() || "";

  const now = new Date();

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
        city: { equals: selectedCity, mode: "insensitive" },
        state: selectedState,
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
    prisma.venue.findMany({
      where: {
        city: { equals: selectedCity, mode: "insensitive" },
        state: selectedState,
        ...(selectedSportId
          ? {
              sports: {
                some: { sportId: selectedSportId },
              },
            }
          : {}),
        ...(searchQuery
          ? {
              OR: [
                { name: { contains: searchQuery, mode: "insensitive" } },
                {
                  neighborhood: { contains: searchQuery, mode: "insensitive" },
                },
                { address: { contains: searchQuery, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        sports: {
          include: {
            sport: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [
        { isBoosted: "desc" },
        { isVerified: "desc" },
        { name: "asc" },
      ],
      take: 12,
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
        <CardContent className="pt-5">
          <form
            method="GET"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1">
              <label
                htmlFor="explore-city"
                className="text-xs font-medium text-muted-foreground"
              >
                Cidade
              </label>
              <Input
                id="explore-city"
                name="city"
                defaultValue={selectedCity}
                placeholder="Ex.: Goiânia"
                className="h-9"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="explore-state"
                className="text-xs font-medium text-muted-foreground"
              >
                Estado (UF)
              </label>
              <select
                id="explore-state"
                name="state"
                defaultValue={selectedState}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {BRAZILIAN_STATES.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="explore-sport"
                className="text-xs font-medium text-muted-foreground"
              >
                Modalidade
              </label>
              <select
                id="explore-sport"
                name="sportId"
                defaultValue={selectedSportId}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Todas as modalidades</option>
                {sports.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="explore-q"
                className="text-xs font-medium text-muted-foreground"
              >
                Palavra-chave
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="explore-q"
                  name="q"
                  defaultValue={searchQuery}
                  placeholder="Nome, bairro..."
                  className="h-9 pl-8"
                />
              </div>
            </div>

            <div className="flex items-end gap-2">
              <Button type="submit" className="h-9 flex-1 font-semibold">
                Filtrar Região
              </Button>
              <Link
                href="/explore"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "h-9"
                )}
              >
                Limpar
              </Link>
            </div>
          </form>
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
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Nenhum campeonato ativo encontrado com esses filtros em{" "}
              {selectedCity}/{selectedState}.
            </CardContent>
          </Card>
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
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">
              Arenas & Quadras em {selectedCity}/{selectedState}
            </h2>
          </div>
          <Link
            href="/venues"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Ver todas →
          </Link>
        </div>

        {venues.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma arena cadastrada com esses filtros em {selectedCity}/
              {selectedState}.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {venues.map((venue) => {
              const isActivelyBoosted =
                venue.isBoosted &&
                (!venue.boostedUntil || venue.boostedUntil > now);

              return (
                <Card
                  key={venue.id}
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
                          <span>Patrocinado</span>
                        </Badge>
                      )}
                      {venue.isVerified && (
                        <Badge
                          variant="secondary"
                          className="gap-1 text-xs text-emerald-700 dark:text-emerald-300"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>Verificada</span>
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-base">{venue.name}</CardTitle>
                    <CardDescription className="text-xs">
                      {venue.address}
                      {venue.neighborhood ? ` • ${venue.neighborhood}` : ""}
                    </CardDescription>
                  </CardHeader>

                  <CardContent>
                    <div className="flex flex-wrap gap-1">
                      {venue.sports.length > 0 ? (
                        venue.sports.map((item) => (
                          <Badge
                            key={item.sport.id}
                            variant="outline"
                            className="text-[11px]"
                          >
                            {item.sport.name}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Espaço poliesportivo
                        </span>
                      )}
                    </div>
                  </CardContent>

                  <CardFooter>
                    <Link
                      href={`/venues/${venue.id}`}
                      className={cn(
                        buttonVariants({ size: "sm", variant: "outline" }),
                        "w-full font-semibold"
                      )}
                    >
                      Ver Detalhes da Arena
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>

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
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma equipe encontrada para amistosos com esses filtros.
            </CardContent>
          </Card>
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