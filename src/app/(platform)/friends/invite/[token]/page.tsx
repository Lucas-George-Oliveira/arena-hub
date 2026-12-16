import { FriendInviteAcceptClient } from "@/components/shared/friend-invite-accept-client";
import { requireUser } from "@/lib/auth/rbac";
import {
  getInviteSenderByToken,
  getRelationshipBetweenUsers,
} from "@/services/social.service";

export const dynamic = "force-dynamic";

interface FriendInvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function FriendInvitePage({
  params,
}: FriendInvitePageProps) {
  const user = await requireUser({ mode: "redirect" });
  const { token } = await params;

  const inviter = await getInviteSenderByToken(token);
  const isSelf = Boolean(inviter && inviter.id === user.id);

  const rel =
    inviter && !isSelf
      ? await getRelationshipBetweenUsers(user.id, inviter.id)
      : null;

  return (
    <FriendInviteAcceptClient
      token={token}
      inviter={inviter}
      isSelf={isSelf}
      alreadyFriends={rel?.relationship === "FRIENDS"}
    />
  );
}
