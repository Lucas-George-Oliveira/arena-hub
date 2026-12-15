import { z } from "zod";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";
import { matchPlayerStatEntrySchema } from "@/validations/team-match.schema";

export const CHAMPIONSHIP_FORMATS = [
  "LEAGUE",
  "KNOCKOUT",
  "DOUBLE_ELIMINATION",
  "GROUP_KNOCKOUT",
] as const;

export const TIEBREAKER_CRITERIA = [
  "POINTS",
  "WINS",
  "GOAL_DIFF",
  "GOALS_FOR",
  "HEAD_TO_HEAD",
  "SET_DIFF",
  "POINT_DIFF",
  "POINTS_FOR",
  "GAME_DIFF",
  "RED_CARDS",
  "YELLOW_CARDS",
] as const;

export type TiebreakerCriterion = (typeof TIEBREAKER_CRITERIA)[number];

export const CHAMPIONSHIP_SCOPES = [
  "MUNICIPAL",
  "INTERMUNICIPAL",
  "STATE",
  "REGIONAL",
  "NATIONAL",
] as const;

export const createChampionshipSchema = z
  .object({
    scope: z.enum(CHAMPIONSHIP_SCOPES).default("MUNICIPAL"),
    targetCities: z.array(z.string().trim().min(2)).default([]),
    targetStates: z.array(z.string().trim().length(2)).default([]),
    targetRegions: z.array(z.string().trim().min(2)).default([]),
    name: z
      .string()
      .trim()
      .min(4, "O nome do campeonato deve ter pelo menos 4 caracteres.")
      .max(120, "O nome do campeonato deve ter no máximo 120 caracteres."),
    sportId: z.string().trim().min(1, "Selecione uma modalidade esportiva."),
    venueId: z.string().trim().min(1).nullable().optional(),
    description: z
      .string()
      .trim()
      .max(1000, "A descrição deve ter no máximo 1000 caracteres.")
      .nullable()
      .optional(),
    rulesText: z
      .string()
      .trim()
      .max(10000, "O regulamento excede o limite de 10.000 caracteres.")
      .nullable()
      .optional(),
    bannerUrl: z
      .string()
      .trim()
      .url("URL de banner inválida.")
      .nullable()
      .optional(),
    city: z
      .string()
      .trim()
      .min(2, "Informe a cidade sede do campeonato.")
      .max(80),
    state: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        (val): val is (typeof BRAZILIAN_STATES)[number] =>
          BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
        { message: "Selecione uma UF válida." }
      ),
    format: z.enum(CHAMPIONSHIP_FORMATS),
    minTeams: z
      .number()
      .int()
      .min(2, "O campeonato precisa de no mínimo 2 equipes.")
      .max(64)
      .default(4),
    maxTeams: z
      .number()
      .int()
      .min(2, "O limite máximo deve ser de pelo menos 2 equipes.")
      .max(64, "O limite máximo suportado é de 64 equipes."),
    registrationFeeCents: z
      .number()
      .int()
      .min(0, "O valor da inscrição não pode ser negativo.")
      .max(10000000)
      .default(0),
    prizePoolDescription: z
      .string()
      .trim()
      .max(300, "A descrição da premiação deve ter no máximo 300 caracteres.")
      .nullable()
      .optional(),
    registrationDeadline: z.coerce.date({
      message: "Informe uma data limite de inscrição válida.",
    }),
    startDate: z.coerce.date({
      message: "Informe uma data de início válida.",
    }),
    endDate: z.coerce.date().nullable().optional(),
    tiebreakerOrder: z
      .array(z.enum(TIEBREAKER_CRITERIA))
      .min(1, "Defina pelo menos um critério de desempate.")
      .default([
        "POINTS",
        "WINS",
        "GOAL_DIFF",
        "GOALS_FOR",
        "HEAD_TO_HEAD",
        "RED_CARDS",
        "YELLOW_CARDS",
      ]),
    pointsWin: z.number().int().min(1).max(10).default(3),
    pointsDraw: z.number().int().min(0).max(5).default(1),
    pointsLoss: z.number().int().min(0).max(5).default(0),
    publishImmediately: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.minTeams > data.maxTeams) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minTeams"],
        message: "O mínimo de equipes não pode ser maior que o máximo.",
      });
    }

    if (data.registrationDeadline.getTime() > data.startDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["registrationDeadline"],
        message:
          "O prazo final de inscrições deve ser anterior ou igual à data de início.",
      });
    }

    if (data.endDate && data.endDate.getTime() < data.startDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "A data de encerramento não pode ser anterior ao início.",
      });
    }
  });

export const updateChampionshipSchema = z.object({
  championshipId: z.string().trim().min(1, "ID do campeonato obrigatório."),
  name: z.string().trim().min(4).max(120).optional(),
  venueId: z.string().trim().min(1).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  rulesText: z.string().trim().max(10000).nullable().optional(),
  bannerUrl: z.string().trim().url().nullable().optional(),
  prizePoolDescription: z.string().trim().max(300).nullable().optional(),
  status: z
    .enum(["DRAFT", "OPEN_REGISTRATION", "CANCELLED"])
    .optional(),
  tiebreakerOrder: z.array(z.enum(TIEBREAKER_CRITERIA)).min(1).optional(),
});

export const reviewRegistrationSchema = z.object({
  registrationId: z.string().trim().min(1, "ID da inscrição obrigatório."),
  decision: z.enum(["APPROVE", "REJECT"]),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const generateChampionshipScheduleSchema = z.object({
  championshipId: z.string().trim().min(1, "ID do campeonato obrigatório."),
  groupCount: z.number().int().min(2).max(16).optional(),
  roundRobinLegs: z.union([z.literal(1), z.literal(2)]).default(1),
  includeThirdPlaceMatch: z.boolean().default(false),
  shuffleTeams: z.boolean().default(true),
});

export const advanceToKnockoutStageSchema = z.object({
  championshipId: z.string().trim().min(1, "ID do campeonato obrigatório."),
  qualifiersPerGroup: z.number().int().min(1).max(4).default(2),
  includeThirdPlaceMatch: z.boolean().default(false),
});

export const recordChampionshipMatchResultSchema = z
  .object({
    matchId: z.string().trim().min(1, "ID da partida obrigatório."),
    homeScore: z.number().int().min(0).max(300),
    awayScore: z.number().int().min(0).max(300),
    homePenaltyScore: z.number().int().min(0).max(50).nullable().optional(),
    awayPenaltyScore: z.number().int().min(0).max(50).nullable().optional(),
    isWalkover: z.boolean().default(false),
    venueId: z.string().trim().min(1).nullable().optional(),
    mvpPlayerId: z.string().uuid("ID de MVP inválido.").nullable().optional(),
    scoresheetNotes: z.string().trim().max(800).nullable().optional(),
    playerStats: z.array(matchPlayerStatEntrySchema).default([]),
  })
  .superRefine((data, ctx) => {
    const hasHomePen =
      data.homePenaltyScore !== null && data.homePenaltyScore !== undefined;
    const hasAwayPen =
      data.awayPenaltyScore !== null && data.awayPenaltyScore !== undefined;

    if (hasHomePen !== hasAwayPen) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["homePenaltyScore"],
        message:
          "Informe o placar de pênaltis/desempate de ambas as equipes.",
      });
    }

    if (
      hasHomePen &&
      hasAwayPen &&
      data.homePenaltyScore === data.awayPenaltyScore
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["awayPenaltyScore"],
        message: "A disputa de pênaltis não pode terminar empatada.",
      });
    }
  });

export const finalizeChampionshipSchema = z.object({
  championshipId: z.string().trim().min(1, "ID do campeonato obrigatório."),
  mvpPlayerId: z.string().uuid("ID de atleta inválido.").nullable().optional(),
});

export type CreateChampionshipInput = z.infer<typeof createChampionshipSchema>;
export type UpdateChampionshipInput = z.infer<typeof updateChampionshipSchema>;
export type ReviewRegistrationInput = z.infer<typeof reviewRegistrationSchema>;
export type GenerateChampionshipScheduleInput = z.infer<
  typeof generateChampionshipScheduleSchema
>;
export type AdvanceToKnockoutStageInput = z.infer<
  typeof advanceToKnockoutStageSchema
>;
export type RecordChampionshipMatchResultInput = z.infer<
  typeof recordChampionshipMatchResultSchema
>;
export type FinalizeChampionshipInput = z.infer<
  typeof finalizeChampionshipSchema
>;