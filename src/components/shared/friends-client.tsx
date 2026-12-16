"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Clock,
  Loader2,
  MapPin,
  MessageSquare,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import {
  removeFriendAction,
  respondFriendRequestAction,
} from "@/actions/social.actions";
import { FriendInviteCard } from "@/components/shared/friend-invite-card";
import { SocialNavTabs } from "@/components/shared/social-nav-tabs";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { FriendUserSummary } from "@/services/social.service";

interface FriendsClientProps {
  friends: FriendUserSummary[];
  incomingRequests: FriendUserSummary[];
  outgoingRequests: FriendUserSummary[];
  initialTab?: "friends" | "incoming" | "outgoing";
  unreadMessagesCount?: number;
  inviteToken?: string | null;
}

export function FriendsClient({
  friends,
  incomingRequests,
  outgoingRequests,
  initialTab = "friends",
  unreadMessagesCount = 0,
  inviteToken = null,
}: FriendsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"friends" | "incoming" | "outgoing">(
    initialTab
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  async function handleRespond(
    friendshipId: string,
    decision: "ACCEPT" | "DECLINE"
  ) {
    setErrorMessage(null);
    setBusyId(friendshipId);
    try {
      const res = await respondFriendRequestAction({ friendshipId, decision });
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(targetUserId: string) {
    setErrorMessage(null);
    setBusyId(targetUserId);
    try {
      const res = await removeFriendAction({ targetUserId });
      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  function renderAvatar(item: FriendUserSummary) {
    return (
      <Link
        href={`/profile/${item.userId}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-primary/10 text-xs font-extrabold text-primary"
      >
        {item.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.avatarUrl}
            alt={item.fullName}
            className="h-full w-full object-cover"
          />
        ) : (
          item.fullName.slice(0, 2).toUpperCase()
        )}
      </Link>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Amigos &amp; Conexões
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie seus amigos, solicitações recebidas e convites por link.
          </p>
        </div>

        <SocialNavTabs
          activeTab={activeTab === "incoming" ? "requests" : "friends"}
          unreadMessagesCount={unreadMessagesCount}
          pendingRequestsCount={incomingRequests.length}
        />
      </div>

      <FriendInviteCard initialToken={inviteToken} />

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(val) =>
          setActiveTab(val as "friends" | "incoming" | "outgoing")
        }
        className="space-y-4"
      >
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 bg-muted/60 p-1">
          <TabsTrigger value="friends" className="gap-1.5 text-xs">
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Amigos ({friends.length})</span>
          </TabsTrigger>
          <TabsTrigger value="incoming" className="gap-1.5 text-xs">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Recebidas ({incomingRequests.length})
            </span>
          </TabsTrigger>
          <TabsTrigger value="outgoing" className="gap-1.5 text-xs">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Enviadas ({outgoingRequests.length})
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="friends">
          {friends.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <UserCheck className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <p className="font-semibold">Você ainda não tem amigos</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Explore a comunidade para adicionar atletas e organizadores da
                  sua cidade.
                </p>
                <Link
                  href="/users"
                  className={buttonVariants({ size: "sm", className: "mt-4" })}
                >
                  Encontrar Usuários
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {friends.map((friend) => (
                <Card key={friend.friendshipId}>
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div className="flex min-w-0 items-center gap-3">
                      {renderAvatar(friend)}
                      <div className="min-w-0">
                        <Link
                          href={`/profile/${friend.userId}`}
                          className="block truncate font-bold hover:underline"
                        >
                          {friend.fullName}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          @{friend.username}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <MapPin className="h-3 w-3 text-primary" />
                          {friend.city}/{friend.state}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Link
                        href={`/messages?with=${friend.userId}`}
                        className={buttonVariants({
                          size: "sm",
                          variant: "outline",
                          className: "h-8 gap-1 text-xs",
                        })}
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Chat
                      </Link>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => handleRemove(friend.userId)}
                        disabled={busyId === friend.userId}
                        title="Remover amigo"
                      >
                        {busyId === friend.userId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <UserMinus className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="incoming">
          {incomingRequests.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Nenhuma solicitação de amizade pendente no momento.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {incomingRequests.map((req) => (
                <Card key={req.friendshipId}>
                  <CardHeader className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-center gap-3">
                      {renderAvatar(req)}
                      <div className="min-w-0">
                        <CardTitle className="truncate text-base">
                          <Link
                            href={`/profile/${req.userId}`}
                            className="hover:underline"
                          >
                            {req.fullName}
                          </Link>
                        </CardTitle>
                        <CardDescription className="truncate text-xs">
                          @{req.username} • {req.city}/{req.state}
                        </CardDescription>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          handleRespond(req.friendshipId, "ACCEPT")
                        }
                        disabled={busyId === req.friendshipId}
                        className="flex-1 gap-1 text-xs sm:flex-initial"
                      >
                        {busyId === req.friendshipId ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        )}
                        Aceitar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleRespond(req.friendshipId, "DECLINE")
                        }
                        disabled={busyId === req.friendshipId}
                        className="flex-1 gap-1 text-xs sm:flex-initial"
                      >
                        <X className="h-3.5 w-3.5 shrink-0" />
                        Recusar
                      </Button>
                    </div>
                  </CardHeader>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="outgoing">
          {outgoingRequests.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Nenhuma solicitação enviada aguardando resposta.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {outgoingRequests.map((req) => (
                <Card key={req.friendshipId}>
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div className="flex min-w-0 items-center gap-3">
                      {renderAvatar(req)}
                      <div className="min-w-0">
                        <Link
                          href={`/profile/${req.userId}`}
                          className="block truncate font-bold hover:underline"
                        >
                          {req.fullName}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          @{req.username} • {req.city}/{req.state}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-[11px]">
                        Aguardando resposta
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemove(req.userId)}
                        disabled={busyId === req.userId}
                        className="h-8 text-xs text-muted-foreground hover:text-destructive"
                      >
                        Cancelar
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
