import Link from "next/link";
import {
  Calendar,
  Globe2,
  MapPin,
  Plus,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import { ChampionshipsFilterBar } from "@/components/shared/championships-filter-bar";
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
  ChampionshipFormat,
  ChampionshipScope,
  ChampionshipStatus,
  Prisma,
  RegistrationStatus,
  UserRole,
} from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import {
  formatCityState,
  getRegionByState,
  resolveOfficialCityName,
} from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export const dynamic = "force-dynamic";

interface ChampionshipsPageProps {
  searchParams: Promise<{
    q?: string;
    sportId?: string;
    status?: string;
    scope?: string;
    state?: string;
    city?: string;
  }>;
}

const SCOPE_LABELS: Record<ChampionshipScope, string> = {
  MUNICIPAL: "Municipal",
  INTERMUNICIPAL: "Intermunicipal",
  STATE: "Estadual",
  REGIONAL: "Regional",
  NATIONAL: "Nacional",
};

const FORMAT_LABELS: Record<ChampionshipFormat, string> = {
  LEAGUE: "Pontos Corridos",
  KNOCKOUT: "Mata-Mata Simples",
  DOUBLE_ELIMINATION: "Dupla Eliminação",
  GROUP_KNOCKOUT: "Grupos + Mata-Mata",
};

const STATUS_LABELS: Record<ChampionshipStatus, string> = {
  DRAFT: "Rascunho",
  OPEN_REGISTRATION: "Inscrições Abertas",
  IN_PROGRESS: "Em Andamento",
  FINISHED: "Encerrado",
  CANCELLED: "Cancelado",
};

function formatCurrencyBRL(cents: number): string {
  if (cents <= 0) return "Gratuito";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default async function ChampionshipsPage({
  searchParams,
}: ChampionshipsPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const queryText = params.q?.trim() ?? "";
  const selectedSportId = params.sportId?.trim() ?? "";
  const rawState = params.state?.trim().toUpperCase() ?? "";
  const selectedState =
    rawState && (BRAZILIAN_STATES as readonly string[]).includes(rawState)
      ? rawState
      : "";
  const rawCity = params.city?.trim() ?? "";
  const selectedCity =
    rawCity && selectedState
      ? (await resolveOfficialCityName(rawCity, selectedState)).city
      : rawCity;

  const validStatuses = Object.values(ChampionshipStatus);
  const selectedStatus = validStatuses.includes(
    params.status as ChampionshipStatus
  )
    ? (params.status as ChampionshipStatus)
    : undefined;

  const validScopes = Object.values(ChampionshipScope);
  const selectedScope = validScopes.includes(params.scope as ChampionshipScope)
    ? (params.scope as ChampionshipScope)
    : undefined;

  const canCreateChampionship = hasRole(user, UserRole.ORGANIZER);

  const locationFilters: Prisma.ChampionshipWhereInput[] = [];
  if (selectedCity && selectedState) {
    const cityStateCandidates = Array.from(
      new Set([
        formatCityState(rawCity, selectedState),
        formatCityState(selectedCity, selectedState),
      ])
    );
    const selectedRegion = getRegionByState(selectedState);

    locationFilters.push({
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
    });
  } else if (selectedState) {
    const selectedRegion = getRegionByState(selectedState);
    locationFilters.push({
      OR: [
        { state: selectedState },
        { targetStates: { has: selectedState } },
        ...(selectedRegion
          ? [
              {
                scope: ChampionshipScope.REGIONAL,
                targetRegions: { has: selectedRegion },
              },
            ]
          : []),
        { scope: ChampionshipScope.NATIONAL },
      ],
    });
  } else if (selectedCity) {
    locationFilters.push({
      city: { contains: selectedCity, mode: "insensitive" },
    });
  }

  const [sports, championships] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.championship.findMany({
      where: {
        ...(selectedStatus
          ? { status: selectedStatus }
          : {
              OR: [
                { status: { not: ChampionshipStatus.DRAFT } },
                { organizerId: user.id },
              ],
            }),
        ...(selectedScope ? { scope: selectedScope } : {}),
        ...(selectedSportId ? { sportId: selectedSportId } : {}),
        ...(locationFilters.length > 0 ? { AND: locationFilters } : {}),
        ...(queryText
          ? {
              OR: [
                { name: { contains: queryText, mode: "insensitive" } },
                { description: { contains: queryText, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        sport: { select: { id: true, name: true } },
        venue: { select: { id: true, name: true } },
        organizer: { select: { id: true, fullName: true } },
        _count: {
          select: {
            registrations: {
              where: { status: RegistrationStatus.APPROVED },
            },
          },
        },
      },
      orderBy: [{ status: "asc" }, { startDate: "asc" }],
      take: 36,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Campeonatos
          </h1>
          <p className="text-sm text-muted-foreground">
            Inscreva sua equipe em torneios oficiais, acompanhe tabelas e
            chaveamentos em tempo real.
          </p>
        </div>

        {canCreateChampionship && (
          <Link
            href="/championships/new"
            className={cn(
              buttonVariants({ variant: "default" }),
              "w-full shrink-0 gap-1.5 font-semibold sm:w-auto"
            )}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Criar Campeonato</span>
          </Link>
        )}
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <ChampionshipsFilterBar
            initialQuery={queryText}
            initialSportId={selectedSportId}
            initialStatus={selectedStatus ?? ""}
            initialScope={selectedScope ?? ""}
            initialState={selectedState}
            initialCity={selectedCity}
            canCreateChampionship={canCreateChampionship}
            sports={sports}
          />
        </CardContent>
      </Card>

      {/* Grid de Campeonatos */}
      {championships.length === 0 ? (
        <Card className="border-dashed border-border bg-card/60 shadow-none">
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/25 bg-primary/15 text-primary">
              <Trophy className="h-6 w-6" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              Nenhum campeonato encontrado
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
              Não localizamos torneios com esses filtros. Experimente limpar a
              busca ou dê o pontapé inicial criando o seu campeonato.
            </p>
            <div className="mt-5 flex w-full flex-col items-center justify-center gap-2.5 sm:w-auto sm:flex-row">
              {canCreateChampionship ? (
                <Link
                  href="/championships/new"
                  className={cn(
                    buttonVariants({ variant: "default" }),
                    "min-h-[44px] w-full gap-1.5 px-5 font-semibold sm:w-auto"
                  )}
                >
                  <Plus className="h-4 w-4" />
                  <span>Criar Novo Campeonato</span>
                </Link>
              ) : (
                <Link
                  href={`/profile/${user.id}`}
                  className={cn(
                    buttonVariants({ variant: "default" }),
                    "min-h-[44px] w-full gap-1.5 px-5 font-semibold sm:w-auto"
                  )}
                >
                  <span>Solicitar Credenciamento de Organizador</span>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {championships.map((champ) => {
            const approvedTeams = champ._count.registrations;

            return (
              <Card
                key={champ.id}
                className="flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
              >
                <div>
                  {champ.bannerUrl ? (
                    <div className="h-32 w-full overflow-hidden border-b bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={champ.bannerUrl}
                        alt={champ.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex h-20 items-center justify-between border-b bg-gradient-to-r from-primary/15 via-primary/5 to-transparent px-5">
                      <Trophy className="h-7 w-7 text-primary" />
                      <Badge variant="secondary">{champ.sport.name}</Badge>
                    </div>
                  )}

                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            champ.status === ChampionshipStatus.OPEN_REGISTRATION
                              ? "default"
                              : champ.status === ChampionshipStatus.IN_PROGRESS
                              ? "secondary"
                              : "outline"
                          }
                          className="text-[11px]"
                        >
                          {STATUS_LABELS[champ.status]}
                        </Badge>
                        <Badge variant="outline" className="gap-1 text-[11px]">
                          <Globe2 className="h-3 w-3 text-primary" />
                          <span>{SCOPE_LABELS[champ.scope]}</span>
                        </Badge>
                      </div>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {FORMAT_LABELS[champ.format]}
                      </span>
                    </div>

                    <CardTitle className="line-clamp-2 pt-1 text-lg">
                      {champ.name}
                    </CardTitle>

                    {champ.description && (
                      <CardDescription className="line-clamp-2 text-xs">
                        {champ.description}
                      </CardDescription>
                    )}
                  </CardHeader>

                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate">
                        {champ.city}/{champ.state}
                        {champ.venue ? ` • ${champ.venue.name}` : ""}
                      </span>
                    </p>

                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>
                        Início em {formatShortDate(champ.startDate)} • Inscrições
                        até {formatShortDate(champ.registrationDeadline)}
                      </span>
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        {approvedTeams}/{champ.maxTeams} equipes
                      </span>

                      <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                        <Wallet className="h-3.5 w-3.5 text-primary" />
                        {formatCurrencyBRL(champ.registrationFeeCents)}
                      </span>
                    </div>
                  </CardContent>
                </div>

                <CardFooter className="border-t pt-3">
                  <Link
                    href={`/championships/${champ.id}`}
                    className={cn(
                      buttonVariants({
                        variant:
                          champ.status === ChampionshipStatus.OPEN_REGISTRATION
                            ? "default"
                            : "outline",
                        size: "sm",
                      }),
                      "w-full font-semibold"
                    )}
                  >
                    {champ.organizerId === user.id
                      ? "Gerenciar Torneio"
                      : champ.status === ChampionshipStatus.OPEN_REGISTRATION
                      ? "Ver Detalhes e Inscrever Equipe"
                      : "Acompanhar Tabela e Jogos"}
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}