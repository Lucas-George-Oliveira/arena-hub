import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { expireOutdatedBoosts } from "@/services/feed-boost.service";

export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const configuredSecret = process.env.CRON_SECRET;

  if (!configuredSecret) {
    return false;
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }

  const providedToken = authHeader.slice("Bearer ".length).trim();
  const providedBuffer = Buffer.from(providedToken, "utf8");
  const expectedBuffer = Buffer.from(configuredSecret, "utf8");

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}

async function handleExpireBoosts(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Não autorizado. Token CRON_SECRET inválido ou ausente.",
      },
      { status: 401 }
    );
  }

  try {
    const summary = await expireOutdatedBoosts();

    const totalUpdated =
      summary.expiredCampaignsCount +
      summary.unpinnedChampsCount +
      summary.unpinnedVenuesCount +
      summary.unpinnedPostsCount;

    if (totalUpdated > 0) {
      revalidatePath("/feed");
      revalidatePath("/championships");
      revalidatePath("/venues");
      revalidatePath("/explore");
      revalidatePath("/admin");
    }

    return NextResponse.json(
      {
        ok: true,
        ...summary,
      },
      { status: 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro inesperado ao expirar campanhas de Boost.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}

/**
 * Endpoint compatível com Vercel Cron Jobs (GET) para desativar
 * campanhas de Boost vencidas e remover fixações expiradas.
 */
export async function GET(request: NextRequest) {
  return handleExpireBoosts(request);
}

/**
 * Permite disparo manual ou via agendadores externos via POST.
 */
export async function POST(request: NextRequest) {
  return handleExpireBoosts(request);
}