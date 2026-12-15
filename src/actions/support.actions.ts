"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  EscrowStatus,
  SupportCategory,
  SupportTicketStatus,
} from "@/generated/prisma/client";
import { AuthError, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import {
  createSupportTicketSchema,
  type CreateSupportTicketInput,
} from "@/validations/support.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const path = issue.path.join(".") || "form";
      if (!fieldErrors[path]) fieldErrors[path] = [];
      fieldErrors[path].push(issue.message);
    }
    return {
      success: false,
      error: error.issues[0]?.message ?? "Dados inválidos.",
      fieldErrors,
    };
  }
  if (error instanceof AuthError) {
    return { success: false, error: error.message };
  }
  if (error instanceof Error) {
    return { success: false, error: error.message };
  }
  return { success: false, error: "Erro inesperado ao abrir chamado." };
}

export async function createSupportTicketAction(
  rawInput: CreateSupportTicketInput
): Promise<ActionResult<{ ticketId: string }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const input = createSupportTicketSchema.parse(rawInput);

    const transactionId = input.transactionId?.trim() || null;
    const championshipId = input.championshipId?.trim() || null;

    if (transactionId) {
      const tx = await prisma.paymentTransaction.findUnique({
        where: { id: transactionId },
        select: { id: true, payerId: true, recipientUserId: true },
      });

      if (!tx || (tx.payerId !== user.id && tx.recipientUserId !== user.id)) {
        return {
          success: false,
          error: "Transação informada não pertence à sua conta.",
        };
      }
    }

    const ticket = await prisma.$transaction(async (tx) => {
      const created = await tx.supportTicket.create({
        data: {
          userId: user.id,
          category: input.category,
          subject: input.subject,
          description: input.description,
          championshipId,
          transactionId,
          status: SupportTicketStatus.OPEN,
        },
        select: { id: true },
      });

      // Em disputa de pagamento, bloqueia temporariamente a custódia até decisão do admin
      if (
        input.category === SupportCategory.PAYMENT_DISPUTE &&
        transactionId
      ) {
        await tx.paymentTransaction.updateMany({
          where: {
            id: transactionId,
            escrowStatus: EscrowStatus.HELD_IN_ESCROW,
          },
          data: {
            escrowStatus: EscrowStatus.DISPUTED,
          },
        });
      }

      return created;
    });

    revalidatePath("/support");
    revalidatePath("/admin");

    return { success: true, data: { ticketId: ticket.id } };
  } catch (error) {
    return handleActionError(error);
  }
}
