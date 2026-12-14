import Link from "next/link";
import {
  Calendar,
  MapPin,
  Plus,
  Search,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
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
import { Input } from "@/components/ui/input";
import {
  ChampionshipFormat,
  ChampionshipStatus,
  RegistrationStatus,
  UserRole,
} from "@/generated/prisma/client";
import { hasRole, requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface ChampionshipsPageProps {
  searchParams: Promise<{
    q?: string;
    sportId?: string;
    status?: string;
    city?: string;
  }>;
}

const FORMAT_LABELS: Record<ChampionshipFormat, string> = {
  LEAGUE: "Pontos Corridos",
  KNOCKOUT: "Mata-Mata Simples",
  DOUBLE_ELIMINATION: "Dupla Eliminação",
  GROUP_KNOCKOUT: "Grupos + Mata-Mata",
};

const STATUS_LABELS: Record<ChampionshipStatus, string> = {
  DRAFT: "Rascunho",
  OPEN_REGISTRATION: "Inscrições Abertas",
  IN_PROGRESS: "Em Andamento",
  FINISHED: "Encerrado",
  CANCELLED: "Cancelado",
};

function formatCurrencyBRL(cents: number): string {
  if (cents <= 0) return "Gratuito";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default async function ChampionshipsPage({
  searchParams,
}: ChampionshipsPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const queryText = params.q?.trim() ?? "";
  const selectedSportId = params.sportId?.trim() ?? "";
  const selectedCity = params.city?.trim() ?? "";
  const validStatuses = Object.values(ChampionshipStatus);
  const selectedStatus = validStatuses.includes(
    params.status as ChampionshipStatus
  )
    ? (params.status as ChampionshipStatus)
    : undefined;

  const canCreateChampionship = hasRole(user, UserRole.ORGANIZER);

  const [sports, championships] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.championship.findMany({
      where: {
        ...(selectedStatus
          ? { status: selectedStatus }
          : {
              OR: [
                { status: { not: ChampionshipStatus.DRAFT } },
                { organizerId: user.id },
              ],
            }),
        ...(selectedSportId ? { sportId: selectedSportId } : {}),
        ...(selectedCity
          ? { city: { contains: selectedCity, mode: "insensitive" } }
          : {}),
        ...(queryText
          ? {
              OR: [
                { name: { contains: queryText, mode: "insensitive" } },
                { description: { contains: queryText, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        sport: { select: { id: true, name: true } },
        venue: { select: { id: true, name: true } },
        organizer: { select: { id: true, fullName: true } },
        _count: {
          select: {
            registrations: {
              where: { status: RegistrationStatus.APPROVED },
            },
          },
        },
      },
      orderBy: [{ status: "asc" }, { startDate: "asc" }],
      take: 36,
    }),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campeonatos</h1>
          <p className="text-sm text-muted-foreground">
            Inscreva sua equipe em torneios oficiais, acompanhe tabelas e
            chaveamentos em tempo real.
          </p>
        </div>

        {canCreateChampionship && (
          <Link
            href="/championships/new"
            className={cn(
              buttonVariants({ variant: "default" }),
              "gap-1.5 font-semibold"
            )}
          >
            <Plus className="h-4 w-4" />
            <span>Criar Campeonato</span>
          </Link>
        )}
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="pt-5">
          <form method="GET" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={queryText}
                placeholder="Buscar torneio por nome..."
                className="h-9 pl-9 text-sm"
              />
            </div>

            <select
              name="sportId"
              defaultValue={selectedSportId}
              aria-label="Modalidade"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">Todas as modalidades</option>
              {sports.map((sport) => (
                <option key={sport.id} value={sport.id}>
                  {sport.name}
                </option>
              ))}
            </select>

            <select
              name="status"
              defaultValue={selectedStatus ?? ""}
              aria-label="Status"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              <option value="">Todos os status</option>
              <option value="OPEN_REGISTRATION">Inscrições Abertas</option>
              <option value="IN_PROGRESS">Em Andamento</option>
              <option value="FINISHED">Encerrados</option>
              {canCreateChampionship && (
                <option value="DRAFT">Meus Rascunhos</option>
              )}
            </select>

            <div className="flex gap-2">
              <Input
                name="city"
                defaultValue={selectedCity}
                placeholder="Cidade..."
                className="h-9 text-sm"
              />
              <Button type="submit" size="sm" className="h-9 shrink-0 px-4">
                Filtrar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Grid de Campeonatos */}
      {championships.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Trophy className="mb-3 h-10 w-10 text-muted-foreground/60" />
            <p className="text-base font-semibold">
              Nenhum campeonato encontrado
            </p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Tente limpar os filtros de busca ou aguarde novos torneios serem
              publicados na sua região.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {championships.map((champ) => {
            const approvedTeams = champ._count.registrations;

            return (
              <Card
                key={champ.id}
                className="flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
              >
                <div>
                  {champ.bannerUrl ? (
                    <div className="h-32 w-full overflow-hidden border-b bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={champ.bannerUrl}
                        alt={champ.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex h-20 items-center justify-between border-b bg-gradient-to-r from-primary/15 via-primary/5 to-transparent px-5">
                      <Trophy className="h-7 w-7 text-primary" />
                      <Badge variant="secondary">{champ.sport.name}</Badge>
                    </div>
                  )}

                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge
                        variant={
                          champ.status === ChampionshipStatus.OPEN_REGISTRATION
                            ? "default"
                            : champ.status === ChampionshipStatus.IN_PROGRESS
                            ? "secondary"
                            : "outline"
                        }
                        className="text-[11px]"
                      >
                        {STATUS_LABELS[champ.status]}
                      </Badge>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {FORMAT_LABELS[champ.format]}
                      </span>
                    </div>

                    <CardTitle className="line-clamp-2 pt-1 text-lg">
                      {champ.name}
                    </CardTitle>

                    {champ.description && (
                      <CardDescription className="line-clamp-2 text-xs">
                        {champ.description}
                      </CardDescription>
                    )}
                  </CardHeader>

                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate">
                        {champ.city}/{champ.state}
                        {champ.venue ? ` • ${champ.venue.name}` : ""}
                      </span>
                    </p>

                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>
                        Início em {formatShortDate(champ.startDate)} • Inscrições
                        até {formatShortDate(champ.registrationDeadline)}
                      </span>
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        {approvedTeams}/{champ.maxTeams} equipes
                      </span>

                      <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                        <Wallet className="h-3.5 w-3.5 text-primary" />
                        {formatCurrencyBRL(champ.registrationFeeCents)}
                      </span>
                    </div>
                  </CardContent>
                </div>

                <CardFooter className="border-t pt-3">
                  <Link
                    href={`/championships/${champ.id}`}
                    className={cn(
                      buttonVariants({
                        variant:
                          champ.status === ChampionshipStatus.OPEN_REGISTRATION
                            ? "default"
                            : "outline",
                        size: "sm",
                      }),
                      "w-full font-semibold"
                    )}
                  >
                    {champ.organizerId === user.id
                      ? "Gerenciar Torneio"
                      : champ.status === ChampionshipStatus.OPEN_REGISTRATION
                      ? "Ver Detalhes e Inscrever Equipe"
                      : "Acompanhar Tabela e Jogos"}
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}