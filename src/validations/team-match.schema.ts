import { z } from "zod";
import { BRAZILIAN_STATES, SKILL_LEVELS } from "@/validations/profile.schema";

export const TEAM_MEMBER_ROLES = [
  "CAPTAIN",
  "CO_CAPTAIN",
  "COACH",
  "MEMBER",
] as const;

export const createTeamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "O nome da equipe deve ter pelo menos 3 caracteres.")
      .max(80, "O nome da equipe deve ter no máximo 80 caracteres."),
    sportId: z.string().trim().min(1, "Selecione uma modalidade."),
    city: z
      .string()
      .trim()
      .min(2, "Informe a cidade da equipe.")
      .max(80, "Nome de cidade muito longo."),
    state: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        (val): val is (typeof BRAZILIAN_STATES)[number] =>
          BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
        { message: "Selecione uma UF válida." }
      ),
    skillLevel: z.enum(SKILL_LEVELS).default("INTERMEDIATE"),
    description: z
      .string()
      .trim()
      .max(500, "A descrição deve ter no máximo 500 caracteres.")
      .nullable()
      .optional(),
    logoUrl: z
      .string()
      .trim()
      .url("URL de escudo inválida.")
      .nullable()
      .optional(),
    isUniversityAthletic: z.boolean().default(false),
    universityName: z
      .string()
      .trim()
      .max(120, "O nome da instituição deve ter no máximo 120 caracteres.")
      .nullable()
      .optional(),
    publishRecruitingPost: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.isUniversityAthletic && !data.universityName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["universityName"],
        message: "Informe o nome da universidade ou faculdade da atlética.",
      });
    }
  });

export const updateTeamSchema = z
  .object({
    teamId: z.string().trim().min(1, "Identificador da equipe obrigatório."),
    name: z
      .string()
      .trim()
      .min(3, "O nome da equipe deve ter pelo menos 3 caracteres.")
      .max(80, "O nome da equipe deve ter no máximo 80 caracteres."),
    city: z
      .string()
      .trim()
      .min(2, "Informe a cidade da equipe.")
      .max(80, "Nome de cidade muito longo."),
    state: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        (val): val is (typeof BRAZILIAN_STATES)[number] =>
          BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
        { message: "Selecione uma UF válida." }
      ),
    skillLevel: z.enum(SKILL_LEVELS),
    description: z
      .string()
      .trim()
      .max(500, "A descrição deve ter no máximo 500 caracteres.")
      .nullable()
      .optional(),
    logoUrl: z
      .string()
      .trim()
      .url("URL de escudo inválida.")
      .nullable()
      .optional(),
    isUniversityAthletic: z.boolean().default(false),
    universityName: z
      .string()
      .trim()
      .max(120, "O nome da instituição deve ter no máximo 120 caracteres.")
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.isUniversityAthletic && !data.universityName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["universityName"],
        message: "Informe o nome da universidade ou faculdade da atlética.",
      });
    }
  });

export const inviteTeamMemberSchema = z.object({
  teamId: z.string().trim().min(1, "Identificador da equipe obrigatório."),
  targetUsernameOrEmail: z
    .string()
    .trim()
    .min(3, "Informe o @username ou e-mail do atleta."),
  role: z.enum(["CO_CAPTAIN", "COACH", "MEMBER"]).default("MEMBER"),
  jerseyNumber: z.number().int().min(0).max(999).nullable().optional(),
  position: z.string().trim().max(50).nullable().optional(),
});

export const requestJoinTeamSchema = z.object({
  teamId: z.string().trim().min(1, "Identificador da equipe obrigatório."),
  role: z.enum(["MEMBER", "COACH"]).default("MEMBER"),
  position: z.string().trim().max(50).nullable().optional(),
  jerseyNumber: z.number().int().min(0).max(999).nullable().optional(),
});

export const deleteTeamSchema = z.object({
  teamId: z.string().trim().min(1, "Identificador da equipe obrigatório."),
});

export const updateTeamLineupSchema = z
  .object({
    teamId: z.string().trim().min(1, "Identificador da equipe obrigatório."),
    formation: z
      .string()
      .trim()
      .min(2, "Selecione um esquema tático válido.")
      .max(20),
    starters: z
      .array(
        z.object({
          memberId: z.string().trim().min(1),
          lineupSlot: z.number().int().min(0).max(20),
        })
      )
      .max(15)
      .default([]),
  })
  .superRefine((data, ctx) => {
    const memberSet = new Set<string>();
    const slotSet = new Set<number>();
    for (const item of data.starters) {
      if (memberSet.has(item.memberId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["starters"],
          message: "Um mesmo atleta não pode ocupar dois slots na prancheta.",
        });
      }
      if (slotSet.has(item.lineupSlot)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["starters"],
          message: "Dois atletas não podem ocupar o mesmo slot tático.",
        });
      }
      memberSet.add(item.memberId);
      slotSet.add(item.lineupSlot);
    }
  });

export const respondTeamMembershipSchema = z.object({
  membershipId: z.string().trim().min(1, "Identificador do vínculo obrigatório."),
  decision: z.enum(["ACCEPT", "DECLINE"]),
});

export const updateTeamMemberSchema = z.object({
  membershipId: z.string().trim().min(1, "Identificador do membro obrigatório."),
  role: z.enum(TEAM_MEMBER_ROLES).optional(),
  jerseyNumber: z.number().int().min(0).max(999).nullable().optional(),
  position: z.string().trim().max(50).nullable().optional(),
  removeMember: z.boolean().default(false),
});

export const createFriendlyChallengeSchema = z.object({
  challengerTeamId: z
    .string()
    .trim()
    .min(1, "Selecione a equipe desafiante."),
  challengedTeamId: z
    .string()
    .trim()
    .min(1)
    .nullable()
    .optional(),
  proposedVenueId: z
    .string()
    .trim()
    .min(1)
    .nullable()
    .optional(),
  city: z
    .string()
    .trim()
    .min(2, "Informe a cidade da partida.")
    .max(80),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "UF inválida." }
    ),
  proposedDate: z.coerce
    .date()
    .refine((date) => !Number.isNaN(date.getTime()), {
      message: "Data e horário inválidos.",
    })
    .refine((date) => date.getTime() > Date.now() - 5 * 60 * 1000, {
      message: "A data proposta do amistoso deve estar no futuro.",
    }),
  skillLevel: z.enum(SKILL_LEVELS).default("INTERMEDIATE"),
  notes: z
    .string()
    .trim()
    .max(400, "As observações devem ter no máximo 400 caracteres.")
    .nullable()
    .optional(),
});

export const searchFriendlyChallengesSchema = z.object({
  city: z.string().trim().optional(),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val) =>
        !val ||
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "UF inválida." }
    )
    .optional(),
  sportId: z.string().trim().optional(),
  skillLevel: z.enum(SKILL_LEVELS).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

export const acceptFriendlyChallengeSchema = z.object({
  challengeId: z.string().trim().min(1, "Identificador do desafio obrigatório."),
  acceptingTeamId: z
    .string()
    .trim()
    .min(1, "Selecione a equipe que aceitará o amistoso."),
  confirmedVenueId: z.string().trim().min(1).nullable().optional(),
  confirmedDate: z.coerce.date().optional(),
});

export const cancelOrDeclineChallengeSchema = z.object({
  challengeId: z.string().trim().min(1, "Identificador do desafio obrigatório."),
  action: z.enum(["DECLINE", "CANCEL"]),
});

export const matchPlayerStatEntrySchema = z.object({
  userId: z.string().uuid("ID de atleta inválido."),
  teamId: z.string().trim().min(1, "ID de equipe inválido."),
  attended: z.boolean().default(true),
  goalsOrPoints: z.number().int().min(0).max(200).default(0),
  assists: z.number().int().min(0).max(200).default(0),
  savesOrBlocks: z.number().int().min(0).max(200).default(0),
  setsWon: z.number().int().min(0).max(10).default(0),
  yellowCards: z.number().int().min(0).max(5).default(0),
  redCards: z.number().int().min(0).max(2).default(0),
  isMvp: z.boolean().default(false),
});

export const recordFriendlyResultSchema = z.object({
  matchId: z.string().trim().min(1, "Identificador da partida obrigatório."),
  homeScore: z.number().int().min(0).max(300),
  awayScore: z.number().int().min(0).max(300),
  venueId: z.string().trim().min(1).nullable().optional(),
  mvpPlayerId: z.string().uuid("ID de MVP inválido.").nullable().optional(),
  scoresheetNotes: z
    .string()
    .trim()
    .max(600, "As notas da súmula devem ter no máximo 600 caracteres.")
    .nullable()
    .optional(),
  playerStats: z.array(matchPlayerStatEntrySchema).default([]),
});

export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;
export type InviteTeamMemberInput = z.infer<typeof inviteTeamMemberSchema>;
export type RequestJoinTeamInput = z.infer<typeof requestJoinTeamSchema>;
export type RespondTeamMembershipInput = z.infer<
  typeof respondTeamMembershipSchema
>;
export type UpdateTeamMemberInput = z.infer<typeof updateTeamMemberSchema>;
export type DeleteTeamInput = z.infer<typeof deleteTeamSchema>;
export type UpdateTeamLineupInput = z.infer<typeof updateTeamLineupSchema>;
export type CreateFriendlyChallengeInput = z.infer<
  typeof createFriendlyChallengeSchema
>;
export type SearchFriendlyChallengesInput = z.infer<
  typeof searchFriendlyChallengesSchema
>;
export type AcceptFriendlyChallengeInput = z.infer<
  typeof acceptFriendlyChallengeSchema
>;
export type CancelOrDeclineChallengeInput = z.infer<
  typeof cancelOrDeclineChallengeSchema
>;
export type MatchPlayerStatEntryInput = z.infer<
  typeof matchPlayerStatEntrySchema
>;
export type RecordFriendlyResultInput = z.infer<
  typeof recordFriendlyResultSchema
>;