import type { ReactNode } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface EmptyStateCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  secondaryActionLabel?: string;
  secondaryActionHref?: string;
  className?: string;
}

export function EmptyStateCard({
  icon,
  title,
  description,
  actionLabel,
  actionHref,
  secondaryActionLabel,
  secondaryActionHref,
  className,
}: EmptyStateCardProps) {
  return (
    <Card
      className={cn(
        "border-dashed border-border bg-card/60 shadow-none",
        className
      )}
    >
      <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/25 bg-primary/15 text-primary">
          {icon}
        </div>
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
          {description}
        </p>

        {(actionLabel && actionHref) ||
        (secondaryActionLabel && secondaryActionHref) ? (
          <div className="mt-5 flex w-full flex-col items-center justify-center gap-2.5 sm:w-auto sm:flex-row">
            {actionLabel && actionHref && (
              <Link
                href={actionHref}
                className={cn(
                  buttonVariants({ variant: "default" }),
                  "min-h-[44px] w-full gap-1.5 px-5 font-semibold sm:w-auto"
                )}
              >
                {actionLabel}
              </Link>
            )}
            {secondaryActionLabel && secondaryActionHref && (
              <Link
                href={secondaryActionHref}
                className={cn(
                  buttonVariants({ variant: "secondary" }),
                  "min-h-[44px] w-full gap-1.5 px-5 font-semibold sm:w-auto"
                )}
              >
                {secondaryActionLabel}
              </Link>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
