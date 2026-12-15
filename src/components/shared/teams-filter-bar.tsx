"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { LocationSelect } from "@/components/shared/location-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface TeamsFilterBarProps {
  initialState: string;
  initialCity: string;
  initialSportId: string;
  initialQuery: string;
  sports: Array<{ id: string; name: string }>;
}

export function TeamsFilterBar({
  initialState,
  initialCity,
  initialSportId,
  initialQuery,
  sports,
}: TeamsFilterBarProps) {
  const router = useRouter();

  const [state, setState] = useState(initialState);
  const [city, setCity] = useState(initialCity);
  const [sportId, setSportId] = useState(initialSportId);
  const [query, setQuery] = useState(initialQuery);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    params.set("state", state.trim().toUpperCase());
    params.set("city", city.trim());
    if (sportId) params.set("sportId", sportId);
    if (query.trim()) params.set("q", query.trim());
    router.push(`/teams?${params.toString()}`);
  }

  function handleReset() {
    setState("");
    setCity("");
    setSportId("");
    setQuery("");
    router.push("/teams?state=&city=");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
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
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label
            htmlFor="teams-sport"
            className="text-xs font-medium text-muted-foreground"
          >
            Modalidade
          </label>
          <select
            id="teams-sport"
            value={sportId}
            onChange={(e) => setSportId(e.target.value)}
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

        <div className="space-y-1 lg:col-span-2">
          <label
            htmlFor="teams-q"
            className="text-xs font-medium text-muted-foreground"
          >
            Nome do Time
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="teams-q"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar time ou atlética..."
              className="h-9 pl-8"
            />
          </div>
        </div>

        <div className="flex items-end gap-2">
          <Button type="submit" size="sm" className="h-9 flex-1 font-semibold">
            Filtrar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="h-9"
          >
            Limpar
          </Button>
        </div>
      </div>
    </form>
  );
}
