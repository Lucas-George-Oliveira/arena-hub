"use client";

import Link from "next/link";
import { Inbox, MessageSquare, Search, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export type SocialTabKey = "messages" | "friends" | "requests" | "users";

interface SocialNavTabsProps {
  activeTab: SocialTabKey;
  unreadMessagesCount?: number;
  pendingRequestsCount?: number;
}

export function SocialNavTabs({
  activeTab,
  unreadMessagesCount = 0,
  pendingRequestsCount = 0,
}: SocialNavTabsProps) {
  const items: Array<{
    key: SocialTabKey;
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
    badgeTone?: "red" | "primary";
  }> = [
    {
      key: "messages",
      label: "Conversas",
      href: "/messages",
      icon: MessageSquare,
      badgeCount: unreadMessagesCount,
      badgeTone: "red",
    },
    {
      key: "friends",
      label: "Amigos",
      href: "/friends",
      icon: UserCheck,
    },
    {
      key: "requests",
      label: "Solicitações",
      href: "/friends?tab=requests",
      icon: Inbox,
      badgeCount: pendingRequestsCount,
      badgeTone: "primary",
    },
    {
      key: "users",
      label: "Buscar Atletas",
      href: "/users",
      icon: Search,
    },
  ];

  return (
    <nav
      aria-label="Navegação da área social"
      className="grid w-full grid-cols-2 gap-1.5 rounded-xl border border-border bg-card p-1.5 sm:grid-cols-4"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.key;

        return (
          <Link
            key={item.key}
            href={item.href}
            prefetch={true}
            className={cn(
              "flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition-all duration-150",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{item.label}</span>
            {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
              <span
                className={cn(
                  "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold text-white",
                  item.badgeTone === "red"
                    ? "bg-destructive"
                    : isActive
                      ? "bg-black/25"
                      : "bg-primary"
                )}
              >
                {item.badgeCount > 99 ? "99+" : item.badgeCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
