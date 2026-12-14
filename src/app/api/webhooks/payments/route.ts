import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { processPaymentWebhookEvent } from "@/services/registration-billing.service";

export const dynamic = "force-dynamic";

function extractSignatureHeader(request: NextRequest): string | null {
  return (
    request.headers.get("x-webhook-signature") ??
    request.headers.get("x-signature") ??
    request.headers.get("x-hub-signature-256") ??
    request.headers.get("stripe-signature") ??
    null
  );
}

/**
 * Receptor idempotente de eventos assíncronos de pagamento (Pix / Cartão).
 * Valida a assinatura HMAC do provedor configurado e reconcilia inscrições
 * em campeonatos ou campanhas de Boost.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();

    if (!rawBody || !rawBody.trim()) {
      return NextResponse.json(
        {
          received: false,
          error: "Corpo da requisição do webhook vazio.",
        },
        { status: 400 }
      );
    }

    const signatureHeader = extractSignatureHeader(request);

    const result = await processPaymentWebhookEvent({
      rawBody,
      signatureHeader,
    });

    if (!result.alreadyProcessed) {
      revalidatePath("/feed");
      revalidatePath("/championships");
      revalidatePath("/venues");
      revalidatePath("/explore");
      revalidatePath("/admin");
    }

    return NextResponse.json(
      {
        received: true,
        eventId: result.eventId,
        providerTxId: result.providerTxId,
        status: result.status,
        alreadyProcessed: result.alreadyProcessed,
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Falha interna ao processar webhook de pagamento.";

    if (
      message.includes("assinatura") ||
      message.includes("Assinatura")
    ) {
      return NextResponse.json(
        {
          received: false,
          error: message,
        },
        { status: 401 }
      );
    }

    if (message.includes("não localizada")) {
      return NextResponse.json(
        {
          received: false,
          error: message,
        },
        { status: 404 }
      );
    }

    if (
      message.includes("JSON") ||
      message.includes("Payload") ||
      message.includes("não suportado")
    ) {
      return NextResponse.json(
        {
          received: false,
          error: message,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        received: false,
        error: message,
      },
      { status: 500 }
    );
  }
}