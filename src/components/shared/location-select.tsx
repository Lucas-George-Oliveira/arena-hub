"use client";

import { useEffect, useState } from "react";
import { BRAZIL_STATES, fetchCitiesByState } from "@/lib/geo/brazil-locations";

interface LocationSelectProps {
  stateValue: string;
  cityValue: string;
  onStateChange: (uf: string) => void;
  onCityChange: (city: string) => void;
  disabled?: boolean;
  required?: boolean;
  stateRequired?: boolean;
  cityRequired?: boolean;
  allowEmptyState?: boolean;
  allowEmptyCity?: boolean;
  statePlaceholder?: string;
  cityPlaceholder?: string;
  nameState?: string;
  nameCity?: string;
  stateLabel?: string;
  cityLabel?: string;
  hideLabels?: boolean;
  className?: string;
}

export function LocationSelect({
  stateValue,
  cityValue,
  onStateChange,
  onCityChange,
  disabled = false,
  required = true,
  stateRequired,
  cityRequired,
  allowEmptyState = false,
  allowEmptyCity = false,
  statePlaceholder = "Selecione a UF",
  cityPlaceholder = "Selecione o município",
  nameState,
  nameCity,
  stateLabel = "Estado (UF)",
  cityLabel = "Município",
  hideLabels = false,
  className = "",
}: LocationSelectProps) {
  const [cities, setCities] = useState<string[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);

  const isStateRequired = stateRequired ?? (required && !allowEmptyState);
  const isCityRequired = cityRequired ?? (required && !allowEmptyCity);

  useEffect(() => {
    let active = true;

    async function loadCities() {
      if (!stateValue || stateValue.length !== 2) {
        setCities([]);
        return;
      }

      setLoadingCities(true);
      try {
        const list = await fetchCitiesByState(stateValue);
        if (active) {
          setCities(list);
          // Se a cidade atual não pertence ao estado selecionado, limpa para forçar seleção oficial
          if (cityValue && !list.includes(cityValue)) {
            const matched = list.find(
              (item) => item.toLowerCase() === cityValue.trim().toLowerCase()
            );
            onCityChange(matched ?? "");
          }
        }
      } catch {
        if (active) {
          setCities([]);
        }
      } finally {
        if (active) {
          setLoadingCities(false);
        }
      }
    }

    loadCities();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateValue]);

  return (
    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-3 ${className}`}>
      <div>
        {!hideLabels && (
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            {stateLabel}
          </label>
        )}
        <select
          name={nameState}
          aria-label={stateLabel}
          value={stateValue}
          onChange={(e) => {
            onStateChange(e.target.value);
            onCityChange("");
          }}
          disabled={disabled}
          required={isStateRequired}
          className="flex min-h-[44px] w-full rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground shadow-xs outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50 sm:min-h-[38px]"
        >
          <option value="">{statePlaceholder}</option>
          {BRAZIL_STATES.map((st) => (
            <option key={st.uf} value={st.uf}>
              {st.uf} — {st.name}
            </option>
          ))}
        </select>
      </div>

      <div className="sm:col-span-2">
        {!hideLabels && (
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            {cityLabel}
          </label>
        )}
        <select
          name={nameCity}
          aria-label={cityLabel}
          value={cityValue}
          onChange={(e) => onCityChange(e.target.value)}
          disabled={disabled || !stateValue || loadingCities}
          required={isCityRequired}
          className="flex min-h-[44px] w-full rounded-lg border border-border bg-input px-3 py-1.5 text-sm text-foreground shadow-xs outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50 sm:min-h-[38px]"
        >
          <option value="">
            {!stateValue
              ? "Selecione primeiro o estado"
              : loadingCities
                ? "Carregando municípios do IBGE..."
                : cityPlaceholder}
          </option>
          {cities.map((cityName) => (
            <option key={cityName} value={cityName}>
              {cityName}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}