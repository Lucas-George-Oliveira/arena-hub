import type { ScoringType } from "@/generated/prisma/enums";

export const BASE_OVERALL = 60;
export const MAX_OVERALL = 99;

export type AthleteCardTier = "bronze" | "silver" | "gold" | "federated";

export interface OverallStatInput {
  matchesPlayed: number;
  wins: number;
  draws: number;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  mvpCount: number;
  titlesWon: number;
  ratingPoints: number;
  isFederated?: boolean;
}

export interface AthleteSubAttribute {
  key: string;
  label: string;
  value: number;
}

export interface CalculatedPlayerOverall {
  overall: number;
  tier: AthleteCardTier;
  attributes: [
    AthleteSubAttribute,
    AthleteSubAttribute,
    AthleteSubAttribute,
    AthleteSubAttribute,
    AthleteSubAttribute,
    AthleteSubAttribute,
  ];
}

function clampStat(value: number, min = BASE_OVERALL, max = MAX_OVERALL): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Resolve o nível visual do Card de Atleta (Bronze, Prata, Ouro ou Federado).
 */
export function resolveAthleteCardTier(
  overall: number,
  isFederated?: boolean
): AthleteCardTier {
  if (isFederated) return "federated";
  if (overall >= 75) return "gold";
  if (overall >= 65) return "silver";
  return "bronze";
}

/**
 * Calcula dinamicamente o Overall (baseline 60, teto 99) e os 6 sub-atributos
 * do Card de Atleta a partir de suas estatísticas reais acumuladas na modalidade.
 */
export function calculatePlayerOverall(
  stats: Partial<OverallStatInput> | null | undefined,
  scoringType: ScoringType = "GOALS"
): CalculatedPlayerOverall {
  const matchesPlayed = Math.max(0, stats?.matchesPlayed ?? 0);
  const wins = Math.max(0, stats?.wins ?? 0);
  const draws = Math.max(0, stats?.draws ?? 0);
  const goalsOrPoints = Math.max(0, stats?.goalsOrPoints ?? 0);
  const assists = Math.max(0, stats?.assists ?? 0);
  const savesOrBlocks = Math.max(0, stats?.savesOrBlocks ?? 0);
  const mvpCount = Math.max(0, stats?.mvpCount ?? 0);
  const titlesWon = Math.max(0, stats?.titlesWon ?? 0);
  const ratingPoints = stats?.ratingPoints ?? 1000;
  const isFederated = Boolean(stats?.isFederated);

  if (matchesPlayed === 0) {
    const overall = clampStat(
      BASE_OVERALL + (isFederated ? 2 : 0) + Math.min(4, titlesWon * 2)
    );
    return {
      overall,
      tier: resolveAthleteCardTier(overall, isFederated),
      attributes: buildAttributesForScoringType(scoringType, {
        pace: BASE_OVERALL,
        attack: BASE_OVERALL,
        passing: BASE_OVERALL,
        dribble: BASE_OVERALL,
        defense: BASE_OVERALL,
        physical: BASE_OVERALL,
      }),
    };
  }

  const winRate = (wins + draws * 0.4) / matchesPlayed;
  const goalsPerGame = goalsOrPoints / matchesPlayed;
  const assistsPerGame = assists / matchesPlayed;
  const defensePerGame = savesOrBlocks / matchesPlayed;
  const mvpRate = mvpCount / matchesPlayed;

  // Normalização de escala para esportes de pontuação alta (ex.: basquete) vs gols/sets
  const attackEfficiency =
    scoringType === "POINTS"
      ? Math.min(18, goalsPerGame * 1.1)
      : scoringType === "SETS"
        ? Math.min(18, goalsPerGame * 2.2)
        : Math.min(18, goalsPerGame * 7.5);

  const assistEfficiency =
    scoringType === "POINTS"
      ? Math.min(14, assistsPerGame * 2.4)
      : Math.min(14, assistsPerGame * 7.0);

  const defenseEfficiency =
    scoringType === "POINTS"
      ? Math.min(14, defensePerGame * 2.2)
      : Math.min(14, defensePerGame * 4.2);

  const experienceBonus = Math.min(8, Math.sqrt(matchesPlayed) * 1.4);
  const ratingBonus = Math.max(-2, Math.min(10, (ratingPoints - 1000) / 40));
  const titleBonus = Math.min(6, titlesWon * 2.5);
  const mvpBonus = Math.min(6, mvpRate * 12);
  const fedBonus = isFederated ? 2 : 0;

  const overall = clampStat(
    BASE_OVERALL +
      experienceBonus +
      winRate * 8 +
      attackEfficiency * 0.45 +
      assistEfficiency * 0.35 +
      defenseEfficiency * 0.3 +
      mvpBonus +
      titleBonus +
      ratingBonus +
      fedBonus
  );

  const pace = clampStat(
    BASE_OVERALL + experienceBonus * 0.7 + winRate * 10 + mvpBonus * 0.9
  );
  const attack = clampStat(
    BASE_OVERALL + attackEfficiency * 1.35 + mvpBonus * 0.6 + ratingBonus * 0.5
  );
  const passing = clampStat(
    BASE_OVERALL + assistEfficiency * 1.55 + winRate * 6 + experienceBonus * 0.5
  );
  const dribble = clampStat(
    BASE_OVERALL +
      (attackEfficiency * 0.7 + assistEfficiency * 0.7) +
      mvpBonus * 0.8 +
      fedBonus
  );
  const defense = clampStat(
    BASE_OVERALL + defenseEfficiency * 1.55 + winRate * 6 + ratingBonus * 0.4
  );
  const physical = clampStat(
    BASE_OVERALL +
      Math.min(16, matchesPlayed * 0.65) +
      titleBonus * 1.4 +
      winRate * 5
  );

  return {
    overall,
    tier: resolveAthleteCardTier(overall, isFederated),
    attributes: buildAttributesForScoringType(scoringType, {
      pace,
      attack,
      passing,
      dribble,
      defense,
      physical,
    }),
  };
}

function buildAttributesForScoringType(
  scoringType: ScoringType,
  values: {
    pace: number;
    attack: number;
    passing: number;
    dribble: number;
    defense: number;
    physical: number;
  }
): [
  AthleteSubAttribute,
  AthleteSubAttribute,
  AthleteSubAttribute,
  AthleteSubAttribute,
  AthleteSubAttribute,
  AthleteSubAttribute,
] {
  if (scoringType === "POINTS") {
    return [
      { key: "VEL", label: "Velocidade", value: values.pace },
      { key: "ARR", label: "Arremesso", value: values.attack },
      { key: "VIS", label: "Visão", value: values.passing },
      { key: "IMP", label: "Impulsão", value: values.dribble },
      { key: "DEF", label: "Defesa", value: values.defense },
      { key: "FIS", label: "Físico", value: values.physical },
    ];
  }

  if (scoringType === "SETS") {
    return [
      { key: "AGL", label: "Agilidade", value: values.pace },
      { key: "ATQ", label: "Ataque", value: values.attack },
      { key: "LEV", label: "Levant.", value: values.passing },
      { key: "REC", label: "Recepção", value: values.dribble },
      { key: "BLQ", label: "Bloqueio", value: values.defense },
      { key: "RES", label: "Resist.", value: values.physical },
    ];
  }

  return [
    { key: "RIT", label: "Ritmo", value: values.pace },
    { key: "FIN", label: "Finaliz.", value: values.attack },
    { key: "PAS", label: "Passe", value: values.passing },
    { key: "DRI", label: "Drible", value: values.dribble },
    { key: "DEF", label: "Defesa", value: values.defense },
    { key: "FIS", label: "Físico", value: values.physical },
  ];
}
