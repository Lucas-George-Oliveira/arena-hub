"use client";

import { useEffect, useState } from "react";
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
import { EntrosaLogo } from "@/components/shared/entrosa-logo";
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
  unreadMessagesCount?: number;
  pendingRequestsCount?: number;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const ROLE_LABELS: Record<PlatformUserRole, string> = {
  PLAYER: "Atleta",
  ORGANIZER: "Organizador",
  VENUE_OWNER: "Dono de Arena",
  ADMIN: "Super Admin",
};

export function PlatformShell({
  user,
  unreadMessagesCount = 0,
  pendingRequestsCount = 0,
  children,
}: PlatformShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileQuickOpen, setMobileQuickOpen] = useState(false);
  const [optimisticHref, setOptimisticHref] = useState<string | null>(null);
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

  const navGroups: NavGroup[] = [
    {
      title: "DESCOBRIR",
      items: [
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
          href: "/venues",
          label: "Arenas & Quadras",
          shortLabel: "Arenas",
          icon: MapPin,
        },
        {
          href: "/users",
          label: "Buscar Usuários",
          shortLabel: "Pessoas",
          icon: Search,
        },
      ],
    },
    {
      title: "COMPETIR",
      items: [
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
          href: "/rankings",
          label: "Rankings & Destaques",
          shortLabel: "Rankings",
          icon: Award,
        },
      ],
    },
    {
      title: "SOCIAL",
      items: [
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
      ],
    },
    {
      title: "CONTA",
      items: [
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
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((group) => group.items);
  const primaryHrefs = [
    "/feed",
    "/explore",
    "/teams",
    "/championships",
    "/profile",
  ];
  const mobilePrimaryTabs: NavItem[] = primaryHrefs
    .map((href) => allNavItems.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));

  useEffect(() => {
    setOptimisticHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const effectivePath = optimisticHref ?? pathname;

  function isRouteActive(href: string): boolean {
    if (href === "/feed") {
      return effectivePath === "/feed";
    }
    return effectivePath === href || effectivePath.startsWith(`${href}/`);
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

  function renderNavGroups(onNavigate?: () => void, isMobile = false) {
    return (
      <div className="space-y-5">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {group.title}
            </p>
            <nav className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(item.href);
                const badgeCount =
                  item.href === "/messages"
                    ? unreadMessagesCount
                    : item.href === "/friends"
                      ? pendingRequestsCount
                      : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => {
                      setOptimisticHref(item.href);
                      onNavigate?.();
                    }}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl px-3 text-sm font-medium transition-colors",
                      isMobile ? "min-h-[44px] py-2.5" : "py-2.5",
                      active
                        ? "border border-border bg-secondary font-semibold text-foreground shadow-xs"
                        : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                      item.adminOnly && !active && "text-amber-400"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-primary" : ""
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {badgeCount > 0 && (
                      <span
                        aria-label={`${badgeCount} pendência(s)`}
                        className={cn(
                          "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-bold text-white",
                          item.href === "/messages"
                            ? "bg-destructive"
                            : "bg-primary"
                        )}
                      >
                        {badgeCount > 99 ? "99+" : badgeCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Barra Superior Fixa */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="flex h-16 w-full items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
          {/* Esquerda: Hambúrguer (Mobile/Tablet) + Logo Entrosa + Badge Cidade (Desktop) */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => {
                setMobileQuickOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              className="relative min-h-[44px] min-w-[44px] lg:hidden"
              aria-label="Abrir menu de navegação"
              aria-expanded={mobileMenuOpen}
            >
              <Menu
                className={cn(
                  "h-5 w-5 transition-all duration-200 motion-reduce:transition-none",
                  mobileMenuOpen
                    ? "rotate-90 scale-75 opacity-0"
                    : "rotate-0 scale-100 opacity-100"
                )}
              />
              <X
                className={cn(
                  "absolute h-5 w-5 transition-all duration-200 motion-reduce:transition-none",
                  mobileMenuOpen
                    ? "rotate-0 scale-100 opacity-100"
                    : "-rotate-90 scale-75 opacity-0"
                )}
              />
              {unreadMessagesCount > 0 && !mobileMenuOpen && (
                <span
                  aria-label={`${unreadMessagesCount} mensagens não lidas`}
                  className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-mono text-[9px] font-bold text-white shadow"
                >
                  {unreadMessagesCount > 9 ? "9+" : unreadMessagesCount}
                </span>
              )}
            </Button>

            <Link href="/feed" className="shrink-0">
              <EntrosaLogo size="md" />
            </Link>

            <Badge
              variant="secondary"
              className="hidden items-center gap-1.5 border border-border px-2.5 py-1 text-xs font-medium md:inline-flex"
            >
              <MapPin className="h-3.5 w-3.5 text-primary" />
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
                  "h-9 gap-1.5 px-3.5 font-semibold"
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
                  buttonVariants({ size: "sm", variant: "secondary" }),
                  "h-9 gap-1.5 px-3.5 font-semibold"
                )}
              >
                <Plus className="h-4 w-4" />
                <span>Cadastrar Arena</span>
              </Link>
            )}
          </div>

          {/* Direita: Menu Rápido (+) no Mobile + Avatar + Sair Desktop */}
          <div className="flex shrink-0 items-center gap-2">
            {(canCreateChampionship || canCreateVenue) && (
              <div className="relative md:hidden">
                <Button
                  type="button"
                  size="icon"
                  variant="default"
                  onClick={() => setMobileQuickOpen((prev) => !prev)}
                  className="min-h-[44px] min-w-[44px]"
                  aria-label="Ações rápidas"
                  aria-expanded={mobileQuickOpen}
                >
                  <Plus className="h-5 w-5" />
                </Button>

                {mobileQuickOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card p-2 shadow-xl animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none">
                    {canCreateChampionship && (
                      <Link
                        href="/championships/new"
                        onClick={() => setMobileQuickOpen(false)}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
                      >
                        <Trophy className="h-4 w-4 text-primary" />
                        <span>Novo Campeonato</span>
                      </Link>
                    )}
                    {canCreateVenue && (
                      <Link
                        href="/venues/new"
                        onClick={() => setMobileQuickOpen(false)}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
                      >
                        <MapPin className="h-4 w-4 text-primary" />
                        <span>Cadastrar Arena</span>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}

            <Link
              href="/profile"
              className="flex items-center gap-2.5 rounded-full border border-border bg-secondary/70 p-1 transition-colors hover:bg-secondary md:py-1 md:pl-1 md:pr-3"
              title={`${user.fullName} (@${user.username})`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/20 text-xs font-bold text-primary">
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{userInitials || "EN"}</span>
                )}
              </div>
              <div className="hidden leading-tight md:block">
                <p className="max-w-[130px] truncate text-xs font-semibold text-foreground">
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
              className="hidden text-muted-foreground hover:text-destructive lg:inline-flex"
            >
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Sair</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Drawer Mobile 100dvh com Transição Suave, Scroll Independente e Safe Area */}
      <div
        aria-hidden={!mobileMenuOpen}
        inert={!mobileMenuOpen}
        className={cn(
          "fixed inset-0 z-50 transition-opacity duration-300 ease-out motion-reduce:transition-none lg:hidden",
          mobileMenuOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        )}
      >
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />

        <aside
          aria-label="Menu de navegação móvel"
          className={cn(
            "relative flex h-[100dvh] w-[86vw] max-w-sm flex-col border-r border-border bg-card shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none",
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
            {/* Topo fixo do Drawer */}
            <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3.5">
              <Link
                href="/feed"
                onClick={() => setMobileMenuOpen(false)}
                className="shrink-0"
              >
                <EntrosaLogo size="sm" />
              </Link>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px]"
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            {/* Lista Rolável com Safe Padding Inferior */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
              {/* Região Ativa & Perfis */}
              <div className="mb-5 rounded-xl border border-border bg-background/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  <span>
                    Região ativa:{" "}
                    <strong className="text-foreground">
                      {user.city}/{user.state}
                    </strong>
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Array.from(effectiveRoles).map((r) => (
                    <Badge key={r} variant="secondary" className="text-[11px]">
                      {ROLE_LABELS[r]}
                    </Badge>
                  ))}
                </div>
              </div>

              {(canCreateChampionship || canCreateVenue) && (
                <div className="mb-5 grid grid-cols-1 gap-2">
                  {canCreateChampionship && (
                    <Link
                      href="/championships/new"
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        buttonVariants({ size: "default", variant: "default" }),
                        "min-h-[44px] w-full gap-2 font-semibold"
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
                        buttonVariants({
                          size: "default",
                          variant: "secondary",
                        }),
                        "min-h-[44px] w-full gap-2 font-semibold"
                      )}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Cadastrar Arena</span>
                    </Link>
                  )}
                </div>
              )}

              {renderNavGroups(() => setMobileMenuOpen(false), true)}

              <div className="mt-6 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="destructive"
                  onClick={handleSignOut}
                  disabled={isLoggingOut}
                  className="min-h-[44px] w-full justify-start gap-2.5 font-semibold"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sair da conta</span>
                </Button>
              </div>
            </div>
          </aside>
      </div>

      <div className="flex min-h-[calc(100dvh-4rem)] w-full">
        {/* Sidebar Fixa Ancorada na Borda Esquerda no Desktop */}
        <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:block">
          <div className="sticky top-16 flex h-[calc(100dvh-4rem)] flex-col justify-between p-4">
            <div className="flex-1 overflow-y-auto pr-1">
              {renderNavGroups()}

              <div className="mt-6 rounded-xl border border-border bg-background/50 p-3">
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

            <div className="border-t border-border pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleSignOut}
                disabled={isLoggingOut}
                className="w-full justify-start gap-2 text-muted-foreground hover:text-destructive"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Encerrar Sessão</span>
              </Button>
            </div>
          </div>
        </aside>

        {/* Área Principal de Conteúdo */}
        <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Navegação Inferior Fixa no Mobile */}
      <nav
        aria-label="Navegação principal mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => setOptimisticHref(item.href)}
                className={cn(
                  "flex min-h-[52px] flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium transition-all duration-150 active:scale-95",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon
                  className={cn("h-5 w-5 shrink-0", active && "stroke-[2.4]")}
                />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
