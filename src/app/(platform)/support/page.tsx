import { SupportClient } from "@/components/shared/support-client";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const user = await requireUser({ mode: "redirect" });

  const [tickets, transactions, championships] = await Promise.all([
    prisma.supportTicket.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.paymentTransaction.findMany({
      where: {
        OR: [{ payerId: user.id }, { recipientUserId: user.id }],
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        championship: { select: { name: true } },
      },
    }),
    prisma.championship.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, name: true },
    }),
  ]);

  return (
    <SupportClient
      tickets={tickets.map((t) => ({
        id: t.id,
        category: t.category,
        subject: t.subject,
        description: t.description,
        status: t.status,
        adminResponse: t.adminResponse,
        championshipId: t.championshipId,
        transactionId: t.transactionId,
        createdAt: t.createdAt.toISOString(),
        resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : null,
      }))}
      transactions={transactions.map((tx) => ({
        id: tx.id,
        label: `${tx.championship?.name ?? tx.type} • R$ ${(tx.grossAmountCents / 100).toFixed(2).replace(".", ",")} (${tx.escrowStatus})`,
      }))}
      championships={championships}
    />
  );
}
