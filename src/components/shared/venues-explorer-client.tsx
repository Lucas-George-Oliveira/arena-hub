"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { searchLocalVenuesAction } from "@/actions/venue.actions";
import { EmptyStateCard } from "@/components/shared/empty-state-card";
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
import { cn } from "@/lib/utils";
import type { BRAZILIAN_STATES } from "@/validations/profile.schema";

export interface VenueExplorerItem {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  address: string;
  neighborhood: string | null;
  city: string;
  state: string;
  coverImageUrl: string | null;
  hourlyRateCents: number | null;
  isVerified: boolean;
  isBoosted: boolean;
  sports: Array<{
    sport: {
      id: string;
      name: string;
    };
    courtCount: number;
  }>;
}

interface VenuesExplorerClientProps {
  currentUserId: string;
  canCreateVenue?: boolean;
  initialVenues: VenueExplorerItem[];
  sports: Array<{ id: string; name: string }>;
  initialState: string;
  initialCity: string;
  initialSportId: string;
  initialQuery: string;
  initialOnlyVerified: boolean;
}

function formatCurrencyBRL(cents: number | null): string {
  if (cents === null || cents <= 0) return "Sob consulta";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function VenuesExplorerClient({
  currentUserId,
  canCreateVenue = false,
  initialVenues,
  sports,
  initialState,
  initialCity,
  initialSportId,
  initialQuery,
  initialOnlyVerified,
}: VenuesExplorerClientProps) {
  const [venues, setVenues] = useState<VenueExplorerItem[]>(initialVenues);
  const [state, setState] = useState(initialState);
  const [city, setCity] = useState(initialCity);
  const [sportId, setSportId] = useState(initialSportId);
  const [queryText, setQueryText] = useState(initialQuery);
  const [onlyVerified, setOnlyVerified] = useState(initialOnlyVerified);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function runVenueSearch(params: {
    nextState: string;
    nextCity: string;
    nextSportId: string;
    nextQuery: string;
    nextOnlyVerified: boolean;
  }) {
    setErrorMessage(null);
    setIsSearching(true);

    try {
      const searchParams = new URLSearchParams();
      searchParams.set("state", params.nextState);
      searchParams.set("city", params.nextCity);
      if (params.nextSportId) searchParams.set("sportId", params.nextSportId);
      if (params.nextQuery.trim()) searchParams.set("q", params.nextQuery.trim());
      if (params.nextOnlyVerified) searchParams.set("verified", "1");

      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/venues?${searchParams.toString()}`);
      }

      const result = await searchLocalVenuesAction({
        city: params.nextCity.trim() || undefined,
        state: (params.nextState.trim().toUpperCase() || "") as
          | (typeof BRAZILIAN_STATES)[number]
          | "",
        q: params.nextQuery.trim() || undefined,
        sportId: params.nextSportId || undefined,
        onlyVerified: params.nextOnlyVerified,
        limit: 36,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setVenues(result.data);
    } finally {
      setIsSearching(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runVenueSearch({
      nextState: state,
      nextCity: city,
      nextSportId: sportId,
      nextQuery: queryText,
      nextOnlyVerified: onlyVerified,
    });
  }

  async function handleClear() {
    setState("");
    setCity("");
    setSportId("");
    setQueryText("");
    setOnlyVerified(false);
    await runVenueSearch({
      nextState: "",
      nextCity: "",
      nextSportId: "",
      nextQuery: "",
      nextOnlyVerified: false,
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-5 sm:p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <LocationSelect
              stateValue={state}
              cityValue={city}
              onStateChange={setState}
              onCityChange={setCity}
              allowEmptyState
              allowEmptyCity
              statePlaceholder="Todas as UFs"
              cityPlaceholder="Todos os municípios"
              stateLabel="Estado (UF)"
              cityLabel="Município (IBGE)"
              disabled={isSearching}
            />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Nome da arena ou bairro..."
                  disabled={isSearching}
                  className="min-h-[44px] pl-9 text-sm sm:min-h-[38px]"
                />
              </div>

              <select
                value={sportId}
                onChange={(e) => setSportId(e.target.value)}
                aria-label="Modalidade"
                disabled={isSearching}
                className="flex min-h-[44px] w-full rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 sm:min-h-[38px]"
              >
                <option value="">Todas modalidades</option>
                {sports.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.name}
                  </option>
                ))}
              </select>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-input/60 px-3 text-xs font-medium text-foreground sm:min-h-[38px]">
                <input
                  type="checkbox"
                  checked={onlyVerified}
                  onChange={(e) => setOnlyVerified(e.target.checked)}
                  disabled={isSearching}
                  className="h-4 w-4 accent-primary"
                />
                <span>Somente verificadas</span>
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="submit"
                  disabled={isSearching}
                  className="min-h-[44px] w-full flex-1 font-semibold sm:min-h-[38px] sm:w-auto"
                >
                  {isSearching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Buscar Arenas"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isSearching}
                  onClick={handleClear}
                  className="min-h-[44px] w-full sm:min-h-[38px] sm:w-auto"
                >
                  Limpar
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {venues.length === 0 ? (
        <EmptyStateCard
          icon={<Building2 className="h-6 w-6" />}
          title="Nenhuma arena encontrada com esses filtros"
          description="Tente selecionar outro município ou cadastre um complexo esportivo para receber jogos e campeonatos."
          actionLabel={
            canCreateVenue
              ? "+ Cadastrar Arena"
              : "Solicitar Credenciamento de Arena"
          }
          actionHref={canCreateVenue ? "/venues/new" : `/profile/${currentUserId}`}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {venues.map((venue) => (
            <Card
              key={venue.id}
              className={cn(
                "flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md",
                venue.isBoosted && "border-amber-500/60 bg-amber-500/[0.03]"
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
                    {venue.isBoosted && (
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

                  {venue.sports.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {venue.sports.map((s) => (
                        <Badge
                          key={s.sport.id}
                          variant="outline"
                          className="text-[11px]"
                        >
                          {s.sport.name} ({s.courtCount})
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
                  {venue.ownerId === currentUserId
                    ? "Gerenciar Arena"
                    : "Ver Estrutura e Contato"}
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
