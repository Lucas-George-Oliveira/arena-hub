import { randomBytes } from "crypto";
import {
  FriendshipStatus,
  MessagePermission,
  ProfileVisibility,
  UserRole,
} from "@/generated/prisma/client";
import { resolveOfficialCityName } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import type { SearchUsersInput } from "@/validations/social.schema";

export type RelationshipState =
  | "SELF"
  | "NONE"
  | "FRIENDS"
  | "PENDING_SENT"
  | "PENDING_RECEIVED";

export interface DirectoryUserItem {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  bio: string | null;
  city: string;
  state: string;
  role: UserRole;
  roles: UserRole[];
  isVerifiedOrganizer: boolean;
  organizerRatingAvg: number;
  organizerRatingCount: number;
  allowMessagesFrom: MessagePermission;
  relationship: RelationshipState;
  friendshipId: string | null;
  sports: Array<{
    sportId: string;
    sportName: string;
    position: string | null;
    ratingPoints: number;
  }>;
}

export async function getRelationshipBetweenUsers(
  viewerId: string,
  targetUserId: string
): Promise<{ relationship: RelationshipState; friendshipId: string | null }> {
  if (viewerId === targetUserId) {
    return { relationship: "SELF", friendshipId: null };
  }

  const record = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: viewerId, addresseeId: targetUserId },
        { requesterId: targetUserId, addresseeId: viewerId },
      ],
      status: { not: FriendshipStatus.DECLINED },
    },
    select: {
      id: true,
      requesterId: true,
      status: true,
    },
  });

  if (!record) {
    return { relationship: "NONE", friendshipId: null };
  }

  if (record.status === FriendshipStatus.ACCEPTED) {
    return { relationship: "FRIENDS", friendshipId: record.id };
  }

  return {
    relationship:
      record.requesterId === viewerId ? "PENDING_SENT" : "PENDING_RECEIVED",
    friendshipId: record.id,
  };
}

export async function areUsersFriends(
  userAId: string,
  userBId: string
): Promise<boolean> {
  if (userAId === userBId) return true;
  const count = await prisma.friendship.count({
    where: {
      status: FriendshipStatus.ACCEPTED,
      OR: [
        { requesterId: userAId, addresseeId: userBId },
        { requesterId: userBId, addresseeId: userAId },
      ],
    },
  });
  return count > 0;
}

export async function canUserSendMessageTo(
  senderId: string,
  receiverId: string
): Promise<{ allowed: boolean; reason?: string }> {
  if (senderId === receiverId) {
    return {
      allowed: false,
      reason: "Você não pode enviar mensagens diretas para si mesmo.",
    };
  }

  const receiver = await prisma.user.findUnique({
    where: { id: receiverId },
    select: {
      id: true,
      isBanned: true,
      allowMessagesFrom: true,
    },
  });

  if (!receiver || receiver.isBanned) {
    return {
      allowed: false,
      reason: "Destinatário indisponível.",
    };
  }

  if (receiver.allowMessagesFrom === MessagePermission.FRIENDS_ONLY) {
    const friends = await areUsersFriends(senderId, receiverId);
    if (!friends) {
      return {
        allowed: false,
        reason: "Este usuário só recebe mensagens de amigos aceitos.",
      };
    }
  }

  return { allowed: true };
}

export async function searchUsersDirectory(
  viewerId: string,
  filters: SearchUsersInput
): Promise<DirectoryUserItem[]> {
  const normalizedState = filters.state?.trim()
    ? filters.state.trim().toUpperCase()
    : undefined;
  const resolvedGeo =
    filters.city?.trim() && normalizedState
      ? await resolveOfficialCityName(filters.city, normalizedState)
      : null;
  const normalizedCity = resolvedGeo
    ? resolvedGeo.city
    : filters.city?.trim() || undefined;

  const query = filters.query?.trim();

  const users = await prisma.user.findMany({
    where: {
      id: { not: viewerId },
      isBanned: false,
      OR: [
        { profileVisibility: ProfileVisibility.PUBLIC },
        {
          sentFriendRequests: {
            some: {
              addresseeId: viewerId,
              status: FriendshipStatus.ACCEPTED,
            },
          },
        },
        {
          receivedFriendRequests: {
            some: {
              requesterId: viewerId,
              status: FriendshipStatus.ACCEPTED,
            },
          },
        },
      ],
      ...(normalizedState ? { state: normalizedState } : {}),
      ...(normalizedCity
        ? { city: { contains: normalizedCity, mode: "insensitive" } }
        : {}),
      ...(filters.role ? { roles: { has: filters.role as UserRole } } : {}),
      ...(filters.sportId
        ? {
            sportProfiles: {
              some: { sportId: filters.sportId },
            },
          }
        : {}),
      ...(query
        ? {
            AND: [
              {
                OR: [
                  { fullName: { contains: query, mode: "insensitive" } },
                  { username: { contains: query, mode: "insensitive" } },
                  { bio: { contains: query, mode: "insensitive" } },
                ],
              },
            ],
          }
        : {}),
    },
    orderBy: [
      { isVerifiedOrganizer: "desc" },
      { fullName: "asc" },
    ],
    take: 48,
    select: {
      id: true,
      fullName: true,
      username: true,
      avatarUrl: true,
      bio: true,
      city: true,
      state: true,
      role: true,
      roles: true,
      isVerifiedOrganizer: true,
      organizerRatingAvg: true,
      organizerRatingCount: true,
      allowMessagesFrom: true,
      sportProfiles: {
        take: 4,
        orderBy: { ratingPoints: "desc" },
        select: {
          sportId: true,
          position: true,
          ratingPoints: true,
          sport: { select: { name: true } },
        },
      },
    },
  });

  if (users.length === 0) return [];

  const targetIds = users.map((u) => u.id);
  const friendships = await prisma.friendship.findMany({
    where: {
      status: { not: FriendshipStatus.DECLINED },
      OR: [
        { requesterId: viewerId, addresseeId: { in: targetIds } },
        { requesterId: { in: targetIds }, addresseeId: viewerId },
      ],
    },
    select: {
      id: true,
      requesterId: true,
      addresseeId: true,
      status: true,
    },
  });

  const relationMap = new Map<
    string,
    { relationship: RelationshipState; friendshipId: string }
  >();

  for (const f of friendships) {
    const otherId = f.requesterId === viewerId ? f.addresseeId : f.requesterId;
    if (f.status === FriendshipStatus.ACCEPTED) {
      relationMap.set(otherId, { relationship: "FRIENDS", friendshipId: f.id });
    } else {
      relationMap.set(otherId, {
        relationship:
          f.requesterId === viewerId ? "PENDING_SENT" : "PENDING_RECEIVED",
        friendshipId: f.id,
      });
    }
  }

  return users.map((u) => {
    const rel = relationMap.get(u.id);
    return {
      id: u.id,
      fullName: u.fullName,
      username: u.username,
      avatarUrl: u.avatarUrl,
      bio: u.bio,
      city: u.city,
      state: u.state,
      role: u.role,
      roles: u.roles,
      isVerifiedOrganizer: u.isVerifiedOrganizer,
      organizerRatingAvg: u.organizerRatingAvg,
      organizerRatingCount: u.organizerRatingCount,
      allowMessagesFrom: u.allowMessagesFrom,
      relationship: rel?.relationship ?? "NONE",
      friendshipId: rel?.friendshipId ?? null,
      sports: u.sportProfiles.map((sp) => ({
        sportId: sp.sportId,
        sportName: sp.sport.name,
        position: sp.position,
        ratingPoints: sp.ratingPoints,
      })),
    };
  });
}

export interface FriendUserSummary {
  friendshipId: string;
  userId: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  city: string;
  state: string;
  role: UserRole;
  createdAt: string;
}

export async function getFriendsOverview(userId: string) {
  const rows = await prisma.friendship.findMany({
    where: {
      status: { not: FriendshipStatus.DECLINED },
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      requesterId: true,
      addresseeId: true,
      status: true,
      createdAt: true,
      requester: {
        select: {
          id: true,
          fullName: true,
          username: true,
          avatarUrl: true,
          city: true,
          state: true,
          role: true,
        },
      },
      addressee: {
        select: {
          id: true,
          fullName: true,
          username: true,
          avatarUrl: true,
          city: true,
          state: true,
          role: true,
        },
      },
    },
  });

  const friends: FriendUserSummary[] = [];
  const incomingRequests: FriendUserSummary[] = [];
  const outgoingRequests: FriendUserSummary[] = [];

  for (const row of rows) {
    const isRequester = row.requesterId === userId;
    const other = isRequester ? row.addressee : row.requester;
    const summary: FriendUserSummary = {
      friendshipId: row.id,
      userId: other.id,
      fullName: other.fullName,
      username: other.username,
      avatarUrl: other.avatarUrl,
      city: other.city,
      state: other.state,
      role: other.role,
      createdAt: row.createdAt.toISOString(),
    };

    if (row.status === FriendshipStatus.ACCEPTED) {
      friends.push(summary);
    } else if (row.status === FriendshipStatus.PENDING) {
      if (isRequester) {
        outgoingRequests.push(summary);
      } else {
        incomingRequests.push(summary);
      }
    }
  }

  return { friends, incomingRequests, outgoingRequests };
}

export interface ConversationPreview {
  otherUserId: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  city: string;
  state: string;
  lastMessage: string;
  lastMessageAt: string;
  lastSenderIsMe: boolean;
  unreadCount: number;
}

export async function listUserConversations(
  userId: string
): Promise<ConversationPreview[]> {
  const recentMessages = await prisma.directMessage.findMany({
    where: {
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
    orderBy: { createdAt: "desc" },
    take: 400,
    select: {
      id: true,
      senderId: true,
      receiverId: true,
      content: true,
      readAt: true,
      createdAt: true,
      sender: {
        select: {
          id: true,
          fullName: true,
          username: true,
          avatarUrl: true,
          city: true,
          state: true,
        },
      },
      receiver: {
        select: {
          id: true,
          fullName: true,
          username: true,
          avatarUrl: true,
          city: true,
          state: true,
        },
      },
    },
  });

  const grouped = new Map<string, ConversationPreview>();

  for (const msg of recentMessages) {
    const isMeSender = msg.senderId === userId;
    const other = isMeSender ? msg.receiver : msg.sender;

    const existing = grouped.get(other.id);
    if (!existing) {
      grouped.set(other.id, {
        otherUserId: other.id,
        fullName: other.fullName,
        username: other.username,
        avatarUrl: other.avatarUrl,
        city: other.city,
        state: other.state,
        lastMessage: msg.content,
        lastMessageAt: msg.createdAt.toISOString(),
        lastSenderIsMe: isMeSender,
        unreadCount: !isMeSender && msg.readAt === null ? 1 : 0,
      });
    } else if (!isMeSender && msg.readAt === null) {
      existing.unreadCount += 1;
    }
  }

  return Array.from(grouped.values());
}

export interface DirectMessageItem {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  readAt: string | null;
  createdAt: string;
}

export async function getConversationThread(
  userId: string,
  otherUserId: string
): Promise<{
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
}> {
  const otherUser = await prisma.user.findUnique({
    where: { id: otherUserId },
    select: {
      id: true,
      fullName: true,
      username: true,
      avatarUrl: true,
      city: true,
      state: true,
      isBanned: true,
    },
  });

  if (!otherUser || otherUser.isBanned) {
    return {
      otherUser: null,
      canMessage: { allowed: false, reason: "Usuário não encontrado." },
      messages: [],
    };
  }

  await prisma.directMessage.updateMany({
    where: {
      senderId: otherUserId,
      receiverId: userId,
      readAt: null,
    },
    data: { readAt: new Date() },
  });

  const [canMessage, rawMessages] = await Promise.all([
    canUserSendMessageTo(userId, otherUserId),
    prisma.directMessage.findMany({
      where: {
        OR: [
          { senderId: userId, receiverId: otherUserId },
          { senderId: otherUserId, receiverId: userId },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        senderId: true,
        receiverId: true,
        content: true,
        readAt: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    otherUser: {
      id: otherUser.id,
      fullName: otherUser.fullName,
      username: otherUser.username,
      avatarUrl: otherUser.avatarUrl,
      city: otherUser.city,
      state: otherUser.state,
    },
    canMessage,
    messages: rawMessages.reverse().map((m) => ({
      id: m.id,
      senderId: m.senderId,
      receiverId: m.receiverId,
      content: m.content,
      readAt: m.readAt ? m.readAt.toISOString() : null,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function getUnreadMessagesCount(userId: string): Promise<number> {
  return prisma.directMessage.count({
    where: {
      receiverId: userId,
      readAt: null,
    },
  });
}

export async function getPendingFriendRequestsCount(
  userId: string
): Promise<number> {
  return prisma.friendship.count({
    where: {
      addresseeId: userId,
      status: FriendshipStatus.PENDING,
    },
  });
}

export async function markConversationAsRead(
  userId: string,
  otherUserId: string
): Promise<{ updatedCount: number; unreadTotal: number }> {
  const updated = await prisma.directMessage.updateMany({
    where: {
      senderId: otherUserId,
      receiverId: userId,
      readAt: null,
    },
    data: { readAt: new Date() },
  });

  const unreadTotal = await getUnreadMessagesCount(userId);
  return { updatedCount: updated.count, unreadTotal };
}

export async function ensureUserFriendInviteToken(
  userId: string
): Promise<string> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { friendInviteToken: true },
  });

  if (existing?.friendInviteToken) {
    return existing.friendInviteToken;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = randomBytes(12).toString("base64url");
    const collision = await prisma.user.findFirst({
      where: { friendInviteToken: candidate },
      select: { id: true },
    });
    if (!collision) {
      await prisma.user.update({
        where: { id: userId },
        data: { friendInviteToken: candidate },
      });
      return candidate;
    }
  }

  const fallback = `${userId.replace(/-/g, "").slice(0, 12)}${randomBytes(4).toString("hex")}`;
  await prisma.user.update({
    where: { id: userId },
    data: { friendInviteToken: fallback },
  });
  return fallback;
}

export async function getInviteSenderByToken(token: string) {
  if (!token || !token.trim()) return null;
  return prisma.user.findFirst({
    where: {
      friendInviteToken: token.trim(),
      isBanned: false,
    },
    select: {
      id: true,
      fullName: true,
      username: true,
      avatarUrl: true,
      bio: true,
      city: true,
      state: true,
      role: true,
    },
  });
}
