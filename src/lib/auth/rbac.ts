import { redirect } from "next/navigation";
import { UserRole, type User } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthErrorCode =
  | "UNAUTHENTICATED"
  | "ONBOARDING_REQUIRED"
  | "ACCOUNT_BANNED"
  | "FORBIDDEN";

export class AuthError extends Error {
  public readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export type AuthenticatedUser = User;

function isConfiguredAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.ADMIN_EMAILS ?? "";
  if (!raw.trim()) return false;
  const normalized = email.trim().toLowerCase();
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

async function syncAdminRoleIfConfigured(dbUser: User): Promise<User> {
  if (!isConfiguredAdminEmail(dbUser.email)) {
    return dbUser;
  }

  const hasAdminRole =
    dbUser.role === UserRole.ADMIN || dbUser.roles.includes(UserRole.ADMIN);

  if (hasAdminRole) {
    return dbUser;
  }

  const updatedRoles = Array.from(
    new Set<UserRole>([dbUser.role, ...dbUser.roles, UserRole.ADMIN])
  );

  return prisma.user.update({
    where: { id: dbUser.id },
    data: {
      roles: updatedRoles,
    },
  });
}

/**
 * Obtém o usuário autenticado na sessão atual do Supabase Auth.
 * Retorna null caso não exista sessão válida.
 */
export async function getSessionAuthUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

/**
 * Busca o registro completo do usuário no PostgreSQL sincronizado com o Supabase Auth.
 * Retorna null se não estiver autenticado ou se ainda não concluiu o onboarding.
 */
export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const authUser = await getSessionAuthUser();

  if (!authUser) {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
  });

  if (!dbUser) {
    return null;
  }

  return syncAdminRoleIfConfigured(dbUser);
}

/**
 * Verifica se o usuário possui pelo menos um dos papéis exigidos.
 * Considera tanto o papel principal (`role`) quanto a lista de papéis atribuídos (`roles`).
 */
export function hasRole(
  user: Pick<User, "role" | "roles">,
  allowedRoles: UserRole | UserRole[],
  options: { allowAdminOverride?: boolean } = {}
): boolean {
  const { allowAdminOverride = true } = options;
  const requiredList = Array.isArray(allowedRoles)
    ? allowedRoles
    : [allowedRoles];

  const userRoles = new Set<UserRole>([user.role, ...(user.roles ?? [])]);

  if (allowAdminOverride && userRoles.has(UserRole.ADMIN)) {
    return true;
  }

  return requiredList.some((requiredRole) => userRoles.has(requiredRole));
}

/**
 * Garante que existe um usuário autenticado, ativo e com onboarding concluído.
 * - Em Server Components (páginas): use `mode: "redirect"` (padrão).
 * - Em Server Actions / Route Handlers: use `mode: "throw"` para capturar AuthError.
 */
export async function requireUser(
  options: { mode?: "redirect" | "throw" } = {}
): Promise<AuthenticatedUser> {
  const { mode = "redirect" } = options;
  const authUser = await getSessionAuthUser();

  if (!authUser) {
    if (mode === "redirect") {
      redirect("/login");
    }
    throw new AuthError(
      "UNAUTHENTICATED",
      "Você precisa estar autenticado para realizar esta ação."
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
  });

  if (!dbUser) {
    if (mode === "redirect") {
      redirect("/onboarding");
    }
    throw new AuthError(
      "ONBOARDING_REQUIRED",
      "Complete seu cadastro esportivo antes de continuar."
    );
  }

  if (dbUser.isBanned) {
    if (mode === "redirect") {
      redirect("/login?error=banned");
    }
    throw new AuthError(
      "ACCOUNT_BANNED",
      "Esta conta está suspensa por violação das diretrizes da plataforma."
    );
  }

  return syncAdminRoleIfConfigured(dbUser);
}

/**
 * Garante autenticação e exige que o usuário possua um dos papéis permitidos.
 */
export async function requireRole(
  allowedRoles: UserRole | UserRole[],
  options: {
    mode?: "redirect" | "throw";
    allowAdminOverride?: boolean;
    redirectTo?: string;
  } = {}
): Promise<AuthenticatedUser> {
  const {
    mode = "redirect",
    allowAdminOverride = true,
    redirectTo = "/feed?error=unauthorized",
  } = options;

  const user = await requireUser({ mode });
  const authorized = hasRole(user, allowedRoles, { allowAdminOverride });

  if (!authorized) {
    if (mode === "redirect") {
      redirect(redirectTo);
    }
    throw new AuthError(
      "FORBIDDEN",
      "Você não possui permissão para acessar este recurso."
    );
  }

  return user;
}

/**
 * Valida se o usuário é o proprietário do recurso (capitão, organizador, dono de arena, autor)
 * ou possui privilégio de ADMIN.
 */
export function assertResourceOwner(
  user: Pick<User, "id" | "role" | "roles">,
  ownerId: string,
  errorMessage = "Você não tem permissão para modificar este recurso."
): void {
  const isOwner = user.id === ownerId;
  const isAdmin = hasRole(user, UserRole.ADMIN, { allowAdminOverride: false });

  if (!isOwner && !isAdmin) {
    throw new AuthError("FORBIDDEN", errorMessage);
  }
}