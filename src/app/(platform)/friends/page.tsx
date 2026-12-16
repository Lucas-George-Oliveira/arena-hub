import { FriendsClient } from "@/components/shared/friends-client";
import { requireUser } from "@/lib/auth/rbac";
import {
  ensureUserFriendInviteToken,
  getFriendsOverview,
  getUnreadMessagesCount,
} from "@/services/social.service";

export const dynamic = "force-dynamic";

interface FriendsPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function FriendsPage({ searchParams }: FriendsPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const { tab } = await searchParams;

  const [overview, unreadMessagesCount, inviteToken] = await Promise.all([
    getFriendsOverview(user.id),
    getUnreadMessagesCount(user.id),
    ensureUserFriendInviteToken(user.id),
  ]);

  const initialTab =
    tab === "requests"
      ? "incoming"
      : tab === "outgoing"
        ? "outgoing"
        : "friends";

  return (
    <FriendsClient
      friends={overview.friends}
      incomingRequests={overview.incomingRequests}
      outgoingRequests={overview.outgoingRequests}
      initialTab={initialTab}
      unreadMessagesCount={unreadMessagesCount}
      inviteToken={inviteToken}
    />
  );
}
