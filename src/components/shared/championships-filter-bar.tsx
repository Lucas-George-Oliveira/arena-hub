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
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div className="relative md:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar torneio por nome..."
            className="min-h-[44px] pl-9 text-sm sm:min-h-[38px]"
          />
        </div>

        <select
          value={sportId}
          onChange={(e) => setSportId(e.target.value)}
          aria-label="Modalidade"
          className="flex min-h-[44px] w-full rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 sm:min-h-[38px]"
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
          className="flex min-h-[44px] w-full rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 sm:min-h-[38px]"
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
          className="flex min-h-[44px] w-full rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 sm:min-h-[38px]"
        >
          <option value="">Todos os status</option>
          <option value="OPEN_REGISTRATION">Inscrições Abertas</option>
          <option value="IN_PROGRESS">Em Andamento</option>
          <option value="FINISHED">Encerrados</option>
          {canCreateChampionship && (
            <option value="DRAFT">Meus Rascunhos</option>
          )}
        </select>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          type="submit"
          className="min-h-[44px] w-full font-semibold sm:min-h-[38px] sm:w-auto sm:px-6"
        >
          Filtrar Campeonatos
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={handleReset}
          className="min-h-[44px] w-full sm:min-h-[38px] sm:w-auto sm:px-5"
        >
          Limpar
        </Button>
      </div>
    </form>
  );
}
