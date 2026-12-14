import { PlatformShell } from "@/components/shared/platform-shell";
import { requireUser } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser({ mode: "redirect" });

  return (
    <PlatformShell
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