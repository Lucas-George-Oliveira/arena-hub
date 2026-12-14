import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export type PaymentMethod = "PIX" | "CREDIT_CARD";

export type CheckoutCategory = "CHAMPIONSHIP_REGISTRATION" | "BOOST_CAMPAIGN";

export type ExternalPaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";

export interface CreateCheckoutInput {
  internalTransactionId: string;
  category: CheckoutCategory;
  description: string;
  grossAmountCents: number;
  platformFeeCents: number;
  netAmountCents: number;
  currency?: string;
  paymentMethod?: PaymentMethod;
  payer: {
    userId: string;
    fullName: string;
    email: string;
  };
  recipientExternalAccountId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface CreateCheckoutOutput {
  provider: string;
  providerTxId: string;
  status: ExternalPaymentStatus;
  checkoutUrl: string | null;
  pixCopyPaste: string | null;
  expiresAt: string;
}

export interface ParsedWebhookEvent {
  eventId: string;
  providerTxId: string;
  internalTransactionId?: string;
  status: ExternalPaymentStatus;
  paidAt?: Date;
  rawPayload: unknown;
}

export interface RefundResult {
  providerTxId: string;
  refunded: boolean;
  refundedAt: Date;
}

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutOutput>;
  parseAndVerifyWebhook(params: {
    rawBody: string;
    signatureHeader: string | null;
  }): Promise<ParsedWebhookEvent>;
  refundTransaction(providerTxId: string): Promise<RefundResult>;
}

/**
 * Implementação funcional de desenvolvimento e homologação.
 * Gera códigos Pix Copia e Cola estruturados, URLs de checkout interno
 * e valida assinaturas HMAC-SHA256 nos webhooks usando PAYMENT_WEBHOOK_SECRET.
 */
class MockPaymentProvider implements PaymentProvider {
  public readonly name = "mock";

  private getAppUrl(): string {
    return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(
      /\/$/,
      ""
    );
  }

  private getWebhookSecret(): string {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) {
      throw new Error(
        "A variável PAYMENT_WEBHOOK_SECRET não está configurada para validação de webhooks."
      );
    }
    return secret;
  }

  private buildMockPixPayload(
    providerTxId: string,
    grossAmountCents: number
  ): string {
    const amountFormatted = (grossAmountCents / 100).toFixed(2);
    const txRef = providerTxId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 20);
    return `00020126580014BR.GOV.BCB.PIX0136arenahub-sandbox@pagamentos.local520400005303986540${amountFormatted.length}${amountFormatted}5802BR5913ARENA HUB DEV6009SAO PAULO62240520${txRef}6304MOCK`;
  }

  async createCheckout(
    input: CreateCheckoutInput
  ): Promise<CreateCheckoutOutput> {
    if (input.grossAmountCents <= 0) {
      throw new Error("O valor bruto do checkout deve ser maior que zero.");
    }

    const providerTxId = `mock_tx_${randomUUID()}`;
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const method = input.paymentMethod ?? "PIX";

    const checkoutUrl = `${this.getAppUrl()}/feed?mockCheckout=${providerTxId}&tx=${input.internalTransactionId}`;
    const pixCopyPaste =
      method === "PIX"
        ? this.buildMockPixPayload(providerTxId, input.grossAmountCents)
        : null;

    return {
      provider: this.name,
      providerTxId,
      status: "PENDING",
      checkoutUrl,
      pixCopyPaste,
      expiresAt,
    };
  }

  async parseAndVerifyWebhook(params: {
    rawBody: string;
    signatureHeader: string | null;
  }): Promise<ParsedWebhookEvent> {
    const { rawBody, signatureHeader } = params;

    if (!signatureHeader) {
      throw new Error("Cabeçalho de assinatura do webhook ausente.");
    }

    const secret = this.getWebhookSecret();
    const expectedSignature = createHmac("sha256", secret)
      .update(rawBody, "utf8")
      .digest("hex");

    const providedBuffer = Buffer.from(signatureHeader, "utf8");
    const expectedBuffer = Buffer.from(expectedSignature, "utf8");

    if (
      providedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(providedBuffer, expectedBuffer)
    ) {
      throw new Error("Assinatura do webhook inválida.");
    }

    const parsed = JSON.parse(rawBody) as {
      eventId?: string;
      providerTxId?: string;
      internalTransactionId?: string;
      status?: ExternalPaymentStatus;
      paidAt?: string;
    };

    if (!parsed.providerTxId || !parsed.status) {
      throw new Error(
        "Payload do webhook inválido: providerTxId e status são obrigatórios."
      );
    }

    const allowedStatuses: ExternalPaymentStatus[] = [
      "PENDING",
      "PAID",
      "FAILED",
      "REFUNDED",
    ];

    if (!allowedStatuses.includes(parsed.status)) {
      throw new Error(`Status de pagamento não suportado: ${parsed.status}`);
    }

    return {
      eventId: parsed.eventId ?? `evt_${randomUUID()}`,
      providerTxId: parsed.providerTxId,
      internalTransactionId: parsed.internalTransactionId,
      status: parsed.status,
      paidAt: parsed.paidAt ? new Date(parsed.paidAt) : new Date(),
      rawPayload: parsed,
    };
  }

  async refundTransaction(providerTxId: string): Promise<RefundResult> {
    if (!providerTxId) {
      throw new Error("providerTxId é obrigatório para estorno.");
    }

    return {
      providerTxId,
      refunded: true,
      refundedAt: new Date(),
    };
  }
}

let cachedProvider: PaymentProvider | null = null;

/**
 * Factory centralizada para resolução do gateway de pagamento ativo.
 * Para integrar Asaas, Mercado Pago ou Stripe em produção, implemente a interface
 * PaymentProvider e registre o case correspondente abaixo.
 */
export function getPaymentProvider(): PaymentProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  const configured = (process.env.PAYMENT_PROVIDER ?? "mock").toLowerCase();

  switch (configured) {
    case "mock":
      cachedProvider = new MockPaymentProvider();
      return cachedProvider;
    case "asaas":
    case "mercadopago":
    case "stripe":
      throw new Error(
        `O provedor "${configured}" está preparado na arquitetura, mas ainda não teve suas credenciais/adaptador registrados em src/lib/payments/payment-provider.ts.`
      );
    default:
      throw new Error(`PAYMENT_PROVIDER desconhecido: "${configured}".`);
  }
}