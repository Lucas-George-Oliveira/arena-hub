import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DIRECT_URL ou DATABASE_URL deve estar definida no .env para executar a limpeza."
  );
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  const before = {
    users: await prisma.user.count(),
    championships: await prisma.championship.count(),
    teams: await prisma.team.count(),
    teamMembers: await prisma.teamMember.count(),
    venues: await prisma.venue.count(),
    feedPosts: await prisma.feedPost.count(),
    matches: await prisma.match.count(),
    friendlyChallenges: await prisma.friendlyChallenge.count(),
  };

  console.log("Contagem ANTES da limpeza:", before);

  const deleted = await prisma.$transaction(async (tx) => {
    const feedComments = await tx.feedComment.deleteMany({});
    const feedLikes = await tx.feedLike.deleteMany({});
    const feedPosts = await tx.feedPost.deleteMany({});

    const matchStats = await tx.matchPlayerStat.deleteMany({});
    const friendlyChallenges = await tx.friendlyChallenge.deleteMany({});
    await tx.match.updateMany({ data: { nextMatchId: null } });
    const matches = await tx.match.deleteMany({});

    const standings = await tx.championshipStanding.deleteMany({});
    const registrations = await tx.championshipRegistration.deleteMany({});
    const groups = await tx.championshipGroup.deleteMany({});
    const boostCampaigns = await tx.boostCampaign.deleteMany({});
    const venueReviews = await tx.entityReview.deleteMany({
      where: { targetVenueId: { not: null } },
    });
    const championships = await tx.championship.deleteMany({});

    const venueSports = await tx.venueSport.deleteMany({});
    const venues = await tx.venue.deleteMany({});

    const teamMembers = await tx.teamMember.deleteMany({});
    const teams = await tx.team.deleteMany({});

    return {
      feedComments: feedComments.count,
      feedLikes: feedLikes.count,
      feedPosts: feedPosts.count,
      matchStats: matchStats.count,
      friendlyChallenges: friendlyChallenges.count,
      matches: matches.count,
      standings: standings.count,
      registrations: registrations.count,
      groups: groups.count,
      boostCampaigns: boostCampaigns.count,
      venueReviews: venueReviews.count,
      championships: championships.count,
      venueSports: venueSports.count,
      venues: venues.count,
      teamMembers: teamMembers.count,
      teams: teams.count,
    };
  });

  const after = {
    users: await prisma.user.count(),
    championships: await prisma.championship.count(),
    teams: await prisma.team.count(),
    teamMembers: await prisma.teamMember.count(),
    venues: await prisma.venue.count(),
    feedPosts: await prisma.feedPost.count(),
    matches: await prisma.match.count(),
    friendlyChallenges: await prisma.friendlyChallenge.count(),
  };

  console.log("Registros removidos:", deleted);
  console.log("Contagem APÓS a limpeza (usuários preservados):", after);
}

main()
  .catch((error) => {
    console.error("Erro ao limpar dados:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
