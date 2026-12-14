import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { VenueForm } from "@/components/shared/venue-form";
import { buttonVariants } from "@/components/ui/button";
import { UserRole } from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function NewVenuePage() {
  const user = await requireRole(UserRole.VENUE_OWNER, { mode: "redirect" });

  const sports = await prisma.sport.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/venues"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 text-muted-foreground"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Arenas</span>
        </Link>
      </div>

      <VenueForm
        mode="create"
        userId={user.id}
        defaultCity={user.city}
        defaultState={user.state}
        sports={sports}
      />
    </div>
  );
}