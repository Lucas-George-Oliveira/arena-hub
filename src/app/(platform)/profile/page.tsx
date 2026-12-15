import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export default async function MyProfileRedirectPage() {
  const currentUser = await requireUser({ mode: "redirect" });
  redirect(`/profile/${currentUser.id}`);
}