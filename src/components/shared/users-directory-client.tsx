"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Clock,
  Loader2,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
  Star,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import {
  removeFriendAction,
  respondFriendRequestAction,
  searchUsersAction,
  sendFriendRequestAction,
} from "@/actions/social.actions";
import { LocationSelect } from "@/components/shared/location-select";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DirectoryUserItem } from "@/services/social.service";
import type { UserRole } from "@/generated/prisma/client";

interface SportOption {
  id: string;
  name: string;
}

interface UsersDirectoryClientProps {
  initialUsers: DirectoryUserItem[];
  sports: SportOption[];
  defaultState?: string;
}

const ROLE_LABELS: Record<string, string> = {
  PLAYER: "Atleta",
  ORGANIZER: "Organizador",
  VENUE_OWNER: "Dono de Arena",
  ADMIN: "Admin",
};

export function UsersDirectoryClient({
  initialUsers,
  sports,
  defaultState = "",
}: UsersDirectoryClientProps) {
  const router = useRouter();
  const [users, setUsers] = useState<DirectoryUserItem[]>(initialUsers);
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState(defaultState);
  const [cityFilter, setCityFilter] = useState("");
  const [sportId, setSportId] = useState("");
  const [role, setRole] = useState<UserRole | "">("");

  const [isSearching, setIsSearching] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSearch(event?: React.FormEvent<HTMLFormElement>) {
    if (event) event.preventDefault();
    setErrorMessage(null);
    setIsSearching(true);

    try {
      const result = await searchUsersAction({
        query: query.trim() || undefined,
        state: stateFilter || undefined,
        city: cityFilter || undefined,
        sportId: sportId || undefined,
        role,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setUsers(result.data);
    } finally {
      setIsSearching(false);
    }
  }

  async function handleClearFilters() {
    setQuery("");
    setStateFilter("");
    setCityFilter("");
    setSportId("");
    setRole("");
    setErrorMessage(null);
    setIsSearching(true);
    try {
      const result = await searchUsersAction({});
      if (result.success) {
        setUsers(result.data);
      }
    } finally {
      setIsSearching(false);
    }
  }

  async function handleAddFriend(targetUserId: string) {
    setErrorMessage(null);
    setBusyUserId(targetUserId);
    try {
      const result = await sendFriendRequestAction({ targetUserId });
      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === targetUserId
            ? {
                ...u,
                friendshipId: result.data.friendshipId,
                relationship:
                  result.data.status === "ACCEPTED"
                    ? "FRIENDS"
                    : "PENDING_SENT",
              }
            : u
        )
      );
      router.refresh();
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleAcceptRequest(targetUserId: string, friendshipId: string) {
    setErrorMessage(null);
    setBusyUserId(targetUserId);
    try {
      const result = await respondFriendRequestAction({
        friendshipId,
        decision: "ACCEPT",
      });
      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === targetUserId ? { ...u, relationship: "FRIENDS" } : u
        )
      );
      router.refresh();
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRemoveFriend(targetUserId: string) {
    setErrorMessage(null);
    setBusyUserId(targetUserId);
    try {
      const result = await removeFriendAction({ targetUserId });
      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === targetUserId
            ? { ...u, relationship: "NONE", friendshipId: null }
            : u
        )
      );
      router.refresh();
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Atletas & Comunidade
          </h1>
          <p className="text-sm text-muted-foreground">
            Encontre jogadores, técnicos, organizadores e gestores de arenas na
            sua região.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/friends"
            className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
          >
            <UserCheck className="h-4 w-4" />
            Meus Amigos
          </Link>
          <Link
            href="/messages"
            className={buttonVariants({ size: "sm", className: "gap-1.5" })}
          >
            <MessageSquare className="h-4 w-4" />
            Mensagens
          </Link>
        </div>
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

      {/* Filtros de Busca */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4 text-primary" />
            Filtrar Usuários
          </CardTitle>
          <CardDescription>
            Pesquise por nome, @username, cidade/UF, modalidade ou papel na
            plataforma.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="userQuery">Nome ou @username</Label>
                <Input
                  id="userQuery"
                  placeholder="Ex.: joaosilva, atacante..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  disabled={isSearching}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="userSportFilter">Modalidade</Label>
                <select
                  id="userSportFilter"
                  value={sportId}
                  onChange={(e) => setSportId(e.target.value)}
                  disabled={isSearching}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">Todas as modalidades</option>
                  {sports.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="userRoleFilter">Perfil</Label>
                <select
                  id="userRoleFilter"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole | "")}
                  disabled={isSearching}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">Todos os perfis</option>
                  <option value="PLAYER">Atleta</option>
                  <option value="ORGANIZER">Organizador</option>
                  <option value="VENUE_OWNER">Dono de Arena</option>
                </select>
              </div>
            </div>

            <LocationSelect
              stateValue={stateFilter}
              cityValue={cityFilter}
              onStateChange={(uf) => {
                setStateFilter(uf);
                setCityFilter("");
              }}
              onCityChange={setCityFilter}
              allowEmptyState
              allowEmptyCity
              required={false}
              statePlaceholder="Todos os estados"
              cityPlaceholder="Todos os municípios"
              disabled={isSearching}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={isSearching} className="gap-1.5">
                {isSearching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Buscar Usuários
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleClearFilters}
                disabled={isSearching}
              >
                Limpar Filtros
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Lista de Resultados */}
      {users.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Users className="mb-3 h-10 w-10 text-muted-foreground/50" />
            <p className="font-semibold">Nenhum usuário encontrado</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Tente ampliar os filtros de cidade/UF ou remover o filtro de
              modalidade.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {users.map((item) => {
            const isBusy = busyUserId === item.id;
            return (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start gap-3">
                    <Link
                      href={`/profile/${item.id}`}
                      className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-primary/10 text-sm font-extrabold text-primary"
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

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/profile/${item.id}`}
                          className="truncate font-bold hover:underline"
                        >
                          {item.fullName}
                        </Link>
                        {item.isVerifiedOrganizer && (
                          <span title="Organizador Verificado">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                          </span>
                        )}
                      </div>

                      <p className="truncate text-xs text-muted-foreground">
                        @{item.username}
                      </p>

                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3 text-primary" />
                        <span>
                          {item.city}/{item.state}
                        </span>
                      </p>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-0">
                  <div className="flex flex-wrap gap-1.5">
                    {item.roles.map((r) => (
                      <Badge key={r} variant="secondary" className="text-[10px]">
                        {ROLE_LABELS[r] ?? r}
                      </Badge>
                    ))}
                    {item.organizerRatingCount > 0 && (
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {item.organizerRatingAvg.toFixed(1)} (
                        {item.organizerRatingCount})
                      </Badge>
                    )}
                  </div>

                  {item.bio && (
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {item.bio}
                    </p>
                  )}

                  {item.sports.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.sports.map((sp) => (
                        <Badge
                          key={sp.sportId}
                          variant="outline"
                          className="text-[10px]"
                        >
                          {sp.sportName}
                          {sp.position ? ` • ${sp.position}` : ""}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                    {item.relationship === "NONE" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleAddFriend(item.id)}
                        disabled={isBusy}
                        className="h-8 flex-1 gap-1.5 text-xs"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="h-3.5 w-3.5" />
                        )}
                        Adicionar
                      </Button>
                    )}

                    {item.relationship === "PENDING_SENT" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleRemoveFriend(item.id)}
                        disabled={isBusy}
                        className="h-8 flex-1 gap-1.5 text-xs"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Solicitado (Cancelar)
                      </Button>
                    )}

                    {item.relationship === "PENDING_RECEIVED" &&
                      item.friendshipId && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            handleAcceptRequest(item.id, item.friendshipId!)
                          }
                          disabled={isBusy}
                          className="h-8 flex-1 gap-1.5 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Aceitar Pedido
                        </Button>
                      )}

                    {item.relationship === "FRIENDS" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleRemoveFriend(item.id)}
                        disabled={isBusy}
                        className="h-8 flex-1 gap-1.5 text-xs"
                        title="Clique para desfazer amizade"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Amigos
                      </Button>
                    )}

                    <Link
                      href={`/messages?with=${item.id}`}
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                        className: "h-8 gap-1.5 text-xs",
                      })}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Mensagem
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
