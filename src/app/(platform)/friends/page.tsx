import { FriendsClient } from "@/components/shared/friends-client";
import { requireUser } from "@/lib/auth/rbac";
import { getFriendsOverview } from "@/services/social.service";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  const user = await requireUser({ mode: "redirect" });
  const overview = await getFriendsOverview(user.id);

  return (
    <FriendsClient
      friends={overview.friends}
      incomingRequests={overview.incomingRequests}
      outgoingRequests={overview.outgoingRequests}
    />
  );
}
