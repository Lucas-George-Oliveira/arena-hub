import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { resolveOfficialCityName } from "../src/lib/geo/brazil-locations";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

async function normalizeModelRecords<
  T extends { id: string; city: string; state: string },
>(
  label: string,
  records: T[],
  updateFn: (id: string, city: string, state: string) => Promise<unknown>
) {
  let updatedCount = 0;

  for (const record of records) {
    const resolved = await resolveOfficialCityName(record.city, record.state);
    if (resolved.city !== record.city || resolved.state !== record.state) {
      await updateFn(record.id, resolved.city, resolved.state);
      updatedCount++;
      console.log(
        `[${label}] "${record.city}/${record.state}" -> "${resolved.city}/${resolved.state}"`
      );
    }
  }

  console.log(`[${label}] ${updatedCount} registro(s) padronizado(s).`);
}

async function main() {
  console.log("Iniciando padronização geográfica IBGE...");

  const users = await prisma.user.findMany({
    select: { id: true, city: true, state: true },
  });
  await normalizeModelRecords("User", users, (id, city, state) =>
    prisma.user.update({ where: { id }, data: { city, state } })
  );

  const teams = await prisma.team.findMany({
    select: { id: true, city: true, state: true },
  });
  await normalizeModelRecords("Team", teams, (id, city, state) =>
    prisma.team.update({ where: { id }, data: { city, state } })
  );

  const venues = await prisma.venue.findMany({
    select: { id: true, city: true, state: true },
  });
  await normalizeModelRecords("Venue", venues, (id, city, state) =>
    prisma.venue.update({ where: { id }, data: { city, state } })
  );

  const challenges = await prisma.friendlyChallenge.findMany({
    select: { id: true, city: true, state: true },
  });
  await normalizeModelRecords(
    "FriendlyChallenge",
    challenges,
    (id, city, state) =>
      prisma.friendlyChallenge.update({ where: { id }, data: { city, state } })
  );

  const championships = await prisma.championship.findMany({
    select: { id: true, city: true, state: true },
  });
  await normalizeModelRecords("Championship", championships, (id, city, state) =>
    prisma.championship.update({ where: { id }, data: { city, state } })
  );

  const posts = await prisma.feedPost.findMany({
    select: { id: true, city: true, state: true },
  });
  await normalizeModelRecords("FeedPost", posts, (id, city, state) =>
    prisma.feedPost.update({ where: { id }, data: { city, state } })
  );

  const boosts = await prisma.boostCampaign.findMany({
    select: { id: true, city: true, state: true },
  });
  await normalizeModelRecords("BoostCampaign", boosts, (id, city, state) =>
    prisma.boostCampaign.update({ where: { id }, data: { city, state } })
  );

  console.log("Padronização concluída com sucesso!");
}

main()
  .catch((err) => {
    console.error("Erro na padronização:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });