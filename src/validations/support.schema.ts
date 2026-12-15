import { z } from "zod";
import { SupportCategory } from "@/generated/prisma/client";

export const createSupportTicketSchema = z.object({
  category: z.nativeEnum(SupportCategory),
  subject: z
    .string()
    .trim()
    .min(5, "O assunto deve ter pelo menos 5 caracteres.")
    .max(120, "O assunto deve ter no máximo 120 caracteres."),
  description: z
    .string()
    .trim()
    .min(15, "Descreva a situação com pelo menos 15 caracteres.")
    .max(3000, "Descrição muito longa (máximo de 3000 caracteres)."),
  championshipId: z.string().trim().optional().nullable(),
  transactionId: z.string().trim().optional().nullable(),
});

export type CreateSupportTicketInput = z.infer<
  typeof createSupportTicketSchema
>;
