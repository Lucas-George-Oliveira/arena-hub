"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { LocationSelect } from "@/components/shared/location-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ExploreFilterBarProps {
  initialState: string;
  initialCity: string;
  initialSportId: string;
  initialQuery: string;
  sports: Array<{ id: string; name: string }>;
}

export function ExploreFilterBar({
  initialState,
  initialCity,
  initialSportId,
  initialQuery,
  sports,
}: ExploreFilterBarProps) {
  const router = useRouter();

  const [state, setState] = useState(initialState);
  const [city, setCity] = useState(initialCity);
  const [sportId, setSportId] = useState(initialSportId);
  const [query, setQuery] = useState(initialQuery);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (state) params.set("state", state.trim().toUpperCase());
    if (city) params.set("city", city.trim());
    if (sportId) params.set("sportId", sportId);
    if (query.trim()) params.set("q", query.trim());
    router.push(`/explore?${params.toString()}`);
  }

  function handleReset() {
    router.push("/explore");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <LocationSelect
        stateValue={state}
        cityValue={city}
        onStateChange={setState}
        onCityChange={setCity}
        stateLabel="Estado (UF)"
        cityLabel="Município (IBGE)"
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <label
            htmlFor="explore-sport"
            className="block text-xs font-medium text-muted-foreground"
          >
            Modalidade
          </label>
          <select
            id="explore-sport"
            value={sportId}
            onChange={(e) => setSportId(e.target.value)}
            className="flex min-h-[44px] w-full rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 sm:min-h-[38px]"
          >
            <option value="">Todas as modalidades</option>
            {sports.map((sport) => (
              <option key={sport.id} value={sport.id}>
                {sport.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
          <label
            htmlFor="explore-q"
            className="block text-xs font-medium text-muted-foreground"
          >
            Palavra-chave
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="explore-q"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nome, bairro..."
              className="min-h-[44px] pl-9 sm:min-h-[38px]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end md:col-span-2 lg:col-span-1">
          <Button
            type="submit"
            className="min-h-[44px] w-full flex-1 font-semibold sm:min-h-[38px] sm:w-auto"
          >
            Filtrar Região
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleReset}
            className="min-h-[44px] w-full sm:min-h-[38px] sm:w-auto"
          >
            Limpar
          </Button>
        </div>
      </div>
    </form>
  );
}
