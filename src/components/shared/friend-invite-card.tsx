"use client";

import { useState } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import { getOrCreateFriendInviteLinkAction } from "@/actions/social.actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface FriendInviteCardProps {
  initialToken?: string | null;
}

export function FriendInviteCard({ initialToken = null }: FriendInviteCardProps) {
  const [token, setToken] = useState<string | null>(initialToken);
  const [copied, setCopied] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sharePath = token ? `/friends/invite/${token}` : null;

  async function handleCopyInvite() {
    setErrorMessage(null);
    let activeToken = token;

    if (!activeToken) {
      setIsGenerating(true);
      try {
        const res = await getOrCreateFriendInviteLinkAction();
        if (!res.success) {
          setErrorMessage(res.error);
          return;
        }
        activeToken = res.data.token;
        setToken(activeToken);
      } finally {
        setIsGenerating(false);
      }
    }

    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/friends/invite/${activeToken}`
        : `/friends/invite/${activeToken}`;

    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMessage(
        `Não foi possível copiar automaticamente. Copie manualmente: ${fullUrl}`
      );
    }
  }

  return (
    <Card className="border-primary/25 bg-card/80">
      <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Link2 className="h-4 w-4 shrink-0" />
          </div>
          <div>
            <CardTitle className="text-sm font-bold">
              Convidar via Link Direto
            </CardTitle>
            <CardDescription className="text-xs">
              Envie seu link exclusivo para amigos se conectarem instantaneamente
              no Entrosa.
            </CardDescription>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => void handleCopyInvite()}
          disabled={isGenerating}
          className="w-full shrink-0 gap-1.5 font-semibold sm:w-auto"
        >
          {isGenerating ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          ) : copied ? (
            <Check className="h-4 w-4 shrink-0" />
          ) : (
            <Copy className="h-4 w-4 shrink-0" />
          )}
          <span>{copied ? "Link Copiado!" : "Copiar Link de Amizade"}</span>
        </Button>
      </CardHeader>

      {(sharePath || errorMessage) && (
        <CardContent className="pt-0">
          {sharePath && (
            <div className="truncate rounded-lg border border-border bg-background/60 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
              {typeof window !== "undefined"
                ? `${window.location.origin}${sharePath}`
                : sharePath}
            </div>
          )}
          {errorMessage && (
            <p className="mt-2 text-xs text-destructive">{errorMessage}</p>
          )}
        </CardContent>
      )}
    </Card>
  );
}
