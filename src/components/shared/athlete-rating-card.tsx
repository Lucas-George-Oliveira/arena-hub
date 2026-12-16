"use client";

import { Maximize2, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getPositionAbbreviation } from "@/lib/sports/formations";
import { cn } from "@/lib/utils";
import type {
  AthleteCardTier,
  AthleteSubAttribute,
} from "@/services/overall.service";

export interface AthleteCardData {
  id: string;
  userId: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  position: string | null;
  jerseyNumber: number | null;
  role: string;
  isFederated: boolean;
  federationName?: string | null;
  federationCode?: string | null;
  overall: number;
  tier: AthleteCardTier;
  attributes: AthleteSubAttribute[];
}

interface AthleteRatingCardProps {
  player: AthleteCardData;
  teamLogoUrl?: string | null;
  teamName?: string;
  slotRoleLabel?: string;
  variant?: "mini" | "full" | "large";
  selected?: boolean;
  onClick?: () => void;
  onInspect?: () => void;
  footerAction?: React.ReactNode;
  className?: string;
}

const TIER_STYLES: Record<
  AthleteCardTier,
  {
    frame: string;
    overallText: string;
    accentBg: string;
    barFill: string;
    badgeLabel: string;
  }
> = {
  bronze: {
    frame:
      "border-[#8B5E3C]/60 bg-gradient-to-b from-[#3A281E] via-[#271C18] to-[#1A1416] text-[#F4EAE1]",
    overallText: "text-[#D99B66]",
    accentBg: "bg-[#D99B66]/15 border-[#D99B66]/40",
    barFill: "bg-[#D99B66]",
    badgeLabel: "Bronze",
  },
  silver: {
    frame:
      "border-[#9CA3B8]/60 bg-gradient-to-b from-[#2E3342] via-[#222533] to-[#171622] text-[#F2F4FA]",
    overallText: "text-[#D4DAE8]",
    accentBg: "bg-[#D4DAE8]/15 border-[#D4DAE8]/35",
    barFill: "bg-[#C7CEE0]",
    badgeLabel: "Prata",
  },
  gold: {
    frame:
      "border-[#E5B84B]/70 bg-gradient-to-b from-[#453516] via-[#2B2214] to-[#1B1618] text-[#FDF6E2]",
    overallText: "text-[#F7CD63]",
    accentBg: "bg-[#F7CD63]/15 border-[#F7CD63]/45",
    barFill: "bg-[#F7CD63]",
    badgeLabel: "Ouro",
  },
  federated: {
    frame:
      "border-[#7C66DC] bg-gradient-to-b from-[#342663] via-[#231B3E] to-[#161324] text-[#F4F2FA] shadow-[0_0_24px_-8px_rgba(124,102,220,0.6)]",
    overallText: "text-[#B6A7FF]",
    accentBg: "bg-[#7C66DC]/25 border-[#7C66DC]/60",
    barFill: "bg-[#7C66DC]",
    badgeLabel: "Federado",
  },
};

export function AthleteRatingCard({
  player,
  teamLogoUrl,
  teamName = "",
  slotRoleLabel,
  variant = "full",
  selected = false,
  onClick,
  onInspect,
  footerAction,
  className,
}: AthleteRatingCardProps) {
  const styles = TIER_STYLES[player.tier];
  const posCode = getPositionAbbreviation(
    player.position,
    slotRoleLabel ?? "ATL"
  );
  const shortName =
    player.fullName.split(" ").slice(0, 2).join(" ") || player.username;
  const initials = player.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  if (variant === "mini") {
    return (
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={(e) => {
          if (onClick && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onClick();
          }
        }}
        className={cn(
          "group relative flex w-[78px] select-none flex-col items-center rounded-xl border p-1.5 text-center shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transition-none sm:w-[94px] sm:p-2",
          styles.frame,
          selected &&
            "scale-105 ring-2 ring-[#7C66DC] ring-offset-2 ring-offset-[#13111A]",
          onClick && "cursor-pointer",
          className
        )}
      >
        {onInspect && (
          <button
            type="button"
            title="Ampliar Card"
            aria-label={`Ampliar card de ${player.fullName}`}
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
            className="absolute -right-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-white/25 bg-[#1D1A29] text-white opacity-90 shadow transition-transform hover:scale-110 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Maximize2 className="h-2.5 w-2.5" />
          </button>
        )}

        <div className="flex w-full items-start justify-between px-0.5 leading-none">
          <div className="text-left">
            <span
              className={cn(
                "block font-mono text-sm font-extrabold sm:text-base",
                styles.overallText
              )}
            >
              {player.overall}
            </span>
            <span className="text-[9px] font-bold uppercase opacity-80">
              {slotRoleLabel ?? posCode}
            </span>
          </div>

          {player.isFederated ? (
            <span
              title={`Federado • ${player.federationName ?? ""}`}
              className="rounded-full bg-[#7C66DC]/30 p-0.5 text-[#C6BAFF]"
            >
              <ShieldCheck className="h-3 w-3 shrink-0" />
            </span>
          ) : player.jerseyNumber !== null ? (
            <span className="rounded bg-black/30 px-1 py-0.5 font-mono text-[9px] font-bold">
              #{player.jerseyNumber}
            </span>
          ) : null}
        </div>

        <div className="my-1 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-black/30 text-[11px] font-bold sm:h-11 sm:w-11">
          {player.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={player.avatarUrl}
              alt={player.fullName}
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <span>{initials || "AT"}</span>
          )}
        </div>

        <span className="w-full truncate text-[10px] font-bold tracking-tight sm:text-[11px]">
          {shortName}
        </span>
      </div>
    );
  }

  const isLarge = variant === "large";

  return (
    <div
      onClick={onClick}
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-2xl border shadow-md transition-all duration-200 motion-reduce:transition-none",
        isLarge ? "p-6" : "p-4 hover:-translate-y-0.5 hover:shadow-xl",
        styles.frame,
        selected &&
          "ring-2 ring-[#7C66DC] ring-offset-2 ring-offset-[#13111A]",
        onClick && "cursor-pointer",
        className
      )}
    >
      {/* Topo do Card: Overall + Posição + Escudo + Avatar */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col items-center">
          <span
            className={cn(
              "font-mono font-black leading-none tracking-tight",
              isLarge ? "text-4xl" : "text-3xl",
              styles.overallText
            )}
          >
            {player.overall}
          </span>
          <span className="mt-1 text-xs font-bold uppercase tracking-wider opacity-90">
            {posCode}
          </span>

          <div className="mt-2 flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/15 bg-black/25 text-[10px] font-bold">
            {teamLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={teamLogoUrl}
                alt={teamName}
                className="h-full w-full object-cover"
                draggable={false}
              />
            ) : (
              <span>{teamName.slice(0, 2).toUpperCase() || "EN"}</span>
            )}
          </div>
        </div>

        <div className="relative flex flex-1 flex-col items-end">
          <div className="mb-1.5 flex items-center gap-1">
            <Badge
              className={cn(
                "border px-1.5 py-0 text-[10px]",
                styles.accentBg
              )}
            >
              {styles.badgeLabel}
            </Badge>
            {player.isFederated && (
              <Badge
                className={cn(
                  "gap-1 border px-1.5 py-0 text-[10px]",
                  styles.accentBg
                )}
              >
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>Federado</span>
              </Badge>
            )}
            {player.jerseyNumber !== null && (
              <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                #{player.jerseyNumber}
              </span>
            )}
          </div>

          <div
            className={cn(
              "flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-black/30 font-extrabold",
              isLarge ? "h-24 w-24 text-2xl" : "h-20 w-20 text-lg"
            )}
          >
            {player.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={player.avatarUrl}
                alt={player.fullName}
                className="h-full w-full object-cover"
                draggable={false}
              />
            ) : (
              <span>{initials || "AT"}</span>
            )}
          </div>
        </div>
      </div>

      {/* Nome e Identidade */}
      <div className="mt-3 border-b border-white/15 pb-2 text-center">
        <p
          className={cn(
            "truncate font-extrabold tracking-tight",
            isLarge ? "text-base" : "text-sm"
          )}
        >
          {isLarge ? player.fullName : shortName}
        </p>
        <p className="truncate text-[11px] opacity-75">
          @{player.username}
          {player.isFederated && player.federationName
            ? ` • ${player.federationName}`
            : ""}
        </p>
      </div>

      {/* 6 Sub-Atributos Técnicos */}
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        {player.attributes.map((attr) => {
          const pct = Math.max(
            12,
            Math.min(100, Math.round(((attr.value - 50) / 49) * 100))
          );
          return (
            <div key={attr.key} className="space-y-0.5">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-semibold opacity-80">{attr.key}</span>
                <span className="font-extrabold">{attr.value}</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    styles.barFill
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {footerAction && (
        <div
          className="mt-3 border-t border-white/10 pt-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          {footerAction}
        </div>
      )}
    </div>
  );
}
