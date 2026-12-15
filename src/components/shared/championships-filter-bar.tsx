"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { LocationSelect } from "@/components/shared/location-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CHAMPIONSHIP_SCOPES } from "@/validations/championship.schema";

interface ChampionshipsFilterBarProps {
  initialQuery: string;
  initialSportId: string;
  initialStatus: string;
  initialScope: string;
  initialState: string;
  initialCity: string;
  canCreateChampionship: boolean;
  sports: Array<{ id: string; name: string }>;
}

const SCOPE_LABELS: Record<(typeof CHAMPIONSHIP_SCOPES)[number], string> = {
  MUNICIPAL: "Municipal",
  INTERMUNICIPAL: "Intermunicipal",
  STATE: "Estadual",
  REGIONAL: "Regional",
  NATIONAL: "Nacional",
};

export function ChampionshipsFilterBar({
  initialQuery,
  initialSportId,
  initialStatus,
  initialScope,
  initialState,
  initialCity,
  canCreateChampionship,
  sports,
}: ChampionshipsFilterBarProps) {
  const router = useRouter();

  const [query, setQuery] = useState(initialQuery);
  const [sportId, setSportId] = useState(initialSportId);
  const [status, setStatus] = useState(initialStatus);
  const [scope, setScope] = useState(initialScope);
  const [state, setState] = useState(initialState);
  const [city, setCity] = useState(initialCity);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (sportId) params.set("sportId", sportId);
    if (status) params.set("status", status);
    if (scope) params.set("scope", scope);
    if (state) params.set("state", state.trim().toUpperCase());
    if (city) params.set("city", city.trim());
    router.push(`/championships?${params.toString()}`);
  }

  function handleReset() {
    setQuery("");
    setSportId("");
    setStatus("");
    setScope("");
    setState("");
    setCity("");
    router.push("/championships");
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar torneio por nome..."
            className="h-9 pl-9 text-sm"
          />
        </div>

        <select
          value={sportId}
          onChange={(e) => setSportId(e.target.value)}
          aria-label="Modalidade"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
        >
          <option value="">Todas as modalidades</option>
          {sports.map((sport) => (
            <option key={sport.id} value={sport.id}>
              {sport.name}
            </option>
          ))}
        </select>

        <select
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          aria-label="Abrangência"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
        >
          <option value="">Todas abrangências</option>
          {CHAMPIONSHIP_SCOPES.map((sc) => (
            <option key={sc} value={sc}>
              {SCOPE_LABELS[sc]}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Status"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
        >
          <option value="">Todos os status</option>
          <option value="OPEN_REGISTRATION">Inscrições Abertas</option>
          <option value="IN_PROGRESS">Em Andamento</option>
          <option value="FINISHED">Encerrados</option>
          {canCreateChampionship && (
            <option value="DRAFT">Meus Rascunhos</option>
          )}
        </select>

        <div className="flex gap-2">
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
