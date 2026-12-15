"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  UserRole,
  VerificationStatus,
  VerificationType,
} from "@/generated/prisma/client";
import { AuthError, hasRole, requireUser } from "@/lib/auth/rbac";
import { resolveOfficialCityName } from "@/lib/geo/brazil-locations";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  stripDocumentDigits,
  submitVerificationRequestSchema,
  type SubmitVerificationRequestInput,
} from "@/validations/verification-review.schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string[]>;
    };

function handleActionError<T>(error: unknown): ActionResult<T> {
  if (error instanceof ZodError) {
    return {
      success: false,
      error: error.issues[0]?.message ?? "Dados inválidos.",
    };
  }
  if (error instanceof AuthError) {
    return { success: false, error: error.message };
  }
  if (error instanceof Error) {
    return { success: false, error: error.message };
  }
  return {
    success: false,
    error: "Erro inesperado ao enviar solicitação de credenciamento.",
  };
}

export async function submitVerificationRequestAction(
  rawInput: SubmitVerificationRequestInput
): Promise<ActionResult<{ requestId: string }>> {
  try {
    const user = await requireUser({ mode: "throw" });
    const input = submitVerificationRequestSchema.parse(rawInput);

    const targetRole =
      input.type === VerificationType.ORGANIZER
        ? UserRole.ORGANIZER
        : UserRole.VENUE_OWNER;

    if (user.roles.includes(targetRole)) {
      return {
        success: false,
        error: "Você já possui este perfil habilitado na sua conta.",
      };
    }

    const existingPending = await prisma.verificationRequest.findFirst({
      where: {
        userId: user.id,
        type: input.type,
        status: VerificationStatus.PENDING,
      },
      select: { id: true },
    });

    if (existingPending) {
      return {
        success: false,
        error:
          "Você já possui uma solicitação em análise para esta função. Aguarde a moderação.",
      };
    }

    const resolvedGeo = await resolveOfficialCityName(input.city, input.state);

    const created = await prisma.verificationRequest.create({
      data: {
        userId: user.id,
        type: input.type,
        legalName: input.legalName,
        documentNumber: stripDocumentDigits(input.documentNumber),
        phone: input.phone,
        city: resolvedGeo.city,
        state: resolvedGeo.state,
        address: input.address?.trim() || null,
        documentProofUrl: input.documentProofUrl,
        notes: input.notes?.trim() || null,
        status: VerificationStatus.PENDING,
      },
      select: { id: true },
    });

    revalidatePath(`/profile/${user.id}`);
    revalidatePath("/admin");

    return { success: true, data: { requestId: created.id } };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function getVerificationDocSignedUrlAction(
  requestId: string
): Promise<ActionResult<{ signedUrl: string }>> {
  try {
    const user = await requireUser({ mode: "throw" });

    const req = await prisma.verificationRequest.findUnique({
      where: { id: requestId },
      select: { id: true, userId: true, documentProofUrl: true },
    });

    if (!req || !req.documentProofUrl) {
      return { success: false, error: "Documento não encontrado." };
    }

    const isAdmin = hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });
    if (!isAdmin && req.userId !== user.id) {
      return {
        success: false,
        error: "Sem permissão para visualizar este documento.",
      };
    }

    if (req.documentProofUrl.startsWith("http")) {
      return { success: true, data: { signedUrl: req.documentProofUrl } };
    }

    const adminSupabase = createSupabaseAdminClient();
    const { data, error } = await adminSupabase.storage
      .from("verification-docs")
      .createSignedUrl(req.documentProofUrl, 300);

    if (error || !data?.signedUrl) {
      return {
        success: false,
        error:
          "Não foi possível gerar o link temporário do documento. Verifique a configuração do Storage.",
      };
    }

    return { success: true, data: { signedUrl: data.signedUrl } };
  } catch (error) {
    return handleActionError(error);
  }
}
