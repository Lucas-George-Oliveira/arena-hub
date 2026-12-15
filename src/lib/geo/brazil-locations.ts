export type RegionCode =
  | "NORTE"
  | "NORDESTE"
  | "CENTRO_OESTE"
  | "SUDESTE"
  | "SUL";

export interface BrazilRegionInfo {
  code: RegionCode;
  name: string;
  states: string[];
}

export interface BrazilStateInfo {
  uf: string;
  name: string;
  region: RegionCode;
}

export const BRAZIL_REGIONS: BrazilRegionInfo[] = [
  {
    code: "NORTE",
    name: "Norte",
    states: ["AC", "AP", "AM", "PA", "RO", "RR", "TO"],
  },
  {
    code: "NORDESTE",
    name: "Nordeste",
    states: ["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"],
  },
  {
    code: "CENTRO_OESTE",
    name: "Centro-Oeste",
    states: ["DF", "GO", "MT", "MS"],
  },
  {
    code: "SUDESTE",
    name: "Sudeste",
    states: ["ES", "MG", "RJ", "SP"],
  },
  {
    code: "SUL",
    name: "Sul",
    states: ["PR", "RS", "SC"],
  },
];

export const BRAZIL_STATES: BrazilStateInfo[] = [
  { uf: "AC", name: "Acre", region: "NORTE" },
  { uf: "AL", name: "Alagoas", region: "NORDESTE" },
  { uf: "AP", name: "Amapá", region: "NORTE" },
  { uf: "AM", name: "Amazonas", region: "NORTE" },
  { uf: "BA", name: "Bahia", region: "NORDESTE" },
  { uf: "CE", name: "Ceará", region: "NORDESTE" },
  { uf: "DF", name: "Distrito Federal", region: "CENTRO_OESTE" },
  { uf: "ES", name: "Espírito Santo", region: "SUDESTE" },
  { uf: "GO", name: "Goiás", region: "CENTRO_OESTE" },
  { uf: "MA", name: "Maranhão", region: "NORDESTE" },
  { uf: "MT", name: "Mato Grosso", region: "CENTRO_OESTE" },
  { uf: "MS", name: "Mato Grosso do Sul", region: "CENTRO_OESTE" },
  { uf: "MG", name: "Minas Gerais", region: "SUDESTE" },
  { uf: "PA", name: "Pará", region: "NORTE" },
  { uf: "PB", name: "Paraíba", region: "NORDESTE" },
  { uf: "PR", name: "Paraná", region: "SUL" },
  { uf: "PE", name: "Pernambuco", region: "NORDESTE" },
  { uf: "PI", name: "Piauí", region: "NORDESTE" },
  { uf: "RJ", name: "Rio de Janeiro", region: "SUDESTE" },
  { uf: "RN", name: "Rio Grande do Norte", region: "NORDESTE" },
  { uf: "RS", name: "Rio Grande do Sul", region: "SUL" },
  { uf: "RO", name: "Rondônia", region: "NORTE" },
  { uf: "RR", name: "Roraima", region: "NORTE" },
  { uf: "SC", name: "Santa Catarina", region: "SUL" },
  { uf: "SP", name: "São Paulo", region: "SUDESTE" },
  { uf: "SE", name: "Sergipe", region: "NORDESTE" },
  { uf: "TO", name: "Tocantins", region: "NORTE" },
];

const citiesCache = new Map<string, string[]>();

export function normalizeGeoText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getRegionByState(uf: string): RegionCode | null {
  const found = BRAZIL_STATES.find(
    (item) => item.uf === uf.trim().toUpperCase()
  );
  return found?.region ?? null;
}

export function getStatesByRegions(regions: RegionCode[]): string[] {
  const stateSet = new Set<string>();
  for (const regionCode of regions) {
    const region = BRAZIL_REGIONS.find((r) => r.code === regionCode);
    region?.states.forEach((uf) => stateSet.add(uf));
  }
  return Array.from(stateSet);
}

export function formatCityState(city: string, state: string): string {
  return `${city.trim()} - ${state.trim().toUpperCase()}`;
}

interface IbgeMunicipioResponse {
  nome: string;
}

export async function fetchCitiesByState(uf: string): Promise<string[]> {
  const normalizedUf = uf.trim().toUpperCase();
  if (!normalizedUf || normalizedUf.length !== 2) {
    return [];
  }

  const cached = citiesCache.get(normalizedUf);
  if (cached) {
    return cached;
  }

  const response = await fetch(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${normalizedUf}/municipios?orderBy=nome`,
    {
      next: { revalidate: 60 * 60 * 24 * 30 }, // Cache de 30 dias no Next.js
    }
  );

  if (!response.ok) {
    throw new Error(`Não foi possível carregar municípios de ${normalizedUf}.`);
  }

  const data = (await response.json()) as IbgeMunicipioResponse[];
  const cities = data.map((item) => item.nome.trim());
  citiesCache.set(normalizedUf, cities);
  return cities;
}

export async function resolveOfficialCityName(
  rawCity: string,
  rawState: string
): Promise<{ city: string; state: string }> {
  const state = rawState.trim().toUpperCase();
  // Remove sufixos acidentais como "Goiânia - GO" ou "Goiânia/GO"
  const cleanedCity = rawCity
    .replace(new RegExp(`[\\s-/]+${state}$`, "i"), "")
    .trim();

  try {
    const officialCities = await fetchCitiesByState(state);
    const targetNormalized = normalizeGeoText(cleanedCity);

    const exactMatch = officialCities.find(
      (official) => normalizeGeoText(official) === targetNormalized
    );

    if (exactMatch) {
      return { city: exactMatch, state };
    }
  } catch {
    // Fallback caso a API do IBGE esteja momentaneamente inacessível
  }

  const titleCased = cleanedCity
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) =>
      ["de", "da", "do", "das", "dos", "e"].includes(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");

  return { city: titleCased || cleanedCity, state };
}

export type ChampionshipGeoScope =
  | "MUNICIPAL"
  | "INTERMUNICIPAL"
  | "STATE"
  | "REGIONAL"
  | "NATIONAL";

export function checkTeamChampionshipGeographicEligibility(
  team: { city: string; state: string },
  championship: {
    city: string;
    state: string;
    scope: ChampionshipGeoScope;
    targetCities: string[];
    targetStates: string[];
    targetRegions: string[];
  }
): { eligible: true } | { eligible: false; reason: string } {
  const teamCity = team.city.trim();
  const teamState = team.state.trim().toUpperCase();
  const champCity = championship.city.trim();
  const champState = championship.state.trim().toUpperCase();

  switch (championship.scope) {
    case "MUNICIPAL": {
      const sameCity =
        normalizeGeoText(teamCity) === normalizeGeoText(champCity);
      const sameState = teamState === champState;
      if (!sameCity || !sameState) {
        return {
          eligible: false,
          reason: `Este campeonato tem abrangência municipal (${champCity}/${champState}). Sua equipe (${teamCity}/${teamState}) não pertence ao município sede.`,
        };
      }
      return { eligible: true };
    }

    case "INTERMUNICIPAL": {
      const teamCityStateNormalized = normalizeGeoText(
        formatCityState(teamCity, teamState)
      );
      const allowedNormalized = new Set(
        championship.targetCities.map((item) => normalizeGeoText(item))
      );
      if (allowedNormalized.size === 0) {
        allowedNormalized.add(
          normalizeGeoText(formatCityState(champCity, champState))
        );
      }

      if (!allowedNormalized.has(teamCityStateNormalized)) {
        const listedCities =
          championship.targetCities.length > 0
            ? championship.targetCities.join(", ")
            : formatCityState(champCity, champState);
        return {
          eligible: false,
          reason: `Este campeonato intermunicipal aceita apenas equipes dos municípios participantes (${listedCities}). Sua equipe é de ${teamCity}/${teamState}.`,
        };
      }
      return { eligible: true };
    }

    case "STATE": {
      const allowedStates =
        championship.targetStates.length > 0
          ? championship.targetStates.map((uf) => uf.trim().toUpperCase())
          : [champState];

      if (!allowedStates.includes(teamState)) {
        return {
          eligible: false,
          reason: `Este campeonato é estadual (${allowedStates.join(", ")}). Equipes de ${teamState} não atendem à abrangência do torneio.`,
        };
      }
      return { eligible: true };
    }

    case "REGIONAL": {
      const regionStates = getStatesByRegions(
        championship.targetRegions.map((r) =>
          r.trim().toUpperCase()
        ) as RegionCode[]
      );
      const allowedStates = new Set([
        ...championship.targetStates.map((uf) => uf.trim().toUpperCase()),
        ...regionStates,
      ]);

      if (allowedStates.size === 0) {
        allowedStates.add(champState);
      }

      if (!allowedStates.has(teamState)) {
        const regionNames = championship.targetRegions
          .map(
            (code) =>
              BRAZIL_REGIONS.find(
                (r) => r.code === code.trim().toUpperCase()
              )?.name ?? code
          )
          .join(", ");
        return {
          eligible: false,
          reason: `Este campeonato é regional (${regionNames || Array.from(allowedStates).join(", ")}). Equipes de ${teamState} estão fora da região abrangida.`,
        };
      }
      return { eligible: true };
    }

    case "NATIONAL":
    default:
      if (!teamCity || !teamState) {
        return {
          eligible: false,
          reason:
            "A equipe precisa ter cidade e estado cadastrados para se inscrever.",
        };
      }
      return { eligible: true };
  }
}