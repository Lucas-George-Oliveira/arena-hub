import type { TiebreakerCriterion } from "@/validations/championship.schema";

export type SportScoringType = "GOALS" | "POINTS" | "SETS";

export interface ParsedSportStatSchema {
  primaryScoreLabel: string;
  assistsLabel: string;
  defenseLabel: string;
  hasSets: boolean;
  hasCards: boolean;
  positions: string[];
}

export function parseSportStatSchema(
  raw: unknown,
  scoringType: SportScoringType = "GOALS"
): ParsedSportStatSchema {
  const record =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const defaultPrimary =
    scoringType === "GOALS"
      ? "Gols"
      : scoringType === "SETS"
        ? "Pontos"
        : "Pontos";

  return {
    primaryScoreLabel:
      typeof record.primaryScoreLabel === "string" &&
      record.primaryScoreLabel.trim()
        ? record.primaryScoreLabel
        : defaultPrimary,
    assistsLabel:
      typeof record.assistsLabel === "string" && record.assistsLabel.trim()
        ? record.assistsLabel
        : "Assistências",
    defenseLabel:
      typeof record.defenseLabel === "string" && record.defenseLabel.trim()
        ? record.defenseLabel
        : "Defesas",
    hasSets:
      typeof record.hasSets === "boolean"
        ? record.hasSets
        : scoringType === "SETS",
    hasCards:
      typeof record.hasCards === "boolean"
        ? record.hasCards
        : scoringType === "GOALS",
    positions: Array.isArray(record.positions)
      ? record.positions.filter((p): p is string => typeof p === "string")
      : [],
  };
}

export function getAllowedTiebreakersForSport(params: {
  scoringType: SportScoringType;
  hasCards: boolean;
}): TiebreakerCriterion[] {
  const { scoringType, hasCards } = params;

  if (scoringType === "SETS") {
    return [
      "POINTS",
      "WINS",
      "SET_DIFF",
      "GAME_DIFF",
      "POINT_DIFF",
      "POINTS_FOR",
      "HEAD_TO_HEAD",
    ];
  }

  if (scoringType === "POINTS") {
    return [
      "POINTS",
      "WINS",
      "POINT_DIFF",
      "POINTS_FOR",
      "HEAD_TO_HEAD",
      ...(hasCards
        ? (["RED_CARDS", "YELLOW_CARDS"] as TiebreakerCriterion[])
        : []),
    ];
  }

  return [
    "POINTS",
    "WINS",
    "GOAL_DIFF",
    "GOALS_FOR",
    "HEAD_TO_HEAD",
    ...(hasCards
      ? (["RED_CARDS", "YELLOW_CARDS"] as TiebreakerCriterion[])
      : []),
  ];
}
