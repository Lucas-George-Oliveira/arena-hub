import { DirectMessagesClient } from "@/components/shared/direct-messages-client";
import { requireUser } from "@/lib/auth/rbac";
import {
  getConversationThread,
  getPendingFriendRequestsCount,
  getUnreadMessagesCount,
  listUserConversations,
} from "@/services/social.service";

export const dynamic = "force-dynamic";

interface MessagesPageProps {
  searchParams: Promise<{ with?: string }>;
}

export default async function MessagesPage({
  searchParams,
}: MessagesPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const { with: peerId } = await searchParams;

  const initialConversations = await listUserConversations(user.id);
  const initialPeerId =
    peerId && peerId !== user.id
      ? peerId
      : initialConversations[0]?.otherUserId ?? null;

  const thread = initialPeerId
    ? await getConversationThread(user.id, initialPeerId)
    : {
        otherUser: null,
        canMessage: { allowed: false },
        messages: [],
      };

  const [conversations, unreadMessagesCount, pendingRequestsCount] =
    await Promise.all([
      initialPeerId
        ? listUserConversations(user.id)
        : Promise.resolve(initialConversations),
      getUnreadMessagesCount(user.id),
      getPendingFriendRequestsCount(user.id),
    ]);

  return (
    <DirectMessagesClient
      currentUserId={user.id}
      initialConversations={conversations}
      initialActivePeer={thread.otherUser}
      initialMessages={thread.messages}
      initialCanMessage={thread.canMessage}
      initialUnreadMessagesCount={unreadMessagesCount}
      pendingRequestsCount={pendingRequestsCount}
    />
  );
}
