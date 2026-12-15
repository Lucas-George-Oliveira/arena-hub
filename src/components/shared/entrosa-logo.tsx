import { cn } from "@/lib/utils";

interface EntrosaLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  className?: string;
  textClassName?: string;
}

const ICON_SIZES = {
  sm: "h-8 w-8 rounded-lg",
  md: "h-9 w-9 rounded-xl",
  lg: "h-12 w-12 rounded-2xl",
} as const;

export function EntrosaLogo({
  size = "md",
  showText = true,
  className,
  textClassName,
}: EntrosaLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#2F2A42] bg-[#13111A] shadow-xs",
          ICON_SIZES[size]
        )}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 128 128"
          fill="none"
          className="h-full w-full p-1"
          aria-hidden="true"
        >
          <path
            d="M25 64H96C98.8 64 100.5 61.8 100.5 59C100.5 38.8 84 22 63.5 22C42.5 22 25 39.2 25 61.5C25 84 42.5 103 65 103C71 103 76 101.8 80 100"
            stroke="#7C66DC"
            strokeWidth="15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="88" cy="92.5" r="2.7" fill="#F4F2FA" />
          <circle cx="93.5" cy="87" r="4.4" fill="#F4F2FA" />
          <circle cx="99.5" cy="77.5" r="7.8" fill="#F4F2FA" />
        </svg>
      </span>
      {showText && (
        <span
          className={cn(
            "text-lg font-bold tracking-tight text-foreground",
            textClassName
          )}
        >
          Entrosa
        </span>
      )}
    </span>
  );
}
