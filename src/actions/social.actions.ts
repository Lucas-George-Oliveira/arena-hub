"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { FriendshipStatus } from "@/generated/prisma/client";
import { AuthError, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import {
  canUserSendMessageTo,
  ensureUserFriendInviteToken,
  getConversationThread,
  getInviteSenderByToken,
  markConversationAsRead,
  searchUsersDirectory,
  type ConversationPreview,
  type DirectMessageItem,
  type DirectoryUserItem,
  listUserConversations,
} from "@/services/social.service";
import {
  conversationPeerSchema,
  friendInviteTokenSchema,
  removeFriendSchema,
  respondFriendRequestSchema,
  searchUsersSchema,
  sendDirectMessageSchema,
  sendFriendRequestSchema,
  type ConversationPeerInput,
  type FriendInviteTokenInput,
  type RemoveFriendInput,
  type RespondFriendRequestInput,
  type SearchUsersInput,
  type SendDirectMessageInput,
  type SendFriendRequestInput,
} from "@/validations/social.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const path = issue.path.join(".") || "form";
      if (!fieldErrors[path]) fieldErrors[path] = [];
      fieldErrors[path].push(issue.message);
    }
    return {
      success: false,
      error: error.issues[0]?.message ?? "Dados inválidos.",
      fieldErrors,
    };
  }

  if (error instanceof AuthError) {
    return { success: false, error: error.message };
  }

  if (error instanceof Error) {
    return { success: false, error: error.message };
  }

  return { success: false, error: "Erro inesperado ao processar operação." };
}

export async function searchUsersAction(
  input: SearchUsersInput
): Promise<ActionResult<DirectoryUserItem[]>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const parsed = searchUsersSchema.parse(input);
    const results = await searchUsersDirectory(user.id, parsed);
    return { success: true, data: results };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function sendFriendRequestAction(
  input: SendFriendRequestInput
): Promise<ActionResult<{ friendshipId: string; status: FriendshipStatus }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const { targetUserId } = sendFriendRequestSchema.parse(input);

    if (user.id === targetUserId) {
      return {
        success: false,
        error: "Você não pode adicionar a si mesmo como amigo.",
      };
    }

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, isBanned: true },
    });

    if (!target || target.isBanned) {
      return { success: false, error: "Usuário não encontrado." };
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: user.id, addresseeId: targetUserId },
          { requesterId: targetUserId, addresseeId: user.id },
        ],
      },
    });

    if (existing) {
      if (existing.status === FriendshipStatus.ACCEPTED) {
        return { success: false, error: "Vocês já são amigos!" };
      }

      if (existing.status === FriendshipStatus.PENDING) {
        if (existing.requesterId === user.id) {
          return {
            success: false,
            error: "Já existe uma solicitação pendente para este usuário.",
          };
        }

        // Se o outro usuário já havia enviado pedido, aceita automaticamente
        const accepted = await prisma.friendship.update({
          where: { id: existing.id },
          data: { status: FriendshipStatus.ACCEPTED },
          select: { id: true, status: true },
        });
        revalidatePath("/users");
        revalidatePath("/friends");
        revalidatePath(`/profile/${targetUserId}`);
        return {
          success: true,
          data: { friendshipId: accepted.id, status: accepted.status },
        };
      }

      // Se estava DECLINED, reenvia assumindo o usuário atual como requester
      const reopened = await prisma.friendship.update({
        where: { id: existing.id },
        data: {
          requesterId: user.id,
          addresseeId: targetUserId,
          status: FriendshipStatus.PENDING,
        },
        select: { id: true, status: true },
      });
      revalidatePath("/users");
      revalidatePath("/friends");
      revalidatePath(`/profile/${targetUserId}`);
      return {
        success: true,
        data: { friendshipId: reopened.id, status: reopened.status },
      };
    }

    const created = await prisma.friendship.create({
      data: {
        requesterId: user.id,
        addresseeId: targetUserId,
        status: FriendshipStatus.PENDING,
      },
      select: { id: true, status: true },
    });

    revalidatePath("/users");
    revalidatePath("/friends");
    revalidatePath(`/profile/${targetUserId}`);

    return {
      success: true,
      data: { friendshipId: created.id, status: created.status },
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function respondFriendRequestAction(
  input: RespondFriendRequestInput
): Promise<ActionResult<{ friendshipId: string; status: FriendshipStatus }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const { friendshipId, decision } = respondFriendRequestSchema.parse(input);

    const record = await prisma.friendship.findUnique({
      where: { id: friendshipId },
    });

    if (!record) {
      return { success: false, error: "Solicitação não encontrada." };
    }

    if (record.addresseeId !== user.id) {
      return {
        success: false,
        error: "Apenas o destinatário pode responder a esta solicitação.",
      };
    }

    if (record.status !== FriendshipStatus.PENDING) {
      return {
        success: false,
        error: "Esta solicitação já foi processada.",
      };
    }

    const nextStatus =
      decision === "ACCEPT"
        ? FriendshipStatus.ACCEPTED
        : FriendshipStatus.DECLINED;

    const updated = await prisma.friendship.update({
      where: { id: friendshipId },
      data: { status: nextStatus },
      select: { id: true, status: true },
    });

    revalidatePath("/friends");
    revalidatePath("/users");
    revalidatePath(`/profile/${record.requesterId}`);

    return {
      success: true,
      data: { friendshipId: updated.id, status: updated.status },
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function removeFriendAction(
  input: RemoveFriendInput
): Promise<ActionResult<{ removed: boolean }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const { targetUserId } = removeFriendSchema.parse(input);

    await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: user.id, addresseeId: targetUserId },
          { requesterId: targetUserId, addresseeId: user.id },
        ],
      },
    });

    revalidatePath("/friends");
    revalidatePath("/users");
    revalidatePath(`/profile/${targetUserId}`);

    return { success: true, data: { removed: true } };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function sendDirectMessageAction(
  input: SendDirectMessageInput
): Promise<ActionResult<DirectMessageItem>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const { receiverId, content } = sendDirectMessageSchema.parse(input);

    const permission = await canUserSendMessageTo(user.id, receiverId);
    if (!permission.allowed) {
      return {
        success: false,
        error: permission.reason ?? "Envio de mensagem não permitido.",
      };
    }

    const message = await prisma.directMessage.create({
      data: {
        senderId: user.id,
        receiverId,
        content,
      },
      select: {
        id: true,
        senderId: true,
        receiverId: true,
        content: true,
        readAt: true,
        createdAt: true,
      },
    });

    revalidatePath("/messages");
    revalidatePath("/", "layout");

    return {
      success: true,
      data: {
        id: message.id,
        senderId: message.senderId,
        receiverId: message.receiverId,
        content: message.content,
        readAt: null,
        createdAt: message.createdAt.toISOString(),
      },
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function getConversationMessagesAction(
  input: ConversationPeerInput
): Promise<
  ActionResult<{
    otherUser: {
      id: string;
      fullName: string;
      username: string;
      avatarUrl: string | null;
      city: string;
      state: string;
    } | null;
    canMessage: { allowed: boolean; reason?: string };
    messages: DirectMessageItem[];
    conversations: ConversationPreview[];
  }>
> {
  try {
    const user = await requireUser({ mode: "throw" });
    const { otherUserId } = conversationPeerSchema.parse(input);

    const [thread, conversations] = await Promise.all([
      getConversationThread(user.id, otherUserId),
      listUserConversations(user.id),
    ]);

    return {
      success: true,
      data: {
        ...thread,
        conversations,
      },
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function markConversationAsReadAction(
  input: ConversationPeerInput
): Promise<ActionResult<{ updatedCount: number; unreadTotal: number }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const { otherUserId } = conversationPeerSchema.parse(input);
    const result = await markConversationAsRead(user.id, otherUserId);

    revalidatePath("/messages");
    revalidatePath("/", "layout");

    return { success: true, data: result };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function getOrCreateFriendInviteLinkAction(): Promise<
  ActionResult<{ token: string }>
> {
  try {
    const user = await requireUser({ mode: "throw" });
    const token = await ensureUserFriendInviteToken(user.id);
    return { success: true, data: { token } };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function acceptFriendInviteByTokenAction(
  input: FriendInviteTokenInput
): Promise<
  ActionResult<{
    friendshipId: string;
    inviterId: string;
    inviterName: string;
    alreadyFriends: boolean;
  }>
> {
  try {
    const user = await requireUser({ mode: "throw" });
    const { token } = friendInviteTokenSchema.parse(input);

    const inviter = await getInviteSenderByToken(token);
    if (!inviter) {
      return {
        success: false,
        error: "Este link de convite de amizade é inválido ou expirou.",
      };
    }

    if (inviter.id === user.id) {
      return {
        success: false,
        error: "Você não pode aceitar seu próprio link de convite.",
      };
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: user.id, addresseeId: inviter.id },
          { requesterId: inviter.id, addresseeId: user.id },
        ],
      },
      select: { id: true, status: true },
    });

    let friendshipId: string;
    let alreadyFriends = false;

    if (existing) {
      if (existing.status === FriendshipStatus.ACCEPTED) {
        friendshipId = existing.id;
        alreadyFriends = true;
      } else {
        const updated = await prisma.friendship.update({
          where: { id: existing.id },
          data: { status: FriendshipStatus.ACCEPTED },
          select: { id: true },
        });
        friendshipId = updated.id;
      }
    } else {
      const created = await prisma.friendship.create({
        data: {
          requesterId: inviter.id,
          addresseeId: user.id,
          status: FriendshipStatus.ACCEPTED,
        },
        select: { id: true },
      });
      friendshipId = created.id;
    }

    revalidatePath("/friends");
    revalidatePath("/users");
    revalidatePath("/messages");
    revalidatePath(`/profile/${inviter.id}`);
    revalidatePath(`/profile/${user.id}`);

    return {
      success: true,
      data: {
        friendshipId,
        inviterId: inviter.id,
        inviterName: inviter.fullName,
        alreadyFriends,
      },
    };
  } catch (error) {
    return handleActionError(error);
  }
}
