import { z } from "zod";
import { UserRole } from "@/generated/prisma/enums";

export const searchUsersSchema = z.object({
  query: z.string().trim().max(80).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(2).optional(),
  sportId: z.string().trim().max(64).optional(),
  role: z.nativeEnum(UserRole).or(z.literal("")).optional(),
});

export type SearchUsersInput = z.infer<typeof searchUsersSchema>;

export const sendFriendRequestSchema = z.object({
  targetUserId: z.string().uuid("Usuário inválido."),
});

export type SendFriendRequestInput = z.infer<typeof sendFriendRequestSchema>;

export const respondFriendRequestSchema = z.object({
  friendshipId: z.string().min(1, "Solicitação inválida."),
  decision: z.enum(["ACCEPT", "DECLINE"]),
});

export type RespondFriendRequestInput = z.infer<
  typeof respondFriendRequestSchema
>;

export const removeFriendSchema = z.object({
  targetUserId: z.string().uuid("Usuário inválido."),
});

export type RemoveFriendInput = z.infer<typeof removeFriendSchema>;

export const sendDirectMessageSchema = z.object({
  receiverId: z.string().uuid("Destinatário inválido."),
  content: z
    .string()
    .trim()
    .min(1, "Digite uma mensagem antes de enviar.")
    .max(2000, "Mensagem muito longa (máximo de 2000 caracteres)."),
});

export type SendDirectMessageInput = z.infer<typeof sendDirectMessageSchema>;

export const conversationPeerSchema = z.object({
  otherUserId: z.string().uuid("Usuário inválido."),
});

export const friendInviteTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(8, "Link de convite inválido.")
    .max(64, "Link de convite inválido."),
});

export type ConversationPeerInput = z.infer<typeof conversationPeerSchema>;
export type FriendInviteTokenInput = z.infer<typeof friendInviteTokenSchema>;
