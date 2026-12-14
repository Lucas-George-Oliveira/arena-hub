import { redirect } from "next/navigation";
import {
  OnboardingForm,
  type OnboardingSportOption,
} from "@/components/shared/onboarding-form";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const DEFAULT_SPORT_POSITIONS: Record<string, string[]> = {
  futebol: ["Goleiro", "Zagueiro", "Lateral", "Volante", "Meia", "Atacante"],
  "futebol-de-campo": [
    "Goleiro",
    "Zagueiro",
    "Lateral",
    "Volante",
    "Meia",
    "Atacante",
  ],
  futsal: ["Goleiro", "Fixo", "Ala", "Pivô"],
  society: ["Goleiro", "Zagueiro", "Meia", "Atacante"],
  "futebol-society": ["Goleiro", "Zagueiro", "Meia", "Atacante"],
  basquete: ["Armador", "Ala-armador", "Ala", "Ala-pivô", "Pivô"],
  volei: ["Levantador", "Oposto", "Ponteiro", "Central", "Líbero"],
  "volei-de-praia": ["Bloqueador", "Defensor", "Coringa"],
  handebol: [
    "Goleiro",
    "Armador Central",
    "Armador Esquerdo",
    "Armador Direito",
    "Ponta Esquerda",
    "Ponta Direita",
    "Pivô",
  ],
  "beach-tennis": ["Direita", "Esquerda"],
  tenis: ["Simples", "Duplas"],
};

function extractSportPositions(slug: string, statSchema: unknown): string[] {
  if (
    statSchema &&
    typeof statSchema === "object" &&
    "positions" in statSchema &&
    Array.isArray((statSchema as { positions?: unknown }).positions)
  ) {
    const schemaPositions = (
      statSchema as { positions: unknown[] }
    ).positions.filter((item): item is string => typeof item === "string");

    if (schemaPositions.length > 0) {
      return schemaPositions;
    }
  }

  return DEFAULT_SPORT_POSITIONS[slug.toLowerCase()] ?? [];
}

export default async function OnboardingPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser || !authUser.email) {
    redirect("/login");
  }

  const existingProfile = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: {
      id: true,
      isBanned: true,
    },
  });

  if (existingProfile?.isBanned) {
    redirect("/login?error=banned");
  }

  if (existingProfile) {
    redirect("/feed");
  }

  const activeSports = await prisma.sport.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      statSchema: true,
    },
  });

  const sportOptions: OnboardingSportOption[] = activeSports.map((sport) => ({
    id: sport.id,
    slug: sport.slug,
    name: sport.name,
    positions: extractSportPositions(sport.slug, sport.statSchema),
  }));

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-muted/30 px-4 py-8">
      <OnboardingForm
        authUserId={authUser.id}
        authEmail={authUser.email}
        sports={sportOptions}
      />
    </main>
  );
}