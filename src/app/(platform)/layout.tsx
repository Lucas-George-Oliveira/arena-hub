import { PlatformShell } from "@/components/shared/platform-shell";
import { requireUser } from "@/lib/auth/rbac";
import {
  getPendingFriendRequestsCount,
  getUnreadMessagesCount,
} from "@/services/social.service";

export const dynamic = "force-dynamic";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser({ mode: "redirect" });
  const [unreadMessagesCount, pendingRequestsCount] = await Promise.all([
    getUnreadMessagesCount(user.id),
    getPendingFriendRequestsCount(user.id),
  ]);

  return (
    <PlatformShell
      unreadMessagesCount={unreadMessagesCount}
      pendingRequestsCount={pendingRequestsCount}
      user={{
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        avatarUrl: user.avatarUrl,
        city: user.city,
        state: user.state,
        role: user.role,
        roles: user.roles,
      }}
    >
      {children}
    </PlatformShell>
  );
}