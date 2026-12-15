"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LocationSelect } from "@/components/shared/location-select";
import { Button } from "@/components/ui/button";

interface RankingsFilterBarProps {
  initialState: string;
  initialCity: string;
  initialSportId: string;
  initialSortBy: string;
  sports: Array<{ id: string; name: string }>;
}

export function RankingsFilterBar({
  initialState,
  initialCity,
  initialSportId,
  initialSortBy,
  sports,
}: RankingsFilterBarProps) {
  const router = useRouter();

  const [state, setState] = useState(initialState);
  const [city, setCity] = useState(initialCity);
  const [sportId, setSportId] = useState(initialSportId);
  const [sortBy, setSortBy] = useState(initialSortBy);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state || !city.trim()) return;

    const params = new URLSearchParams();
    params.set("state", state.trim().toUpperCase());
    params.set("city", city.trim());
    if (sportId) params.set("sportId", sportId);
    if (sortBy) params.set("sortBy", sortBy);
    router.push(`/rankings?${params.toString()}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <LocationSelect
        stateValue={state}
        cityValue={city}
        onStateChange={setState}
        onCityChange={setCity}
        stateLabel="Estado (UF) *"
        cityLabel="Município (IBGE) *"
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <select
          value={sportId}
          onChange={(e) => setSportId(e.target.value)}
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
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Critério de Atletas"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
        >
          <option value="ratingPoints">Atletas por Rating (Pontos)</option>
          <option value="goalsOrPoints">Atletas por Gols / Pontos</option>
          <option value="mvpCount">Atletas por Prêmios MVP</option>
        </select>

        <Button
          type="submit"
          size="sm"
          disabled={!state || !city.trim()}
          className="h-9 font-semibold"
        >
          Atualizar Ranking
        </Button>
      </div>
    </form>
  );
}
