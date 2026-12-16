import { UsersDirectoryClient } from "@/components/shared/users-directory-client";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import {
  ensureUserFriendInviteToken,
  getPendingFriendRequestsCount,
  getUnreadMessagesCount,
  searchUsersDirectory,
} from "@/services/social.service";

export const dynamic = "force-dynamic";

export default async function UsersDirectoryPage() {
  const user = await requireUser({ mode: "redirect" });

  const [
    initialUsers,
    sports,
    unreadMessagesCount,
    pendingRequestsCount,
    inviteToken,
  ] = await Promise.all([
    searchUsersDirectory(user.id, { state: user.state }),
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    getUnreadMessagesCount(user.id),
    getPendingFriendRequestsCount(user.id),
    ensureUserFriendInviteToken(user.id),
  ]);

  return (
    <UsersDirectoryClient
      initialUsers={initialUsers}
      sports={sports}
      defaultState={user.state}
      unreadMessagesCount={unreadMessagesCount}
      pendingRequestsCount={pendingRequestsCount}
      inviteToken={inviteToken}
    />
  );
}
