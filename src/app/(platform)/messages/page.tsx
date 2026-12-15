import { DirectMessagesClient } from "@/components/shared/direct-messages-client";
import { requireUser } from "@/lib/auth/rbac";
import {
  getConversationThread,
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

  const conversations = await listUserConversations(user.id);
  const initialPeerId =
    peerId && peerId !== user.id
      ? peerId
      : conversations[0]?.otherUserId ?? null;

  const thread = initialPeerId
    ? await getConversationThread(user.id, initialPeerId)
    : {
        otherUser: null,
        canMessage: { allowed: false },
        messages: [],
      };

  return (
    <DirectMessagesClient
      currentUserId={user.id}
      initialConversations={conversations}
      initialActivePeer={thread.otherUser}
      initialMessages={thread.messages}
      initialCanMessage={thread.canMessage}
    />
  );
}
