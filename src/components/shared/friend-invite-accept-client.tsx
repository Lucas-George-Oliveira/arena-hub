"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { acceptFriendInviteByTokenAction } from "@/actions/social.actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface InviterSummary {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  bio: string | null;
  city: string;
  state: string;
  role: string;
}

interface FriendInviteAcceptClientProps {
  token: string;
  inviter: InviterSummary | null;
  isSelf: boolean;
  alreadyFriends: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  PLAYER: "Atleta",
  ORGANIZER: "Organizador",
  VENUE_OWNER: "Dono de Arena",
  ADMIN: "Administrador",
};

export function FriendInviteAcceptClient({
  token,
  inviter,
  isSelf,
  alreadyFriends,
}: FriendInviteAcceptClientProps) {
  const router = useRouter();
  const [isAccepting, setIsAccepting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleAccept() {
    setErrorMessage(null);
    setIsAccepting(true);
    try {
      const res = await acceptFriendInviteByTokenAction({ token });
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      router.push("/friends");
      router.refresh();
    } finally {
      setIsAccepting(false);
    }
  }

  if (!inviter) {
    return (
      <div className="mx-auto max-w-md py-10">
        <Card className="border-dashed">
          <CardHeader className="text-center">
            <AlertCircle className="mx-auto mb-2 h-10 w-10 text-destructive" />
            <CardTitle>Link de Convite Inválido</CardTitle>
            <CardDescription>
              Este link de amizade não foi encontrado ou não está mais ativo.
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center">
            <Link
              href="/friends"
              className={buttonVariants({ variant: "default" })}
            >
              Ir para Amigos
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardHeader className="items-center text-center">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-primary/15 text-xl font-extrabold text-primary">
            {inviter.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={inviter.avatarUrl}
                alt={inviter.fullName}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{inviter.fullName.slice(0, 2).toUpperCase()}</span>
            )}
          </div>

          <div className="mt-2 space-y-1">
            <CardTitle className="text-xl font-extrabold">
              {inviter.fullName}
            </CardTitle>
            <p className="text-xs text-muted-foreground">@{inviter.username}</p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Badge variant="secondary" className="text-[11px]">
                {ROLE_LABELS[inviter.role] ?? inviter.role}
              </Badge>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                {inviter.city}/{inviter.state}
              </span>
            </div>
          </div>

          {inviter.bio && (
            <CardDescription className="pt-2 text-xs">
              {inviter.bio}
            </CardDescription>
          )}
        </CardHeader>

        <CardContent className="space-y-3 text-center">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-left text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isSelf ? (
            <p className="rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
              Este é o seu próprio link de convite. Compartilhe esta URL com
              outros atletas para conectarem-se diretamente com você.
            </p>
          ) : alreadyFriends ? (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Vocês já estão conectados como amigos!</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              <strong>{inviter.fullName}</strong> convidou você para fazer parte
              da sua rede de amigos no Entrosa.
            </p>
          )}
        </CardContent>

        <CardFooter className="flex flex-col gap-2">
          {isSelf || alreadyFriends ? (
            <Link
              href="/friends"
              className={buttonVariants({
                variant: "default",
                className: "w-full gap-1.5 font-semibold",
              })}
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>Abrir Meus Amigos</span>
            </Link>
          ) : (
            <Button
              type="button"
              onClick={() => void handleAccept()}
              disabled={isAccepting}
              className="w-full gap-1.5 font-semibold"
            >
              {isAccepting ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4 shrink-0" />
              )}
              <span>Aceitar Pedido de Amizade</span>
            </Button>
          )}

          <Link
            href={`/profile/${inviter.id}`}
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "w-full",
            })}
          >
            Ver Perfil
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
