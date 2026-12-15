"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Compass,
  LifeBuoy,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Newspaper,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Swords,
  Trophy,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export const PLATFORM_USER_ROLES = {
  PLAYER: "PLAYER",
  ORGANIZER: "ORGANIZER",
  VENUE_OWNER: "VENUE_OWNER",
  ADMIN: "ADMIN",
} as const;

export type PlatformUserRole =
  (typeof PLATFORM_USER_ROLES)[keyof typeof PLATFORM_USER_ROLES];

export interface PlatformShellUser {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  city: string;
  state: string;
  role: PlatformUserRole;
  roles: PlatformUserRole[];
}

interface PlatformShellProps {
  user: PlatformShellUser;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const ROLE_LABELS: Record<PlatformUserRole, string> = {
  PLAYER: "Atleta",
  ORGANIZER: "Organizador",
  VENUE_OWNER: "Dono de Arena",
  ADMIN: "Super Admin",
};

export function PlatformShell({ user, children }: PlatformShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const effectiveRoles = new Set<PlatformUserRole>([
    user.role,
    ...(Array.isArray(user.roles) ? user.roles : []),
  ]);

  const isAdmin = effectiveRoles.has(PLATFORM_USER_ROLES.ADMIN);
  const canCreateChampionship =
    isAdmin || effectiveRoles.has(PLATFORM_USER_ROLES.ORGANIZER);
  const canCreateVenue =
    isAdmin || effectiveRoles.has(PLATFORM_USER_ROLES.VENUE_OWNER);

  const navItems: NavItem[] = [
    {
      href: "/feed",
      label: "Feed Local",
      shortLabel: "Feed",
      icon: Newspaper,
    },
    {
      href: "/explore",
      label: "Explorar Região",
      shortLabel: "Explorar",
      icon: Compass,
    },
    {
      href: "/teams",
      label: "Times & Elencos",
      shortLabel: "Times",
      icon: Users,
    },
    {
      href: "/matches",
      label: "Partidas & Amistosos",
      shortLabel: "Amistosos",
      icon: Swords,
    },
    {
      href: "/championships",
      label: "Campeonatos",
      shortLabel: "Torneios",
      icon: Trophy,
    },
    {
      href: "/venues",
      label: "Arenas & Quadras",
      shortLabel: "Arenas",
      icon: MapPin,
    },
    {
      href: "/rankings",
      label: "Rankings & Destaques",
      shortLabel: "Rankings",
      icon: Award,
    },
    {
      href: "/users",
      label: "Buscar Usuários",
      shortLabel: "Pessoas",
      icon: Search,
    },
    {
      href: "/friends",
      label: "Amigos",
      shortLabel: "Amigos",
      icon: UserCheck,
    },
    {
      href: "/messages",
      label: "Mensagens Diretas",
      shortLabel: "Chat",
      icon: MessageSquare,
    },
    {
      href: "/profile",
      label: "Meu Perfil",
      shortLabel: "Perfil",
      icon: User,
    },
    {
      href: "/support",
      label: "Central de Suporte",
      shortLabel: "Suporte",
      icon: LifeBuoy,
    },
    {
      href: "/settings",
      label: "Configurações",
      shortLabel: "Ajustes",
      icon: Settings,
    },
    ...(isAdmin
      ? [
          {
            href: "/admin",
            label: "Painel Super Admin",
            shortLabel: "Admin",
            icon: ShieldAlert,
            adminOnly: true,
          },
        ]
      : []),
  ];

  const primaryHrefs = ["/feed", "/teams", "/championships", "/messages", "/profile"];
  const mobilePrimaryTabs: NavItem[] = primaryHrefs
    .map((href) => navItems.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));

  function isRouteActive(href: string): boolean {
    if (href === "/feed") {
      return pathname === "/feed";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  async function handleSignOut() {
    setIsLoggingOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  const userInitials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="min-h-dvh bg-muted/25 text-foreground">
      {/* Barra Superior Fixa */}
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/feed"
              className="flex items-center gap-2.5 font-bold tracking-tight"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                <Trophy className="h-5 w-5" />
              </div>
              <span className="text-lg">Arena Hub</span>
            </Link>

            <Badge
              variant="secondary"
              className="hidden items-center gap-1 text-xs font-medium sm:inline-flex"
            >
              <MapPin className="h-3 w-3 text-primary" />
              <span>
                {user.city}/{user.state}
              </span>
            </Badge>
          </div>

          {/* Ações Rápidas no Desktop */}
          <div className="hidden items-center gap-2 md:flex">
            {canCreateChampionship && (
              <Link
                href="/championships/new"
                className={cn(
                  buttonVariants({ size: "sm", variant: "default" }),
                  "gap-1.5 font-semibold"
                )}
              >
                <Plus className="h-4 w-4" />
                <span>Novo Campeonato</span>
              </Link>
            )}

            {canCreateVenue && (
              <Link
                href="/venues/new"
                className={cn(
                  buttonVariants({ size: "sm", variant: "outline" }),
                  "gap-1.5 font-semibold"
                )}
              >
                <Plus className="h-4 w-4" />
                <span>Cadastrar Arena</span>
              </Link>
            )}
          </div>

          {/* Perfil & Controles */}
          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              className="flex items-center gap-2.5 rounded-full border bg-background py-1 pl-1 pr-3 text-left transition-colors hover:bg-muted/60"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 text-xs font-bold text-primary">
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{userInitials || "AT"}</span>
                )}
              </div>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[130px] truncate text-xs font-semibold">
                  {user.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  @{user.username}
                </p>
              </div>
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleSignOut}
              disabled={isLoggingOut}
              title="Sair da conta"
              className="hidden lg:inline-flex"
            >
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Sair</span>
            </Button>

            {/* Botão Menu Mobile */}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden"
              aria-label="Abrir menu de navegação"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </Button>
          </div>
        </div>

        {/* Drawer Mobile Expansível */}
        {mobileMenuOpen && (
          <div className="border-t bg-background px-4 py-4 shadow-lg lg:hidden">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                <span>
                  Região ativa:{" "}
                  <strong className="text-foreground">
                    {user.city}/{user.state}
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {Array.from(effectiveRoles).map((r) => (
                  <Badge key={r} variant="outline" className="text-[10px]">
                    {ROLE_LABELS[r]}
                  </Badge>
                ))}
              </div>
            </div>

            <nav className="grid gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {(canCreateChampionship || canCreateVenue) && (
              <div className="mt-3 grid grid-cols-1 gap-2 border-t pt-3 sm:grid-cols-2">
                {canCreateChampionship && (
                  <Link
                    href="/championships/new"
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      buttonVariants({ size: "sm", variant: "default" }),
                      "w-full gap-1.5"
                    )}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Criar Campeonato</span>
                  </Link>
                )}

                {canCreateVenue && (
                  <Link
                    href="/venues/new"
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      buttonVariants({ size: "sm", variant: "outline" }),
                      "w-full gap-1.5"
                    )}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Cadastrar Arena</span>
                  </Link>
                )}
              </div>
            )}

            <div className="mt-3 border-t pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleSignOut}
                disabled={isLoggingOut}
                className="w-full justify-start gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
                <span>Sair da conta</span>
              </Button>
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-7xl">
        {/* Sidebar Fixa no Desktop */}
        <aside className="hidden w-64 shrink-0 border-r bg-background/60 lg:block">
          <div className="sticky top-16 flex h-[calc(100dvh-4rem)] flex-col justify-between p-4">
            <div className="space-y-4">
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                        active
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        item.adminOnly &&
                          !active &&
                          "text-amber-600 dark:text-amber-400"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="rounded-lg border bg-muted/40 p-3">
                <p className="text-xs font-semibold text-foreground">
                  Seus Perfis Ativos
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Array.from(effectiveRoles).map((r) => (
                    <Badge key={r} variant="secondary" className="text-[11px]">
                      {ROLE_LABELS[r]}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              disabled={isLoggingOut}
              className="w-full justify-start gap-2 text-muted-foreground hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
              <span>Encerrar Sessão</span>
            </Button>
          </div>
        </aside>

        {/* Área Principal de Conteúdo */}
        <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Navegação Inferior Fixa no Mobile */}
      <nav
        aria-label="Navegação principal mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-5">
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "stroke-[2.4]")} />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}