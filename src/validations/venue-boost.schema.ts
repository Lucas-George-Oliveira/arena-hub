import { z } from "zod";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export const BOOST_TARGET_TYPES = ["CHAMPIONSHIP", "VENUE"] as const;

export const USER_FEED_POST_TYPES = [
  "VENUE_NEWS",
  "TEAM_RECRUITING",
  "GENERAL",
] as const;

export const ALL_FEED_POST_TYPES = [
  "CHAMPIONSHIP_OPEN",
  "MATCH_RESULT",
  "BADGE_EARNED",
  "VENUE_NEWS",
  "TEAM_RECRUITING",
  "GENERAL",
] as const;

export const venueSportEntrySchema = z.object({
  sportId: z.string().trim().min(1, "Selecione uma modalidade válida."),
  courtCount: z
    .number()
    .int()
    .min(1, "Informe pelo menos 1 quadra/campo.")
    .max(50, "Limite máximo de 50 quadras por modalidade.")
    .default(1),
  surfaceType: z
    .string()
    .trim()
    .max(80, "O tipo de piso deve ter no máximo 80 caracteres.")
    .nullable()
    .optional(),
});

export const venueAmenitiesSchema = z
  .object({
    parking: z.boolean().optional(),
    lockerRoom: z.boolean().optional(),
    lighting: z.boolean().optional(),
    bar: z.boolean().optional(),
    wifi: z.boolean().optional(),
    bleachers: z.boolean().optional(),
    equipmentRental: z.boolean().optional(),
    accessible: z.boolean().optional(),
  })
  .passthrough();

export const createVenueSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "O nome da arena/quadra deve ter pelo menos 3 caracteres.")
    .max(120, "O nome deve ter no máximo 120 caracteres."),
  description: z
    .string()
    .trim()
    .max(1000, "A descrição deve ter no máximo 1000 caracteres.")
    .nullable()
    .optional(),
  address: z
    .string()
    .trim()
    .min(5, "Informe o endereço completo da arena.")
    .max(200),
  neighborhood: z
    .string()
    .trim()
    .max(80, "O bairro deve ter no máximo 80 caracteres.")
    .nullable()
    .optional(),
  city: z
    .string()
    .trim()
    .min(2, "Informe a cidade da arena.")
    .max(80),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "Selecione uma UF brasileira válida." }
    ),
  zipCode: z
    .string()
    .trim()
    .max(12, "CEP inválido.")
    .nullable()
    .optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  coverImageUrl: z
    .string()
    .trim()
    .url("URL da foto de capa inválida.")
    .nullable()
    .optional(),
  galleryUrls: z
    .array(z.string().trim().url("URL de imagem da galeria inválida."))
    .max(8, "Limite máximo de 8 fotos na galeria.")
    .default([]),
  amenities: venueAmenitiesSchema.nullable().optional(),
  operatingHours: z.record(z.string(), z.string()).nullable().optional(),
  hourlyRateCents: z
    .number()
    .int()
    .min(0, "O valor por hora não pode ser negativo.")
    .max(1000000)
    .nullable()
    .optional(),
  phone: z
    .string()
    .trim()
    .max(25, "Telefone muito longo.")
    .nullable()
    .optional(),
  whatsapp: z
    .string()
    .trim()
    .max(25, "WhatsApp muito longo.")
    .nullable()
    .optional(),
  sports: z
    .array(venueSportEntrySchema)
    .min(1, "Cadastre pelo menos uma modalidade atendida pela arena.")
    .max(15),
  publishAnnouncementPost: z.boolean().default(true),
});

export const updateVenueSchema = z.object({
  venueId: z.string().trim().min(1, "ID da arena obrigatório."),
  name: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  address: z.string().trim().min(5).max(200).optional(),
  neighborhood: z.string().trim().max(80).nullable().optional(),
  city: z.string().trim().min(2).max(80).optional(),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "UF inválida." }
    )
    .optional(),
  zipCode: z.string().trim().max(12).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  coverImageUrl: z.string().trim().url().nullable().optional(),
  galleryUrls: z.array(z.string().trim().url()).max(8).optional(),
  amenities: venueAmenitiesSchema.nullable().optional(),
  operatingHours: z.record(z.string(), z.string()).nullable().optional(),
  hourlyRateCents: z.number().int().min(0).max(1000000).nullable().optional(),
  phone: z.string().trim().max(25).nullable().optional(),
  whatsapp: z.string().trim().max(25).nullable().optional(),
  sports: z.array(venueSportEntrySchema).min(1).max(15).optional(),
});

export const searchVenuesSchema = z.object({
  city: z.string().trim().max(80).optional(),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val) =>
        val === "" ||
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "UF inválida." }
    )
    .optional(),
  q: z.string().trim().max(120).optional(),
  sportId: z.string().trim().optional(),
  onlyVerified: z.boolean().default(false),
  limit: z.number().int().min(1).max(50).default(24),
});

export const createFeedPostSchema = z.object({
  type: z.enum(USER_FEED_POST_TYPES).default("GENERAL"),
  title: z
    .string()
    .trim()
    .min(4, "O título da publicação deve ter pelo menos 4 caracteres.")
    .max(140, "O título deve ter no máximo 140 caracteres."),
  content: z
    .string()
    .trim()
    .min(5, "Escreva uma mensagem com pelo menos 5 caracteres.")
    .max(1500, "O texto excede o limite de 1500 caracteres."),
  imageUrl: z
    .string()
    .trim()
    .url("URL de imagem inválida.")
    .nullable()
    .optional(),
  city: z.string().trim().min(2).max(80).optional(),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "UF inválida." }
    )
    .optional(),
  sportId: z.string().trim().min(1).nullable().optional(),
  venueId: z.string().trim().min(1).nullable().optional(),
});

export const listFeedPostsSchema = z.object({
  city: z.string().trim().min(2, "Informe a cidade para carregar o feed."),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        BRAZILIAN_STATES.includes(val as (typeof BRAZILIAN_STATES)[number]),
      { message: "UF inválida." }
    ),
  sportId: z.string().trim().optional(),
  type: z.enum(ALL_FEED_POST_TYPES).optional(),
  cursor: z.string().trim().optional(),
  limit: z.number().int().min(1).max(40).default(20),
});

export const toggleFeedLikeSchema = z.object({
  postId: z.string().trim().min(1, "ID da publicação obrigatório."),
});

export const createFeedCommentSchema = z.object({
  postId: z.string().trim().min(1, "ID da publicação obrigatório."),
  content: z
    .string()
    .trim()
    .min(1, "O comentário não pode estar vazio.")
    .max(500, "O comentário deve ter no máximo 500 caracteres."),
});

export const deleteFeedCommentSchema = z.object({
  commentId: z.string().trim().min(1, "ID do comentário obrigatório."),
});

export const deleteFeedPostSchema = z.object({
  postId: z.string().trim().min(1, "ID da publicação obrigatório."),
});

export const createBoostCampaignSchema = z
  .object({
    targetType: z.enum(BOOST_TARGET_TYPES),
    championshipId: z.string().trim().min(1).nullable().optional(),
    venueId: z.string().trim().min(1).nullable().optional(),
    durationDays: z
      .number()
      .int()
      .min(1, "A duração mínima do destaque é de 1 dia.")
      .max(30, "A duração máxima por campanha é de 30 dias."),
    paymentMethod: z.enum(["PIX", "CREDIT_CARD"]).default("PIX"),
  })
  .superRefine((data, ctx) => {
    if (data.targetType === "CHAMPIONSHIP" && !data.championshipId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["championshipId"],
        message: "Selecione o campeonato que deseja impulsionar.",
      });
    }

    if (data.targetType === "VENUE" && !data.venueId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["venueId"],
        message: "Selecione a arena/quadra que deseja impulsionar.",
      });
    }
  });

export type VenueSportEntryInput = z.infer<typeof venueSportEntrySchema>;
export type CreateVenueInput = z.infer<typeof createVenueSchema>;
export type UpdateVenueInput = z.infer<typeof updateVenueSchema>;
export type SearchVenuesInput = z.infer<typeof searchVenuesSchema>;
export type CreateFeedPostInput = z.infer<typeof createFeedPostSchema>;
export type ListFeedPostsInput = z.infer<typeof listFeedPostsSchema>;
export type ToggleFeedLikeInput = z.infer<typeof toggleFeedLikeSchema>;
export type CreateFeedCommentInput = z.infer<typeof createFeedCommentSchema>;
export type DeleteFeedCommentInput = z.infer<typeof deleteFeedCommentSchema>;
export type DeleteFeedPostInput = z.infer<typeof deleteFeedPostSchema>;
export type CreateBoostCampaignInput = z.infer<
  typeof createBoostCampaignSchema
>;