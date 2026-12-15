import { AdminDashboardClient } from "@/components/shared/admin-dashboard-client";
import {
  BoostStatus,
  ChampionshipStatus,
  MatchStatus,
  TransactionStatus,
  TransactionType,
  UserRole,
} from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const adminUser = await requireRole(UserRole.ADMIN, {
    mode: "redirect",
    allowAdminOverride: false,
  });

  const [
    totalUsers,
    bannedUsers,
    totalTeams,
    totalVenues,
    unverifiedVenues,
    activeChampionships,
    finishedMatches,
    paidTransactionsAgg,
    registrationFeesAgg,
    boostRevenueAgg,
    activeBoostsCount,
    platformConfig,
    venues,
    users,
    boostCampaigns,
    recentTransactions,
    verificationRequests,
    federationRequests,
    supportTickets,
    recentFeedPosts,
    badges,
    sports,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isBanned: true } }),
    prisma.team.count(),
    prisma.venue.count(),
    prisma.venue.count({ where: { isVerified: false } }),
    prisma.championship.count({
      where: {
        status: {
          in: [
            ChampionshipStatus.OPEN_REGISTRATION,
            ChampionshipStatus.IN_PROGRESS,
          ],
        },
      },
    }),
    prisma.match.count({
      where: { status: MatchStatus.FINISHED },
    }),
    prisma.paymentTransaction.aggregate({
      where: { status: TransactionStatus.PAID },
      _sum: {
        grossAmountCents: true,
        platformFeeCents: true,
        netAmountCents: true,
      },
      _count: { id: true },
    }),
    prisma.paymentTransaction.aggregate({
      where: {
        status: TransactionStatus.PAID,
        type: TransactionType.CHAMPIONSHIP_REGISTRATION,
      },
      _sum: {
        grossAmountCents: true,
        platformFeeCents: true,
      },
      _count: { id: true },
    }),
    prisma.paymentTransaction.aggregate({
      where: {
        status: TransactionStatus.PAID,
        type: TransactionType.BOOST_CAMPAIGN,
      },
      _sum: {
        grossAmountCents: true,
      },
      _count: { id: true },
    }),
    prisma.boostCampaign.count({
      where: {
        status: BoostStatus.ACTIVE,
        endsAt: { gt: new Date() },
      },
    }),
    prisma.platformConfig.upsert({
      where: { id: "global" },
      update: {},
      create: {
        id: "global",
        registrationFeePercent: 8.0,
        minRegistrationFeeCents: 200,
        boostDailyPriceCents: 1990,
      },
    }),
    prisma.venue.findMany({
      include: {
        owner: {
          select: { id: true, fullName: true, username: true },
        },
      },
      orderBy: [{ isVerified: "asc" }, { createdAt: "desc" }],
      take: 25,
    }),
    prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        username: true,
        email: true,
        city: true,
        state: true,
        role: true,
        isBanned: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.boostCampaign.findMany({
      include: {
        user: {
          select: { id: true, fullName: true, username: true },
        },
        championship: {
          select: { id: true, name: true, city: true, state: true },
        },
        venue: {
          select: { id: true, name: true, city: true, state: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.paymentTransaction.findMany({
      include: {
        payer: {
          select: { id: true, fullName: true, username: true, email: true },
        },
        recipientUser: {
          select: { id: true, fullName: true, username: true },
        },
        championship: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.verificationRequest.findMany({
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            username: true,
            email: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 30,
    }),
    prisma.federationVerificationRequest.findMany({
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            username: true,
            email: true,
          },
        },
        sport: {
          select: { name: true },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 30,
    }),
    prisma.supportTicket.findMany({
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            username: true,
            email: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 30,
    }),
    prisma.feedPost.findMany({
      include: {
        author: {
          select: {
            id: true,
            fullName: true,
            username: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.badge.findMany({
      include: {
        sport: { select: { id: true, name: true } },
        _count: { select: { userBadges: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <AdminDashboardClient
      currentAdminId={adminUser.id}
      engagement={{
        totalUsers,
        bannedUsers,
        totalTeams,
        totalVenues,
        unverifiedVenues,
        activeChampionships,
        finishedMatches,
        activeBoostsCount,
      }}
      financials={{
        totalPaidTransactions: paidTransactionsAgg._count.id,
        grossVolumeCents: paidTransactionsAgg._sum.grossAmountCents ?? 0,
        totalPlatformRevenueCents:
          paidTransactionsAgg._sum.platformFeeCents ?? 0,
        organizerPayoutsCents: paidTransactionsAgg._sum.netAmountCents ?? 0,
        registrationFeesRevenueCents:
          registrationFeesAgg._sum.platformFeeCents ?? 0,
        boostsRevenueCents: boostRevenueAgg._sum.grossAmountCents ?? 0,
      }}
      platformConfig={{
        registrationFeePercent: Number(platformConfig.registrationFeePercent),
        minRegistrationFeeCents: platformConfig.minRegistrationFeeCents,
        boostDailyPriceCents: platformConfig.boostDailyPriceCents,
        updatedAt: platformConfig.updatedAt.toISOString(),
      }}
      venues={venues.map((v) => ({
        id: v.id,
        name: v.name,
        city: v.city,
        state: v.state,
        address: v.address,
        isVerified: v.isVerified,
        createdAt: v.createdAt.toISOString(),
        owner: v.owner,
      }))}
      users={users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      }))}
      boostCampaigns={boostCampaigns.map((b) => ({
        id: b.id,
        targetType: b.targetType,
        status: b.status,
        durationDays: b.durationDays,
        endsAt: b.endsAt ? b.endsAt.toISOString() : null,
        createdAt: b.createdAt.toISOString(),
        user: b.user,
        championship: b.championship,
        venue: b.venue,
      }))}
      transactions={recentTransactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        status: tx.status,
        escrowStatus: tx.escrowStatus,
        grossAmountCents: tx.grossAmountCents,
        platformFeeCents: tx.platformFeeCents,
        netAmountCents: tx.netAmountCents,
        createdAt: tx.createdAt.toISOString(),
        payer: tx.payer,
        recipientUser: tx.recipientUser,
        championshipName: tx.championship?.name ?? null,
      }))}
      verificationRequests={verificationRequests.map((vr) => ({
        id: vr.id,
        type: vr.type,
        status: vr.status,
        legalName: vr.legalName,
        documentNumber: vr.documentNumber,
        phone: vr.phone,
        city: vr.city,
        state: vr.state,
        address: vr.address,
        notes: vr.notes,
        rejectionReason: vr.rejectionReason,
        hasProof: Boolean(vr.documentProofUrl),
        createdAt: vr.createdAt.toISOString(),
        user: vr.user,
      }))}
      federationRequests={federationRequests.map((fr) => ({
        id: fr.id,
        federationName: fr.federationName,
        federationCode: fr.federationCode,
        sportName: fr.sport?.name ?? null,
        status: fr.status,
        rejectionReason: fr.rejectionReason,
        hasDocument: Boolean(fr.documentUrl),
        createdAt: fr.createdAt.toISOString(),
        user: fr.user,
      }))}
      supportTickets={supportTickets.map((st) => ({
        id: st.id,
        category: st.category,
        subject: st.subject,
        description: st.description,
        status: st.status,
        adminResponse: st.adminResponse,
        transactionId: st.transactionId,
        createdAt: st.createdAt.toISOString(),
        user: st.user,
      }))}
      feedPosts={recentFeedPosts.map((fp) => ({
        id: fp.id,
        title: fp.title,
        content: fp.content,
        city: fp.city,
        state: fp.state,
        createdAt: fp.createdAt.toISOString(),
        author: fp.author,
      }))}
      badges={badges.map((b) => ({
        id: b.id,
        slug: b.slug,
        name: b.name,
        description: b.description,
        iconUrl: b.iconUrl,
        category: b.category,
        criteriaType: b.criteriaType,
        criteriaThreshold: b.criteriaThreshold,
        sportName: b.sport?.name ?? null,
        awardedCount: b._count.userBadges,
      }))}
      sports={sports}
    />
  );
}