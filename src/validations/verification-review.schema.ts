import { z } from "zod";
import {
  ReviewTargetType,
  SupportTicketStatus,
  VerificationType,
} from "@/generated/prisma/client";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export function stripDocumentDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function isRepeatedDigits(digits: string): boolean {
  return /^(\d)\1+$/.test(digits);
}

export function isValidCpf(raw: string): boolean {
  const digits = stripDocumentDigits(raw);
  if (digits.length !== 11 || isRepeatedDigits(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(digits[10]);
}

export function isValidCnpj(raw: string): boolean {
  const digits = stripDocumentDigits(raw);
  if (digits.length !== 14 || isRepeatedDigits(digits)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * weights1[i];
  }
  let remainder = sum % 11;
  const digit1 = remainder < 2 ? 0 : 11 - remainder;
  if (digit1 !== Number(digits[12])) return false;

  sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += Number(digits[i]) * weights2[i];
  }
  remainder = sum % 11;
  const digit2 = remainder < 2 ? 0 : 11 - remainder;
  return digit2 === Number(digits[13]);
}

export function isValidCpfOrCnpj(raw: string): boolean {
  const digits = stripDocumentDigits(raw);
  if (digits.length === 11) return isValidCpf(digits);
  if (digits.length === 14) return isValidCnpj(digits);
  return false;
}

export const submitVerificationRequestSchema = z.object({
  type: z.nativeEnum(VerificationType),
  legalName: z
    .string()
    .trim()
    .min(3, "Informe o nome completo ou razão social (mín. 3 caracteres).")
    .max(120, "Nome/Razão social muito longo."),
  documentNumber: z
    .string()
    .trim()
    .refine(isValidCpfOrCnpj, "Informe um CPF ou CNPJ válido."),
  phone: z
    .string()
    .trim()
    .refine(
      (val) => stripDocumentDigits(val).length >= 10,
      "Informe um telefone/WhatsApp válido com DDD."
    ),
  city: z.string().trim().min(2, "Selecione o município."),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (val): val is (typeof BRAZILIAN_STATES)[number] =>
        (BRAZILIAN_STATES as readonly string[]).includes(val),
      "Selecione uma UF válida."
    ),
  address: z.string().trim().max(200).optional().nullable(),
  documentProofUrl: z
    .string()
    .trim()
    .min(3, "Envie o comprovante ou documento de identificação."),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type SubmitVerificationRequestInput = z.infer<
  typeof submitVerificationRequestSchema
>;

export const submitEntityReviewSchema = z.object({
  targetType: z.nativeEnum(ReviewTargetType),
  targetUserId: z.string().uuid().optional().nullable(),
  targetVenueId: z.string().trim().optional().nullable(),
  championshipId: z.string().trim().optional().nullable(),
  rating: z
    .number()
    .int()
    .min(1, "A nota mínima é 1 estrela.")
    .max(5, "A nota máxima é 5 estrelas."),
  comment: z.string().trim().max(1000).optional().nullable(),
});

export type SubmitEntityReviewInput = z.infer<typeof submitEntityReviewSchema>;

export const resolveVerificationRequestSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
  rejectionReason: z.string().trim().max(500).optional().nullable(),
});

export type ResolveVerificationRequestInput = z.infer<
  typeof resolveVerificationRequestSchema
>;

export const moderateSupportTicketSchema = z.object({
  ticketId: z.string().min(1),
  status: z.nativeEnum(SupportTicketStatus),
  adminResponse: z
    .string()
    .trim()
    .min(5, "Escreva uma resposta para o usuário (mínimo 5 caracteres).")
    .max(3000),
});

export type ModerateSupportTicketInput = z.infer<
  typeof moderateSupportTicketSchema
>;
