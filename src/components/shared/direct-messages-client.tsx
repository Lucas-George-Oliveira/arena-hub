"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
} from "lucide-react";
import {
  getConversationMessagesAction,
  markConversationAsReadAction,
  sendDirectMessageAction,
} from "@/actions/social.actions";
import { SocialNavTabs } from "@/components/shared/social-nav-tabs";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  ConversationPreview,
  DirectMessageItem,
} from "@/services/social.service";

interface ActivePeerSummary {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
  city: string;
  state: string;
}

interface DirectMessagesClientProps {
  currentUserId: string;
  initialConversations: ConversationPreview[];
  initialActivePeer: ActivePeerSummary | null;
  initialMessages: DirectMessageItem[];
  initialCanMessage: { allowed: boolean; reason?: string };
  initialUnreadMessagesCount?: number;
  pendingRequestsCount?: number;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function DirectMessagesClient({
  currentUserId,
  initialConversations,
  initialActivePeer,
  initialMessages,
  initialCanMessage,
  initialUnreadMessagesCount = 0,
  pendingRequestsCount = 0,
}: DirectMessagesClientProps) {
  const router = useRouter();
  const [conversations, setConversations] =
    useState<ConversationPreview[]>(initialConversations);
  const [activePeer, setActivePeer] = useState<ActivePeerSummary | null>(
    initialActivePeer
  );
  const [messages, setMessages] =
    useState<DirectMessageItem[]>(initialMessages);
  const [canMessage, setCanMessage] = useState(initialCanMessage);
  const [unreadTotal, setUnreadTotal] = useState(initialUnreadMessagesCount);
  const [draft, setDraft] = useState("");
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activePeer?.id]);

  // Se uma conversa já abriu inicialmente (ex.: via SSR), garante revalidação do badge global
  useEffect(() => {
    if (!initialActivePeer?.id) return;
    void markConversationAsReadAction({
      otherUserId: initialActivePeer.id,
    }).then((res) => {
      if (res.success) {
        setUnreadTotal(res.data.unreadTotal);
        if (res.data.updatedCount > 0) {
          router.refresh();
        }
      }
    });
  }, [initialActivePeer?.id, router]);

  const loadConversation = useCallback(
    async (otherUserId: string) => {
      setErrorMessage(null);
      setIsLoadingThread(true);
      try {
        const [result, readRes] = await Promise.all([
          getConversationMessagesAction({ otherUserId }),
          markConversationAsReadAction({ otherUserId }),
        ]);
        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        setActivePeer(result.data.otherUser);
        setMessages(result.data.messages);
        setCanMessage(result.data.canMessage);
        setConversations(result.data.conversations);
        if (readRes.success) {
          setUnreadTotal(readRes.data.unreadTotal);
          if (readRes.data.updatedCount > 0) {
            router.refresh();
          }
        }
      } finally {
        setIsLoadingThread(false);
      }
    },
    [router]
  );

  // Atualização periódica discreta enquanto uma conversa está aberta
  useEffect(() => {
    if (!activePeer) return;
    const peerId = activePeer.id;
    const interval = setInterval(() => {
      void getConversationMessagesAction({ otherUserId: peerId }).then(
        (res) => {
          if (res.success) {
            setMessages(res.data.messages);
            setConversations(res.data.conversations);
          }
        }
      );
    }, 10000);
    return () => clearInterval(interval);
  }, [activePeer]);

  async function handleSend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activePeer || !draft.trim()) return;

    setErrorMessage(null);
    setIsSending(true);
    try {
      const result = await sendDirectMessageAction({
        receiverId: activePeer.id,
        content: draft.trim(),
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setDraft("");
      setMessages((prev) => [...prev, result.data]);
      setConversations((prev) => {
        const exists = prev.some((c) => c.otherUserId === activePeer.id);
        const updatedItem: ConversationPreview = {
          otherUserId: activePeer.id,
          fullName: activePeer.fullName,
          username: activePeer.username,
          avatarUrl: activePeer.avatarUrl,
          city: activePeer.city,
          state: activePeer.state,
          lastMessage: result.data.content,
          lastMessageAt: result.data.createdAt,
          lastSenderIsMe: true,
          unreadCount: 0,
        };
        if (!exists) return [updatedItem, ...prev];
        return [
          updatedItem,
          ...prev.filter((c) => c.otherUserId !== activePeer.id),
        ];
      });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Mensagens Diretas
          </h1>
          <p className="text-sm text-muted-foreground">
            Combine amistosos, convites de equipe e torneios diretamente com
            outros usuários.
          </p>
        </div>

        <SocialNavTabs
          activeTab="messages"
          unreadMessagesCount={unreadTotal}
          pendingRequestsCount={pendingRequestsCount}
        />
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Lista de Conversas */}
        <Card className="lg:col-span-4">
          <CardHeader className="border-b pb-3">
            <CardTitle className="text-base">
              Conversas ({conversations.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2">
            {conversations.length === 0 && !activePeer ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                <MessageSquare className="mx-auto mb-2 h-8 w-8 opacity-40" />
                Nenhuma conversa iniciada ainda.
                <div className="mt-3">
                  <Link
                    href="/users"
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    Encontrar Pessoas
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {conversations.map((conv) => {
                  const isActive = activePeer?.id === conv.otherUserId;
                  return (
                    <button
                      key={conv.otherUserId}
                      type="button"
                      onClick={() => void loadConversation(conv.otherUserId)}
                      className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-colors ${
                        isActive
                          ? "bg-primary/10 text-foreground"
                          : "hover:bg-muted"
                      }`}
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-primary/10 text-xs font-bold text-primary">
                        {conv.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={conv.avatarUrl}
                            alt={conv.fullName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          conv.fullName.slice(0, 2).toUpperCase()
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {conv.fullName}
                          </span>
                          {conv.unreadCount > 0 && (
                            <Badge className="h-5 shrink-0 bg-destructive px-1.5 font-mono text-[10px] text-white">
                              {conv.unreadCount}
                            </Badge>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {conv.lastSenderIsMe ? "Você: " : ""}
                          {conv.lastMessage}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Thread Ativa */}
        <Card className="flex min-h-[480px] flex-col lg:col-span-8">
          {!activePeer ? (
            <CardContent className="flex flex-1 flex-col items-center justify-center text-center text-muted-foreground">
              <MessageSquare className="mb-3 h-10 w-10 opacity-40" />
              <p className="font-semibold text-foreground">
                Selecione uma conversa
              </p>
              <p className="mt-1 max-w-sm text-sm">
                Escolha um contato ao lado ou acesse o perfil de um usuário para
                enviar uma mensagem direta.
              </p>
            </CardContent>
          ) : (
            <>
              <CardHeader className="flex flex-row items-center justify-between gap-3 border-b py-3">
                <div className="flex items-center gap-3">
                  <Link
                    href={`/profile/${activePeer.id}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-primary/10 text-xs font-bold text-primary"
                  >
                    {activePeer.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activePeer.avatarUrl}
                        alt={activePeer.fullName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      activePeer.fullName.slice(0, 2).toUpperCase()
                    )}
                  </Link>
                  <div>
                    <Link
                      href={`/profile/${activePeer.id}`}
                      className="text-sm font-bold hover:underline"
                    >
                      {activePeer.fullName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      @{activePeer.username} • {activePeer.city}/
                      {activePeer.state}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void loadConversation(activePeer.id)}
                  disabled={isLoadingThread}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoadingThread ? "animate-spin" : ""}`}
                  />
                  Atualizar
                </Button>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between gap-4 p-4">
                <div className="max-h-[420px] flex-1 space-y-2.5 overflow-y-auto pr-1">
                  {messages.length === 0 ? (
                    <div className="py-16 text-center text-xs text-muted-foreground">
                      Nenhuma mensagem ainda. Diga olá para iniciar a conversa!
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderId === currentUserId;
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-xl px-3.5 py-2 text-sm ${
                              isMine
                                ? "bg-primary text-primary-foreground"
                                : "border bg-muted/50 text-foreground"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">
                              {msg.content}
                            </p>
                            <p
                              className={`mt-1 text-[10px] ${
                                isMine
                                  ? "text-primary-foreground/75"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {formatMessageTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {canMessage.allowed ? (
                  <form
                    onSubmit={handleSend}
                    className="flex items-center gap-2 border-t pt-3"
                  >
                    <Input
                      placeholder="Escreva sua mensagem..."
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={2000}
                      disabled={isSending}
                    />
                    <Button
                      type="submit"
                      disabled={isSending || !draft.trim()}
                      className="shrink-0 gap-1.5"
                    >
                      {isSending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Enviar
                    </Button>
                  </form>
                ) : (
                  <div className="rounded-lg border bg-muted/30 p-3 text-center text-xs text-muted-foreground">
                    {canMessage.reason ??
                      "Você não tem permissão para enviar mensagens para este usuário."}
                  </div>
                )}
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
