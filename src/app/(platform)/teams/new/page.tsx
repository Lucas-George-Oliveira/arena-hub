import {
  CreateTeamForm,
  type TeamSportOption,
} from "@/components/shared/create-team-form";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function NewTeamPage() {
  const user = await requireUser({ mode: "redirect" });

  const activeSports = await prisma.sport.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
    },
  });

  const sports: TeamSportOption[] = activeSports.map((sport) => ({
    id: sport.id,
    name: sport.name,
  }));

  return (
    <CreateTeamForm
      userId={user.id}
      defaultCity={user.city}
      defaultState={user.state}
      sports={sports}
    />
  );
}