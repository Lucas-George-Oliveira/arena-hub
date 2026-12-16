import { z } from "zod";

export const SELF_ASSIGNABLE_ROLES = [
  "PLAYER",
  "ORGANIZER",
  "VENUE_OWNER",
] as const;

export const SKILL_LEVELS = [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
  "COMPETITIVE",
] as const;

export const BRAZILIAN_STATES = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

const usernameRegex = /^[a-z0-9_]+$/;

export const sportProfileEntrySchema = z.object({
  sportId: z.string().trim().min(1, "Selecione uma modalidade válida."),
  position: z
    .string()
    .trim()
    .max(50, "A posição deve ter no máximo 50 caracteres.")
    .nullable()
    .optional(),
  dominantSide: z
    .enum(["Destro", "Canhoto", "Ambidestro"])
    .nullable()
    .optional(),
  skillLevel: z.enum(SKILL_LEVELS).default("INTERMEDIATE"),
});

export const completeOnboardingSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, "Informe seu nome completo (mínimo 3 caracteres).")
    .max(100, "O nome deve ter no máximo 100 caracteres."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "O nome de usuário deve ter pelo menos 3 caracteres.")
    .max(30, "O nome de usuário deve ter no máximo 30 caracteres.")
    .regex(
      usernameRegex,
      "Use apenas letras minúsculas, números e underline (_)."
    ),
  city: z
    .string()
    .trim()
    .min(2, "Informe sua cidade.")
    .max(80, "Nome de cidade muito longo."),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "Selecione uma UF brasileira válida." }
    ),
  primaryRole: z.enum(SELF_ASSIGNABLE_ROLES),
  additionalRoles: z.array(z.enum(SELF_ASSIGNABLE_ROLES)).default([]),
  bio: z
    .string()
    .trim()
    .max(300, "A bio deve ter no máximo 300 caracteres.")
    .nullable()
    .optional(),
  avatarUrl: z
    .string()
    .trim()
    .url("URL de avatar inválida.")
    .nullable()
    .optional(),
  sportProfiles: z.array(sportProfileEntrySchema).max(10).default([]),
});

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, "Informe seu nome completo (mínimo 3 caracteres).")
    .max(100, "O nome deve ter no máximo 100 caracteres."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "O nome de usuário deve ter pelo menos 3 caracteres.")
    .max(30, "O nome de usuário deve ter no máximo 30 caracteres.")
    .regex(
      usernameRegex,
      "Use apenas letras minúsculas, números e underline (_)."
    ),
  bio: z
    .string()
    .trim()
    .max(300, "A bio deve ter no máximo 300 caracteres.")
    .nullable()
    .optional(),
  city: z
    .string()
    .trim()
    .min(2, "Informe sua cidade.")
    .max(80, "Nome de cidade muito longo."),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "Selecione uma UF brasileira válida." }
    ),
  avatarUrl: z
    .string()
    .trim()
    .url("URL de avatar inválida.")
    .nullable()
    .optional(),
});

export const upsertPlayerSportProfileSchema = z.object({
  sportId: z.string().trim().min(1, "Modalidade obrigatória."),
  position: z
    .string()
    .trim()
    .max(50, "A posição deve ter no máximo 50 caracteres.")
    .nullable()
    .optional(),
  dominantSide: z
    .enum(["Destro", "Canhoto", "Ambidestro"])
    .nullable()
    .optional(),
  skillLevel: z.enum(SKILL_LEVELS),
});

export const manageUserRoleSchema = z.object({
  role: z.enum(SELF_ASSIGNABLE_ROLES),
  action: z
    .enum(["ENABLE", "DISABLE", "SET_PRIMARY", "TOGGLE"])
    .default("ENABLE"),
  setAsPrimary: z.boolean().default(true),
});

export const localRankingsQuerySchema = z.object({
  city: z.string().trim().min(2, "Informe a cidade para consultar o ranking."),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "UF inválida." }
    ),
  sportId: z.string().trim().min(1, "Selecione uma modalidade."),
  athleteSortBy: z
    .enum(["ratingPoints", "goalsOrPoints", "mvpCount"])
    .default("ratingPoints"),
  limit: z.number().int().min(1).max(50).default(20),
});

export const submitFederationVerificationSchema = z.object({
  federationName: z
    .string()
    .trim()
    .min(2, "Informe o nome ou sigla da entidade/federação (ex.: FGFS, CBF, CBV).")
    .max(80, "Nome da federação muito longo."),
  federationCode: z
    .string()
    .trim()
    .min(2, "Informe o número de registro ou ID na federação.")
    .max(50, "Código de registro muito longo."),
  sportId: z.string().trim().optional().nullable(),
  documentUrl: z
    .string()
    .trim()
    .min(3, "Envie uma foto da carteirinha ou comprovante da federação."),
});

export type CompleteOnboardingInput = z.infer<typeof completeOnboardingSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpsertPlayerSportProfileInput = z.infer<
  typeof upsertPlayerSportProfileSchema
>;
export type ManageUserRoleInput = z.infer<typeof manageUserRoleSchema>;
export type LocalRankingsQueryInput = z.infer<typeof localRankingsQuerySchema>;
export type SubmitFederationVerificationInput = z.infer<
  typeof submitFederationVerificationSchema
>;