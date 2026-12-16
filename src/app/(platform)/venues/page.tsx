import Link from "next/link";
import { Plus } from "lucide-react";
import { VenuesExplorerClient } from "@/components/shared/venues-explorer-client";
import { buttonVariants } from "@/components/ui/button";
import { UserRole } from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { searchLocalVenues } from "@/services/feed-boost.service";
import { cn } from "@/lib/utils";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export const dynamic = "force-dynamic";

interface VenuesPageProps {
  searchParams: Promise<{
    q?: string;
    city?: string;
    state?: string;
    sportId?: string;
    verified?: string;
  }>;
}

export default async function VenuesPage({ searchParams }: VenuesPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const hasLocationParams =
    params.state !== undefined || params.city !== undefined;
  const queryText = params.q?.trim() ?? "";
  const selectedCity = hasLocationParams
    ? (params.city?.trim() ?? "")
    : user.city;
  const rawState = hasLocationParams
    ? (params.state?.trim().toUpperCase() ?? "")
    : user.state;
  const selectedState =
    rawState && (BRAZILIAN_STATES as readonly string[]).includes(rawState)
      ? rawState
      : "";
  const selectedSportId = params.sportId?.trim() ?? "";
  const onlyVerified = params.verified === "1";

  const isVenueOwner = hasRole(user, UserRole.VENUE_OWNER);

  const [sports, venues] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    searchLocalVenues({
      city: selectedCity || undefined,
      state: selectedState || undefined,
      q: queryText || undefined,
      sportId: selectedSportId || undefined,
      onlyVerified,
      limit: 36,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Arenas e Quadras Esportivas
          </h1>
          <p className="text-sm text-muted-foreground">
            Encontre quadras verificadas, complexos esportivos e locais oficiais
            para amistosos e campeonatos.
          </p>
        </div>

        {isVenueOwner ? (
          <Link
            href="/venues/new"
            className={cn(
              buttonVariants({ variant: "default" }),
              "w-full shrink-0 gap-1.5 font-semibold sm:w-auto"
            )}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Cadastrar Arena</span>
          </Link>
        ) : (
          <Link
            href={`/profile/${user.id}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "w-full shrink-0 text-xs font-semibold sm:w-auto"
            )}
          >
            Gerencia uma arena? Ative o perfil Proprietário →
          </Link>
        )}
      </div>

      <VenuesExplorerClient
        currentUserId={user.id}
        canCreateVenue={isVenueOwner}
        initialVenues={venues}
        sports={sports}
        initialState={selectedState}
        initialCity={selectedCity}
        initialSportId={selectedSportId}
        initialQuery={queryText}
        initialOnlyVerified={onlyVerified}
      />
    </div>
  );
}
