import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const AUTH_ROUTES = ["/login", "/register"];

const PROTECTED_PREFIXES = [
  "/onboarding",
  "/feed",
  "/explore",
  "/teams",
  "/matches",
  "/championships",
  "/venues",
  "/rankings",
  "/profile",
  "/admin",
];

function isRouteMatch(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Atualiza o token de sessão expirado e valida autenticidade junto ao Supabase Auth
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthRoute = isRouteMatch(pathname, AUTH_ROUTES);
  const isProtectedRoute = isRouteMatch(pathname, PROTECTED_PREFIXES);

  // 1. Usuário não autenticado tentando acessar área restrita
  if (!user && isProtectedRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // 2. Usuário já autenticado acessando páginas de login/cadastro
  if (user && isAuthRoute) {
    const onboardingCompleted = Boolean(
      user.user_metadata?.onboardingCompleted
    );
    const destinationUrl = request.nextUrl.clone();
    destinationUrl.pathname = onboardingCompleted ? "/feed" : "/onboarding";
    destinationUrl.search = "";
    return NextResponse.redirect(destinationUrl);
  }

  // 3. Bloqueio preventivo de borda para rota administrativa (validação definitiva ocorre no DB via requireRole)
  if (user && isRouteMatch(pathname, ["/admin"])) {
    const appRole = user.app_metadata?.role as string | undefined;
    if (appRole && appRole !== "ADMIN") {
      const feedUrl = request.nextUrl.clone();
      feedUrl.pathname = "/feed";
      feedUrl.searchParams.set("error", "unauthorized");
      return NextResponse.redirect(feedUrl);
    }
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Executa o middleware em todas as rotas, exceto:
     * - _next/static (arquivos estáticos)
     * - _next/image (otimização de imagens)
     * - favicon.ico e arquivos públicos de imagem/vetor
     * - rotas de webhook e cron que usam validação própria por assinatura/segredo
     */
    "/((?!_next/static|_next/image|favicon.ico|api/webhooks|api/cron|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};