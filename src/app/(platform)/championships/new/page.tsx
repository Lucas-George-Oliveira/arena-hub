import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CreateChampionshipForm } from "@/components/shared/create-championship-form";
import { buttonVariants } from "@/components/ui/button";
import { UserRole } from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function NewChampionshipPage() {
  const user = await requireRole(UserRole.ORGANIZER, { mode: "redirect" });

  const [sports, venues] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        scoringType: true,
        pointsWin: true,
        pointsDraw: true,
        pointsLoss: true,
        defaultTiebreakers: true,
        statSchema: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.venue.findMany({
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
      },
      orderBy: [{ isVerified: "desc" }, { name: "asc" }],
      take: 60,
    }),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/championships"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 text-muted-foreground"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Campeonatos</span>
        </Link>
      </div>

      <CreateChampionshipForm
        sports={sports}
        venues={venues}
        defaultCity={user.city ?? ""}
        defaultState={user.state ?? "GO"}
      />
    </div>
  );
}