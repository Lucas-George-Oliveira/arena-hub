import Link from "next/link";
import {
  Crown,
  MapPin,
  Plus,
  Search,
  Shield,
  Swords,
  Users,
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
import { SkillLevel } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export const dynamic = "force-dynamic";

interface TeamsPageProps {
  searchParams: Promise<{
    city?: string;
    state?: string;
    sportId?: string;
    q?: string;
  }>;
}

const SKILL_LEVEL_LABELS: Record<SkillLevel, string> = {
  BEGINNER: "Iniciante",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo / Atlética",
};

export default async function TeamsPage({ searchParams }: TeamsPageProps) {
  const user = await requireUser({ mode: "redirect" });
  const params = await searchParams;

  const selectedCity = params.city?.trim() || user.city;
  const rawState = params.state?.trim().toUpperCase() || user.state;
  const selectedState = (BRAZILIAN_STATES as readonly string[]).includes(
    rawState
  )
    ? rawState
    : user.state;
  const selectedSportId = params.sportId?.trim() || "";
  const searchQuery = params.q?.trim() || "";

  const [sports, rawMemberships, regionalTeams] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
      },
    }),
    prisma.teamMember.findMany({
      where: {
        userId: user.id,
        status: "ACTIVE",
      },
      include: {
        team: {
          include: {
            sport: {
              select: { id: true, name: true },
            },
            _count: {
              select: { members: true },
            },
          },
        },
      },
    }),
    prisma.team.findMany({
      where: {
        city: { equals: selectedCity, mode: "insensitive" },
        state: selectedState,
        ...(selectedSportId ? { sportId: selectedSportId } : {}),
        ...(searchQuery
          ? {
              OR: [
                { name: { contains: searchQuery, mode: "insensitive" } },
                {
                  description: { contains: searchQuery, mode: "insensitive" },
                },
              ],
            }
          : {}),
      },
      include: {
        sport: {
          select: { id: true, name: true },
        },
        _count: {
          select: { members: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 24,
    }),
  ]);

  const myTeams = [...rawMemberships].sort((a, b) =>
    a.team.name.localeCompare(b.team.name, "pt-BR")
  );
  const myTeamIds = new Set(myTeams.map((m) => m.teamId));

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Cabeçalho e Botão Criar Equipe */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Users className="h-4 w-4" />
            <span>Equipes, Atléticas & Amistosos</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Times & Confrontos
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie seus elencos, convide atletas, inscreva-se em campeonatos
            ou desafie equipes da região.
          </p>
        </div>

        <Link
          href="/teams/new"
          className={cn(
            buttonVariants({ size: "default" }),
            "shrink-0 gap-1.5 font-semibold"
          )}
        >
          <Plus className="h-4 w-4" />
          <span>Criar Nova Equipe</span>
        </Link>
      </div>

      {/* Seção 1: Minhas Equipes */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">
            Minhas Equipes ({myTeams.length})
          </h2>
        </div>

        {myTeams.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-10 text-center">
              <Shield className="h-10 w-10 text-muted-foreground/60" />
              <h3 className="mt-3 text-base font-semibold">
                Você ainda não participa de nenhuma equipe
              </h3>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Crie sua própria equipe ou atlética para gerenciar jogadores,
                marcar amistosos e disputar campeonatos oficiais.
              </p>
              <Link
                href="/teams/new"
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "mt-4 gap-1.5 font-semibold"
                )}
              >
                <Plus className="h-4 w-4" />
                <span>Criar Minha Primeira Equipe</span>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {myTeams.map((membership) => {
              const { team } = membership;
              const isCaptain = String(membership.role) === "CAPTAIN";

              return (
                <Card
                  key={membership.id}
                  className={cn(
                    "flex flex-col justify-between",
                    isCaptain && "border-primary/40"
                  )}
                >
                  <CardHeader className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-xs font-bold text-primary">
                          {team.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={team.logoUrl}
                              alt={`Escudo ${team.name}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>
                              {team.name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div>
                          <CardTitle className="line-clamp-1 text-base">
                            {team.name}
                          </CardTitle>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3" />
                            <span>
                              {team.city}/{team.state}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {isCaptain ? (
                        <Badge className="gap-1 text-xs">
                          <Crown className="h-3 w-3" />
                          <span>Capitão</span>
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">
                          Integrante
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-xs">
                        {team.sport.name}
                      </Badge>
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <Swords className="h-3 w-3" />
                        <span>{team.ratingPoints} pts</span>
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="text-xs text-muted-foreground">
                    <p>
                      Elenco:{" "}
                      <strong className="text-foreground">
                        {team._count.members}{" "}
                        {team._count.members === 1 ? "atleta" : "atletas"}
                      </strong>{" "}
                      • Nível:{" "}
                      <strong className="text-foreground">
                        {SKILL_LEVEL_LABELS[team.skillLevel]}
                      </strong>
                    </p>
                  </CardContent>

                  <CardFooter>
                    <Link
                      href={`/teams/${team.id}`}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "w-full font-semibold"
                      )}
                    >
                      {isCaptain ? "Gerenciar Equipe" : "Abrir Painel do Time"}
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Seção 2: Diretório Regional de Equipes */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold">
            Equipes em {selectedCity}/{selectedState}
          </h2>
          <p className="text-xs text-muted-foreground">
            Busque adversários na mesma modalidade e nível competitivo para
            propor partidas amistosas.
          </p>
        </div>

        {/* Barra de Filtros */}
        <Card>
          <CardContent className="pt-5">
            <form
              method="GET"
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="space-y-1">
                <label
                  htmlFor="teams-city"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Cidade
                </label>
                <Input
                  id="teams-city"
                  name="city"
                  defaultValue={selectedCity}
                  placeholder="Ex.: Goiânia"
                  className="h-9"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="teams-state"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Estado (UF)
                </label>
                <select
                  id="teams-state"
                  name="state"
                  defaultValue={selectedState}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {BRAZILIAN_STATES.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="teams-sport"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Modalidade
                </label>
                <select
                  id="teams-sport"
                  name="sportId"
                  defaultValue={selectedSportId}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">Todas as modalidades</option>
                  {sports.map((sport) => (
                    <option key={sport.id} value={sport.id}>
                      {sport.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="teams-q"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Nome do Time
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="teams-q"
                    name="q"
                    defaultValue={searchQuery}
                    placeholder="Buscar time..."
                    className="h-9 pl-8"
                  />
                </div>
              </div>

              <div className="flex items-end gap-2">
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 flex-1 font-semibold"
                >
                  Filtrar
                </Button>
                <Link
                  href="/teams"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "h-9"
                  )}
                >
                  Limpar
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>

        {regionalTeams.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nenhuma equipe encontrada com esses filtros em {selectedCity}/
              {selectedState}.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {regionalTeams.map((team) => {
              const isMember = myTeamIds.has(team.id);

              return (
                <Card key={team.id} className="flex flex-col justify-between">
                  <CardHeader className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-xs font-bold text-primary">
                        {team.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={team.logoUrl}
                            alt={`Escudo ${team.name}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span>{team.name.slice(0, 2).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="truncate text-base">
                          {team.name}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {team.city}/{team.state}
                        </CardDescription>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary" className="text-xs">
                        {team.sport.name}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {SKILL_LEVEL_LABELS[team.skillLevel]}
                      </Badge>
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <Swords className="h-3 w-3" />
                        <span>{team.ratingPoints} pts</span>
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    <p className="line-clamp-2">
                      {team.description ||
                        `Equipe de ${team.sport.name} ativa na região.`}
                    </p>
                    <p>
                      Elenco:{" "}
                      <strong className="text-foreground">
                        {team._count.members}{" "}
                        {team._count.members === 1 ? "atleta" : "atletas"}
                      </strong>
                    </p>
                  </CardContent>

                  <CardFooter>
                    <Link
                      href={`/teams/${team.id}`}
                      className={cn(
                        buttonVariants({
                          size: "sm",
                          variant: isMember ? "default" : "outline",
                        }),
                        "w-full font-semibold"
                      )}
                    >
                      {isMember
                        ? "Acessar Meu Time"
                        : "Ver Elenco & Propor Amistoso"}
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}