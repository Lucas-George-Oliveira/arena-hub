"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { searchLocalVenuesAction } from "@/actions/venue.actions";
import { EmptyStateCard } from "@/components/shared/empty-state-card";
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
import { cn } from "@/lib/utils";
import type { BRAZILIAN_STATES } from "@/validations/profile.schema";

export interface ExploreVenueItem {
  id: string;
  name: string;
  address: string;
  neighborhood: string | null;
  isVerified: boolean;
  isBoosted: boolean;
  sports: Array<{
    sport: {
      id: string;
      name: string;
    };
  }>;
}

interface ExploreVenuesSectionProps {
  initialVenues: ExploreVenueItem[];
  city: string;
  state: string;
  sportId: string;
  query: string;
  canCreateVenue?: boolean;
}

export function ExploreVenuesSection({
  initialVenues,
  city,
  state,
  sportId,
  query,
  canCreateVenue = false,
}: ExploreVenuesSectionProps) {
  const [venues, setVenues] = useState<ExploreVenueItem[]>(initialVenues);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleToggleVerified(checked: boolean) {
    setOnlyVerified(checked);
    setIsLoading(true);
    try {
      const response = await searchLocalVenuesAction({
        city: city || undefined,
        state: (state || "") as (typeof BRAZILIAN_STATES)[number] | "",
        q: query || undefined,
        sportId: sportId || undefined,
        onlyVerified: checked,
        limit: 12,
      });

      if (response.success) {
        setVenues(response.data);
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold">
            Arenas & Quadras em {city}/{state}
          </h2>
        </div>

        <div className="flex items-center gap-4">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <input
              type="checkbox"
              checked={onlyVerified}
              onChange={(e) => handleToggleVerified(e.target.checked)}
              disabled={isLoading}
            />
            <span>Somente verificadas</span>
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          </label>

          <Link
            href={`/venues?state=${encodeURIComponent(state)}&city=${encodeURIComponent(city)}`}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Ver todas →
          </Link>
        </div>
      </div>

      {venues.length === 0 ? (
        <EmptyStateCard
          icon={<MapPin className="h-6 w-6" />}
          title={`Nenhuma arena cadastrada em ${city}/${state}`}
          description="Ainda não há quadras ou complexos esportivos listados para esses filtros na cidade selecionada."
          actionLabel={
            canCreateVenue ? "+ Cadastrar Arena" : "Explorar Todas as Arenas"
          }
          actionHref={canCreateVenue ? "/venues/new" : "/venues"}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((venue) => (
            <Card
              key={venue.id}
              className={cn(
                "flex flex-col justify-between",
                venue.isBoosted &&
                  "border-amber-500/60 bg-amber-500/[0.03] shadow-sm"
              )}
            >
              <CardHeader className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {venue.isBoosted && (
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
          ))}
        </div>
      )}
    </section>
  );
}
