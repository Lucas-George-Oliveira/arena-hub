import type { ScoringType } from "@/generated/prisma/enums";

export type FieldSurfaceType = "pitch" | "court" | "sand";

export interface TacticalSlotDefinition {
  slotIndex: number;
  roleLabel: string;
  xPercent: number; // 0..100 (esquerda -> direita)
  yPercent: number; // 0..100 (topo ataque -> base defesa/goleiro)
}

export interface FormationDefinition {
  code: string;
  label: string;
  description: string;
  fieldType: FieldSurfaceType;
  slots: TacticalSlotDefinition[];
}

const FUTEBOL_FORMATIONS: FormationDefinition[] = [
  {
    code: "4-3-3",
    label: "4-3-3 Ofensivo",
    description: "Linha de 4 defensores, 3 meio-campistas e 3 atacantes.",
    fieldType: "pitch",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 89 },
      { slotIndex: 1, roleLabel: "LE", xPercent: 16, yPercent: 72 },
      { slotIndex: 2, roleLabel: "ZAG", xPercent: 38, yPercent: 74 },
      { slotIndex: 3, roleLabel: "ZAG", xPercent: 62, yPercent: 74 },
      { slotIndex: 4, roleLabel: "LD", xPercent: 84, yPercent: 72 },
      { slotIndex: 5, roleLabel: "VOL", xPercent: 50, yPercent: 54 },
      { slotIndex: 6, roleLabel: "MC", xPercent: 29, yPercent: 45 },
      { slotIndex: 7, roleLabel: "MC", xPercent: 71, yPercent: 45 },
      { slotIndex: 8, roleLabel: "PE", xPercent: 20, yPercent: 21 },
      { slotIndex: 9, roleLabel: "ATA", xPercent: 50, yPercent: 15 },
      { slotIndex: 10, roleLabel: "PD", xPercent: 80, yPercent: 21 },
    ],
  },
  {
    code: "4-4-2",
    label: "4-4-2 Clássico",
    description: "Duas linhas de 4 equilibradas com dupla de ataque.",
    fieldType: "pitch",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 89 },
      { slotIndex: 1, roleLabel: "LE", xPercent: 16, yPercent: 72 },
      { slotIndex: 2, roleLabel: "ZAG", xPercent: 38, yPercent: 74 },
      { slotIndex: 3, roleLabel: "ZAG", xPercent: 62, yPercent: 74 },
      { slotIndex: 4, roleLabel: "LD", xPercent: 84, yPercent: 72 },
      { slotIndex: 5, roleLabel: "ME", xPercent: 18, yPercent: 47 },
      { slotIndex: 6, roleLabel: "MC", xPercent: 39, yPercent: 50 },
      { slotIndex: 7, roleLabel: "MC", xPercent: 61, yPercent: 50 },
      { slotIndex: 8, roleLabel: "MD", xPercent: 82, yPercent: 47 },
      { slotIndex: 9, roleLabel: "ATA", xPercent: 37, yPercent: 19 },
      { slotIndex: 10, roleLabel: "ATA", xPercent: 63, yPercent: 19 },
    ],
  },
  {
    code: "3-5-2",
    label: "3-5-2 Alas",
    description: "Três zagueiros, meio congestionado com alas e 2 atacantes.",
    fieldType: "pitch",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 89 },
      { slotIndex: 1, roleLabel: "ZAG", xPercent: 27, yPercent: 73 },
      { slotIndex: 2, roleLabel: "ZAG", xPercent: 50, yPercent: 75 },
      { slotIndex: 3, roleLabel: "ZAG", xPercent: 73, yPercent: 73 },
      { slotIndex: 4, roleLabel: "ALE", xPercent: 14, yPercent: 46 },
      { slotIndex: 5, roleLabel: "VOL", xPercent: 38, yPercent: 55 },
      { slotIndex: 6, roleLabel: "VOL", xPercent: 62, yPercent: 55 },
      { slotIndex: 7, roleLabel: "MEI", xPercent: 50, yPercent: 38 },
      { slotIndex: 8, roleLabel: "ALD", xPercent: 86, yPercent: 46 },
      { slotIndex: 9, roleLabel: "ATA", xPercent: 37, yPercent: 18 },
      { slotIndex: 10, roleLabel: "ATA", xPercent: 63, yPercent: 18 },
    ],
  },
  {
    code: "4-2-3-1",
    label: "4-2-3-1 Moderno",
    description: "Dois volantes de contenção, 3 meias móveis e 1 centroavante.",
    fieldType: "pitch",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 89 },
      { slotIndex: 1, roleLabel: "LE", xPercent: 16, yPercent: 73 },
      { slotIndex: 2, roleLabel: "ZAG", xPercent: 38, yPercent: 75 },
      { slotIndex: 3, roleLabel: "ZAG", xPercent: 62, yPercent: 75 },
      { slotIndex: 4, roleLabel: "LD", xPercent: 84, yPercent: 73 },
      { slotIndex: 5, roleLabel: "VOL", xPercent: 37, yPercent: 56 },
      { slotIndex: 6, roleLabel: "VOL", xPercent: 63, yPercent: 56 },
      { slotIndex: 7, roleLabel: "ME", xPercent: 20, yPercent: 35 },
      { slotIndex: 8, roleLabel: "MEI", xPercent: 50, yPercent: 35 },
      { slotIndex: 9, roleLabel: "MD", xPercent: 80, yPercent: 35 },
      { slotIndex: 10, roleLabel: "ATA", xPercent: 50, yPercent: 15 },
    ],
  },
];

const SOCIETY_FORMATIONS: FormationDefinition[] = [
  {
    code: "2-3-1",
    label: "2-3-1 Fut7",
    description: "Dois defensores, 3 no meio-campo e 1 pivô de referência.",
    fieldType: "pitch",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 88 },
      { slotIndex: 1, roleLabel: "ZAG", xPercent: 32, yPercent: 69 },
      { slotIndex: 2, roleLabel: "ZAG", xPercent: 68, yPercent: 69 },
      { slotIndex: 3, roleLabel: "ALA", xPercent: 20, yPercent: 44 },
      { slotIndex: 4, roleLabel: "MEI", xPercent: 50, yPercent: 45 },
      { slotIndex: 5, roleLabel: "ALA", xPercent: 80, yPercent: 44 },
      { slotIndex: 6, roleLabel: "PIV", xPercent: 50, yPercent: 18 },
    ],
  },
  {
    code: "3-2-1",
    label: "3-2-1 Compacto",
    description: "Forte marcação com 3 atrás e transição rápida.",
    fieldType: "pitch",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 88 },
      { slotIndex: 1, roleLabel: "LE", xPercent: 22, yPercent: 67 },
      { slotIndex: 2, roleLabel: "ZAG", xPercent: 50, yPercent: 70 },
      { slotIndex: 3, roleLabel: "LD", xPercent: 78, yPercent: 67 },
      { slotIndex: 4, roleLabel: "MEI", xPercent: 35, yPercent: 42 },
      { slotIndex: 5, roleLabel: "MEI", xPercent: 65, yPercent: 42 },
      { slotIndex: 6, roleLabel: "ATA", xPercent: 50, yPercent: 18 },
    ],
  },
  {
    code: "2-2-2",
    label: "2-2-2 Ofensivo",
    description: "Três duplas equilibradas para pressão alta.",
    fieldType: "pitch",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 88 },
      { slotIndex: 1, roleLabel: "ZAG", xPercent: 33, yPercent: 68 },
      { slotIndex: 2, roleLabel: "ZAG", xPercent: 67, yPercent: 68 },
      { slotIndex: 3, roleLabel: "MEI", xPercent: 30, yPercent: 44 },
      { slotIndex: 4, roleLabel: "MEI", xPercent: 70, yPercent: 44 },
      { slotIndex: 5, roleLabel: "ATA", xPercent: 34, yPercent: 20 },
      { slotIndex: 6, roleLabel: "ATA", xPercent: 66, yPercent: 20 },
    ],
  },
];

const FUTSAL_FORMATIONS: FormationDefinition[] = [
  {
    code: "2-2",
    label: "2-2 Quadrado",
    description: "Equilíbrio clássico de quadra com 2 fixos e 2 na frente.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 88 },
      { slotIndex: 1, roleLabel: "FIX", xPercent: 32, yPercent: 63 },
      { slotIndex: 2, roleLabel: "FIX", xPercent: 68, yPercent: 63 },
      { slotIndex: 3, roleLabel: "ALA", xPercent: 30, yPercent: 26 },
      { slotIndex: 4, roleLabel: "PIV", xPercent: 70, yPercent: 26 },
    ],
  },
  {
    code: "3-1",
    label: "3-1 Losango / Pivô",
    description: "Um fixo centralizado, dois alas abertos e um pivô fixo.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 88 },
      { slotIndex: 1, roleLabel: "FIX", xPercent: 50, yPercent: 66 },
      { slotIndex: 2, roleLabel: "ALA", xPercent: 20, yPercent: 44 },
      { slotIndex: 3, roleLabel: "ALA", xPercent: 80, yPercent: 44 },
      { slotIndex: 4, roleLabel: "PIV", xPercent: 50, yPercent: 19 },
    ],
  },
  {
    code: "1-2-1-1",
    label: "1-2-1-1 Losango",
    description: "Variação dinâmica de amplitude com saída em losango.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 88 },
      { slotIndex: 1, roleLabel: "FIX", xPercent: 50, yPercent: 68 },
      { slotIndex: 2, roleLabel: "ALA", xPercent: 22, yPercent: 46 },
      { slotIndex: 3, roleLabel: "ALA", xPercent: 78, yPercent: 46 },
      { slotIndex: 4, roleLabel: "PIV", xPercent: 50, yPercent: 21 },
    ],
  },
  {
    code: "5-0",
    label: "5-0 Goleiro-Linha",
    description: "Superioridade numérica ofensiva com 5 jogadores avançados.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "G/L", xPercent: 50, yPercent: 60 },
      { slotIndex: 1, roleLabel: "ALA", xPercent: 18, yPercent: 39 },
      { slotIndex: 2, roleLabel: "ALA", xPercent: 82, yPercent: 39 },
      { slotIndex: 3, roleLabel: "PIV", xPercent: 35, yPercent: 18 },
      { slotIndex: 4, roleLabel: "PIV", xPercent: 65, yPercent: 18 },
    ],
  },
];

const BASKETBALL_FORMATIONS: FormationDefinition[] = [
  {
    code: "2-2",
    label: "2-1-2 / Zona",
    description: "Quinteto tradicional com armador, alas e garrafão forte.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "PG", xPercent: 50, yPercent: 78 },
      { slotIndex: 1, roleLabel: "SG", xPercent: 22, yPercent: 55 },
      { slotIndex: 2, roleLabel: "SF", xPercent: 78, yPercent: 55 },
      { slotIndex: 3, roleLabel: "PF", xPercent: 32, yPercent: 24 },
      { slotIndex: 4, roleLabel: "C", xPercent: 68, yPercent: 24 },
    ],
  },
  {
    code: "3-1",
    label: "4-Out 1-In",
    description: "Quatro no perímetro para espaçamento e 1 pivô central.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "PG", xPercent: 50, yPercent: 76 },
      { slotIndex: 1, roleLabel: "SG", xPercent: 18, yPercent: 52 },
      { slotIndex: 2, roleLabel: "SF", xPercent: 82, yPercent: 52 },
      { slotIndex: 3, roleLabel: "PF", xPercent: 26, yPercent: 24 },
      { slotIndex: 4, roleLabel: "C", xPercent: 50, yPercent: 22 },
    ],
  },
  {
    code: "5-0",
    label: "5-Out Aberto",
    description: "Todos abertos no perímetro privilegiando infiltrações.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "PG", xPercent: 50, yPercent: 78 },
      { slotIndex: 1, roleLabel: "SG", xPercent: 18, yPercent: 54 },
      { slotIndex: 2, roleLabel: "SF", xPercent: 82, yPercent: 54 },
      { slotIndex: 3, roleLabel: "PF", xPercent: 26, yPercent: 20 },
      { slotIndex: 4, roleLabel: "C", xPercent: 74, yPercent: 20 },
    ],
  },
];

const HANDBALL_FORMATIONS: FormationDefinition[] = [
  {
    code: "6-0",
    label: "6-0 Barreira",
    description: "Linha defensiva fechada nos 6 metros + pontas velozes.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 89 },
      { slotIndex: 1, roleLabel: "PE", xPercent: 16, yPercent: 30 },
      { slotIndex: 2, roleLabel: "AE", xPercent: 30, yPercent: 54 },
      { slotIndex: 3, roleLabel: "AC", xPercent: 50, yPercent: 58 },
      { slotIndex: 4, roleLabel: "AD", xPercent: 70, yPercent: 54 },
      { slotIndex: 5, roleLabel: "PD", xPercent: 84, yPercent: 30 },
      { slotIndex: 6, roleLabel: "PIV", xPercent: 50, yPercent: 22 },
    ],
  },
  {
    code: "5-1",
    label: "5-1 Avançado",
    description: "Marcador avançado pressionando o armador central.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "GOL", xPercent: 50, yPercent: 89 },
      { slotIndex: 1, roleLabel: "PE", xPercent: 16, yPercent: 32 },
      { slotIndex: 2, roleLabel: "AE", xPercent: 30, yPercent: 58 },
      { slotIndex: 3, roleLabel: "AC", xPercent: 50, yPercent: 45 },
      { slotIndex: 4, roleLabel: "AD", xPercent: 70, yPercent: 58 },
      { slotIndex: 5, roleLabel: "PD", xPercent: 84, yPercent: 32 },
      { slotIndex: 6, roleLabel: "PIV", xPercent: 50, yPercent: 20 },
    ],
  },
];

const VOLLEY_FORMATIONS: FormationDefinition[] = [
  {
    code: "5x1",
    label: "Sistema 5x1",
    description: "Um levantador principal, oposto, 2 ponteiros e 2 centrais.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "PON", xPercent: 22, yPercent: 26 },
      { slotIndex: 1, roleLabel: "CEN", xPercent: 50, yPercent: 24 },
      { slotIndex: 2, roleLabel: "OPO", xPercent: 78, yPercent: 26 },
      { slotIndex: 3, roleLabel: "LEV", xPercent: 78, yPercent: 68 },
      { slotIndex: 4, roleLabel: "LIB", xPercent: 50, yPercent: 72 },
      { slotIndex: 5, roleLabel: "PON", xPercent: 22, yPercent: 68 },
    ],
  },
  {
    code: "6x0",
    label: "Sistema 6x0",
    description: "Rodízio integrado onde quem passa pela rede levanta.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "P4", xPercent: 22, yPercent: 26 },
      { slotIndex: 1, roleLabel: "P3", xPercent: 50, yPercent: 24 },
      { slotIndex: 2, roleLabel: "P2", xPercent: 78, yPercent: 26 },
      { slotIndex: 3, roleLabel: "P1", xPercent: 78, yPercent: 68 },
      { slotIndex: 4, roleLabel: "P6", xPercent: 50, yPercent: 72 },
      { slotIndex: 5, roleLabel: "P5", xPercent: 22, yPercent: 68 },
    ],
  },
  {
    code: "4x2",
    label: "Sistema 4x2",
    description: "Dois levantadores em diagonal e 4 atacantes.",
    fieldType: "court",
    slots: [
      { slotIndex: 0, roleLabel: "PON", xPercent: 22, yPercent: 26 },
      { slotIndex: 1, roleLabel: "LEV", xPercent: 50, yPercent: 24 },
      { slotIndex: 2, roleLabel: "CEN", xPercent: 78, yPercent: 26 },
      { slotIndex: 3, roleLabel: "PON", xPercent: 78, yPercent: 68 },
      { slotIndex: 4, roleLabel: "LEV", xPercent: 50, yPercent: 72 },
      { slotIndex: 5, roleLabel: "CEN", xPercent: 22, yPercent: 68 },
    ],
  },
];

const BEACH_TENNIS_FORMATIONS: FormationDefinition[] = [
  {
    code: "Dupla",
    label: "Dupla Padrão",
    description: "Posicionamento lado esquerdo e lado direito na areia.",
    fieldType: "sand",
    slots: [
      { slotIndex: 0, roleLabel: "ESQ", xPercent: 32, yPercent: 48 },
      { slotIndex: 1, roleLabel: "DIR", xPercent: 68, yPercent: 48 },
    ],
  },
];

export function isDoublesOrIndividualSport(
  sportSlug: string,
  teamSizeMin: number
): boolean {
  const slug = sportSlug.toLowerCase();
  return (
    teamSizeMin <= 2 ||
    slug.includes("futevolei") ||
    slug.includes("beach") ||
    slug.includes("tenis")
  );
}

export function getFormationsForSport(params: {
  sportSlug: string;
  teamSizeMin: number;
  scoringType: ScoringType;
}): FormationDefinition[] {
  const slug = params.sportSlug.toLowerCase();

  if (slug.includes("beach") || slug.includes("futevolei")) {
    return BEACH_TENNIS_FORMATIONS;
  }
  if (slug.includes("volei") || slug.includes("vôlei")) return VOLLEY_FORMATIONS;
  if (slug.includes("basquete")) return BASKETBALL_FORMATIONS;
  if (slug.includes("handebol")) return HANDBALL_FORMATIONS;
  if (slug.includes("futsal")) return FUTSAL_FORMATIONS;
  if (slug.includes("society") || slug.includes("fut7")) return SOCIETY_FORMATIONS;
  if (slug.includes("campo") || params.teamSizeMin >= 11) {
    return FUTEBOL_FORMATIONS;
  }

  if (params.scoringType === "SETS") {
    return params.teamSizeMin <= 3 ? BEACH_TENNIS_FORMATIONS : VOLLEY_FORMATIONS;
  }
  if (params.scoringType === "POINTS") {
    return BASKETBALL_FORMATIONS;
  }
  if (params.teamSizeMin >= 7) return SOCIETY_FORMATIONS;
  return FUTSAL_FORMATIONS;
}

export function resolveActiveFormation(params: {
  sportSlug: string;
  teamSizeMin: number;
  scoringType: ScoringType;
  formationCode?: string | null;
}): FormationDefinition {
  const options = getFormationsForSport(params);
  const found = params.formationCode
    ? options.find((f) => f.code === params.formationCode)
    : undefined;
  return found ?? options[0];
}

export function getPositionAbbreviation(
  position: string | null | undefined,
  fallback = "ATL"
): string {
  if (!position || !position.trim()) return fallback;
  const p = position.trim().toLowerCase();

  if (p.includes("goleiro")) return "GOL";
  if (p.includes("zagueiro")) return "ZAG";
  if (p.includes("lateral")) return "LAT";
  if (p.includes("volante")) return "VOL";
  if (p.includes("meia")) return "MEI";
  if (p.includes("atacante")) return "ATA";
  if (p.includes("fixo")) return "FIX";
  if (p.includes("ala-armador") || p.includes("(sg)")) return "SG";
  if (p.includes("ala-piv") || p.includes("(pf)")) return "PF";
  if (p.includes("armador central")) return "AC";
  if (p.includes("armador") || p.includes("(pg)")) return "PG";
  if (p.includes("ala")) return "ALA";
  if (p.includes("pivô") || p.includes("pivo") || p.includes("(c)")) return "PIV";
  if (p.includes("levantador")) return "LEV";
  if (p.includes("oposto")) return "OPO";
  if (p.includes("ponteiro")) return "PON";
  if (p.includes("central")) return "CEN";
  if (p.includes("líbero") || p.includes("libero")) return "LIB";
  if (p.includes("esquerd")) return "ESQ";
  if (p.includes("direit")) return "DIR";
  if (p.includes("coringa")) return "COR";

  return position
    .trim()
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 3)
    .toUpperCase() || fallback;
}
