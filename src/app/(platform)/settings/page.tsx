import { SettingsClient } from "@/components/shared/settings-client";
import { requireUser } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser({ mode: "redirect" });

  return (
    <SettingsClient
      userId={user.id}
      email={user.email}
      initialProfileVisibility={user.profileVisibility}
      initialAllowMessagesFrom={user.allowMessagesFrom}
      initialShowStatsPublicly={user.showStatsPublicly}
    />
  );
}
