import Link from "next/link";
import {
  Building2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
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
import { BoostStatus, UserRole } from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export const dynamic = "force-dynamic";

interface VenuesPageProps {
  searchParams: Promise<{
    q?: string;
    city?: string;
    state?: string;
    sportId?: string;
    verified?: string;
  }>;
}

function formatCurrencyBRL(cents: number | null): string {
  if (cents === null || cents <= 0) return "Sob consulta";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export default async function VenuesPage({ searchParams }: VenuesPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const queryText = params.q?.trim() ?? "";
  const selectedCity =
    params.city !== undefined ? params.city.trim() : user.city;
  const selectedState =
    params.state !== undefined ? params.state.trim().toUpperCase() : "";
  const selectedSportId = params.sportId?.trim() ?? "";
  const onlyVerified = params.verified === "1";

  const isVenueOwner = hasRole(user, UserRole.VENUE_OWNER);

  const matchingVenueIdsBySport = selectedSportId
    ? (
        await prisma.venueSport.findMany({
          where: { sportId: selectedSportId },
          select: { venueId: true },
        })
      ).map((vs) => vs.venueId)
    : null;

  const [sports, venues] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.venue.findMany({
      where: {
        ...(selectedCity
          ? { city: { contains: selectedCity, mode: "insensitive" } }
          : {}),
        ...(selectedState ? { state: selectedState } : {}),
        ...(onlyVerified ? { isVerified: true } : {}),
        ...(matchingVenueIdsBySport
          ? { id: { in: matchingVenueIdsBySport } }
          : {}),
        ...(queryText
          ? {
              OR: [
                { name: { contains: queryText, mode: "insensitive" } },
                { neighborhood: { contains: queryText, mode: "insensitive" } },
                { address: { contains: queryText, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ isVerified: "desc" }, { createdAt: "desc" }],
      take: 36,
    }),
  ]);

  const venueIds = venues.map((v) => v.id);

  const [venueSports, activeBoosts] =
    venueIds.length > 0
      ? await Promise.all([
          prisma.venueSport.findMany({
            where: { venueId: { in: venueIds } },
            include: {
              sport: { select: { id: true, name: true } },
            },
          }),
          prisma.boostCampaign.findMany({
            where: {
              venueId: { in: venueIds },
              status: BoostStatus.ACTIVE,
              endsAt: { gt: new Date() },
            },
            select: { venueId: true },
          }),
        ])
      : [[], []];

  const boostedVenueIdSet = new Set(
    activeBoosts.map((b) => b.venueId).filter((id): id is string => Boolean(id))
  );

  const sportsByVenueId = new Map<
    string,
    Array<{ id: string; name: string; courtCount: number }>
  >();

  for (const vs of venueSports) {
    const current = sportsByVenueId.get(vs.venueId) ?? [];
    current.push({
      id: vs.sport.id,
      name: vs.sport.name,
      courtCount: vs.courtCount,
    });
    sportsByVenueId.set(vs.venueId, current);
  }

  const sortedVenues = [...venues].sort((a, b) => {
    const aBoost = boostedVenueIdSet.has(a.id) ? 1 : 0;
    const bBoost = boostedVenueIdSet.has(b.id) ? 1 : 0;
    return bBoost - aBoost;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Arenas e Quadras Esportivas
          </h1>
          <p className="text-sm text-muted-foreground">
            Encontre quadras verificadas, complexos esportivos e locais oficiais
            para amistosos e campeonatos.
          </p>
        </div>

        {isVenueOwner ? (
          <Link
            href="/venues/new"
            className={cn(
              buttonVariants({ variant: "default" }),
              "gap-1.5 font-semibold"
            )}
          >
            <Plus className="h-4 w-4" />
            <span>Cadastrar Arena</span>
          </Link>
        ) : (
          <Link
            href={`/profile/${user.id}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "text-xs font-semibold"
            )}
          >
            Gerencia uma arena? Ative o perfil Proprietário →
          </Link>
        )}
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="pt-5">
          <form method="GET" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={queryText}
                placeholder="Nome da arena ou bairro..."
                className="h-9 pl-9 text-sm"
              />
            </div>

            <Input
              name="city"
              defaultValue={selectedCity}
              placeholder="Cidade..."
              className="h-9 text-sm"
            />

            <select
              name="state"
              defaultValue={selectedState}
              aria-label="UF"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">Todas as UFs</option>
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
              <option value="">Todas modalidades</option>
              {sports.map((sport) => (
                <option key={sport.id} value={sport.id}>
                  {sport.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  name="verified"
                  value="1"
                  defaultChecked={onlyVerified}
                />
                <span>Verificadas</span>
              </label>
              <Button type="submit" size="sm" className="ml-auto h-9 px-4">
                Buscar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Listagem */}
      {sortedVenues.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Building2 className="mb-3 h-10 w-10 text-muted-foreground/60" />
            <p className="text-base font-semibold">
              Nenhuma arena encontrada com esses filtros
            </p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Experimente buscar por outra cidade ou limpar o filtro de
              modalidade.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {sortedVenues.map((venue) => {
            const isBoosted = boostedVenueIdSet.has(venue.id);
            const venueSportList = sportsByVenueId.get(venue.id) ?? [];

            return (
              <Card
                key={venue.id}
                className={cn(
                  "flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md",
                  isBoosted && "border-amber-500/60 bg-amber-500/[0.03]"
                )}
              >
                <div>
                  {venue.coverImageUrl ? (
                    <div className="h-36 w-full overflow-hidden border-b bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={venue.coverImageUrl}
                        alt={venue.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex h-24 items-center justify-between border-b bg-gradient-to-r from-primary/15 via-primary/5 to-transparent px-5">
                      <Building2 className="h-8 w-8 text-primary" />
                      <span className="text-xs font-semibold text-muted-foreground">
                        {venue.city}/{venue.state}
                      </span>
                    </div>
                  )}

                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isBoosted && (
                        <Badge className="gap-1 bg-amber-500 text-[11px] text-amber-950 hover:bg-amber-500">
                          <Sparkles className="h-3 w-3" />
                          <span>Destaque</span>
                        </Badge>
                      )}

                      {venue.isVerified && (
                        <Badge
                          variant="secondary"
                          className="gap-1 text-[11px] text-emerald-700 dark:text-emerald-300"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>Verificada</span>
                        </Badge>
                      )}
                    </div>

                    <CardTitle className="line-clamp-1 pt-1 text-lg">
                      {venue.name}
                    </CardTitle>

                    {venue.description && (
                      <CardDescription className="line-clamp-2 text-xs">
                        {venue.description}
                      </CardDescription>
                    )}
                  </CardHeader>

                  <CardContent className="space-y-3 text-xs text-muted-foreground">
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="line-clamp-2">
                        {venue.address}
                        {venue.neighborhood ? ` • ${venue.neighborhood}` : ""} (
                        {venue.city}/{venue.state})
                      </span>
                    </p>

                    <p className="flex items-center gap-1.5 font-semibold text-foreground">
                      <Wallet className="h-3.5 w-3.5 text-primary" />
                      <span>
                        {formatCurrencyBRL(venue.hourlyRateCents)}
                        {venue.hourlyRateCents ? " / hora" : ""}
                      </span>
                    </p>

                    {venueSportList.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {venueSportList.map((s) => (
                          <Badge
                            key={s.id}
                            variant="outline"
                            className="text-[11px]"
                          >
                            {s.name} ({s.courtCount})
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </div>

                <CardFooter className="border-t pt-3">
                  <Link
                    href={`/venues/${venue.id}`}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "w-full font-semibold"
                    )}
                  >
                    {venue.ownerId === user.id
                      ? "Gerenciar Arena"
                      : "Ver Estrutura e Contato"}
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