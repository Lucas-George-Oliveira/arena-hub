"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  Edit3,
  ImagePlus,
  Loader2,
  MapPin,
  Medal,
  Plus,
  Shield,
  Trophy,
  UserCheck,
} from "lucide-react";
import {
  manageUserRoleAction,
  updateProfileAction,
  upsertPlayerSportProfileAction,
} from "@/actions/profile.actions";
import { LocationSelect } from "@/components/shared/location-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadPublicImage } from "@/lib/supabase/client";
import {
  BRAZILIAN_STATES,
  SELF_ASSIGNABLE_ROLES,
  SKILL_LEVELS,
} from "@/validations/profile.schema";

export interface ProfileSportStatItem {
  id: string;
  sportId: string;
  sportName: string;
  position: string | null;
  dominantSide: string | null;
  skillLevel: string;
  ratingPoints: number;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  championshipsPlayed: number;
  titlesWon: number;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  mvpCount: number;
}

export interface ProfileBadgeItem {
  id: string;
  awardedAt: string;
  badgeName: string;
  badgeDescription: string;
  championshipName: string | null;
}

export interface ProfileTeamMembershipItem {
  id: string;
  role: string;
  jerseyNumber: number | null;
  teamId: string;
  teamName: string;
  sportName: string;
}

export interface ProfileRecentMatchItem {
  id: string;
  matchId: string;
  sportName: string;
  scheduledAt: string;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number | null;
  awayScore: number | null;
  goalsOrPoints: number;
  assists: number;
  savesOrBlocks: number;
  isMvp: boolean;
}

export interface ProfileDetailData {
  id: string;
  fullName: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  city: string;
  state: string;
  role: string;
  roles: string[];
  totals: {
    matchesPlayed: number;
    wins: number;
    draws: number;
    losses: number;
    championshipsPlayed: number;
    titlesWon: number;
    goalsOrPoints: number;
    assists: number;
    savesOrBlocks: number;
    mvpCount: number;
  };
  sportProfiles: ProfileSportStatItem[];
  badges: ProfileBadgeItem[];
  teams: ProfileTeamMembershipItem[];
  recentMatches: ProfileRecentMatchItem[];
}

interface ProfileDetailClientProps {
  profile: ProfileDetailData;
  isOwnProfile: boolean;
  allSports: Array<{ id: string; name: string }>;
}

const ROLE_LABELS: Record<string, string> = {
  PLAYER: "Atleta / Jogador",
  ORGANIZER: "Organizador de Campeonatos",
  VENUE_OWNER: "Proprietário de Arena",
  ADMIN: "Administrador",
};

const SKILL_LABELS: Record<string, string> = {
  BEGINNER: "Iniciante",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo",
};

export function ProfileDetailClient({
  profile,
  isOwnProfile,
  allSports,
}: ProfileDetailClientProps) {
  const router = useRouter();

  // Edição de dados pessoais
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [city, setCity] = useState(profile.city);
  const [state, setState] = useState(profile.state);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Ficha técnica por modalidade
  const [showSportForm, setShowSportForm] = useState(false);
  const [selectedSportId, setSelectedSportId] = useState(
    allSports[0]?.id ?? ""
  );
  const [position, setPosition] = useState("");
  const [dominantSide, setDominantSide] = useState<
    "" | "Destro" | "Canhoto" | "Ambidestro"
  >("");
  const [skillLevel, setSkillLevel] =
    useState<(typeof SKILL_LEVELS)[number]>("INTERMEDIATE");
  const [isSavingSport, setIsSavingSport] = useState(false);

  // Papéis operacionais
  const [busyRole, setBusyRole] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleUploadAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setIsUploadingAvatar(true);

    try {
      const uploaded = await uploadPublicImage({
        bucket: "avatars",
        folder: profile.id,
        file,
      });
      setAvatarUrl(uploaded.publicUrl);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a foto de perfil."
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingProfile(true);

    try {
      const result = await updateProfileAction({
        fullName,
        username,
        bio: bio.trim() || null,
        city,
        state: state as (typeof BRAZILIAN_STATES)[number],
        avatarUrl,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage("Perfil atualizado com sucesso!");
      setIsEditingProfile(false);
      router.refresh();
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleSaveSportProfile(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingSport(true);

    try {
      const result = await upsertPlayerSportProfileAction({
        sportId: selectedSportId,
        position: position.trim() || null,
        dominantSide: dominantSide || null,
        skillLevel,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage("Ficha técnica da modalidade salva!");
      setShowSportForm(false);
      setPosition("");
      router.refresh();
    } finally {
      setIsSavingSport(false);
    }
  }

  async function handleEnableRole(
    role: (typeof SELF_ASSIGNABLE_ROLES)[number]
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyRole(role);

    try {
      const result = await manageUserRoleAction({
        role,
        setAsPrimary: true,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage(
        `Perfil "${ROLE_LABELS[role] ?? role}" habilitado na sua conta!`
      );
      router.refresh();
    } finally {
      setBusyRole(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Cabeçalho do Perfil */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-primary/10 text-lg font-extrabold text-primary">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{profile.fullName.slice(0, 2).toUpperCase()}</span>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-2xl font-extrabold">
                  {profile.fullName}
                </CardTitle>
                <Badge variant="secondary">
                  {ROLE_LABELS[profile.role] ?? profile.role}
                </Badge>
              </div>

              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>@{profile.username}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  {profile.city}/{profile.state}
                </span>
              </p>

              {profile.bio && (
                <p className="pt-1 text-sm text-muted-foreground">
                  {profile.bio}
                </p>
              )}

              <div className="flex flex-wrap gap-1.5 pt-2">
                {profile.roles.map((r) => (
                  <Badge key={r} variant="outline" className="text-[11px]">
                    {ROLE_LABELS[r] ?? r}
                  </Badge>
                ))}
              </div>
            </div>
          </div>

          {isOwnProfile && (
            <Button
              type="button"
              size="sm"
              variant={isEditingProfile ? "secondary" : "outline"}
              onClick={() => setIsEditingProfile((prev) => !prev)}
              className="shrink-0 gap-1.5 font-semibold"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{isEditingProfile ? "Cancelar" : "Editar Perfil"}</span>
            </Button>
          )}
        </CardHeader>

        {/* Resumo de Estatísticas Totais */}
        <CardContent className="border-t pt-4">
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold">
                {profile.totals.matchesPlayed}
              </p>
              <p className="text-[11px] text-muted-foreground">Jogos</p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                {profile.totals.wins}
              </p>
              <p className="text-[11px] text-muted-foreground">Vitórias</p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold">
                {profile.totals.goalsOrPoints}
              </p>
              <p className="text-[11px] text-muted-foreground">Gols / Pts</p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                {profile.totals.mvpCount}
              </p>
              <p className="text-[11px] text-muted-foreground">Prêmios MVP</p>
            </div>
            <div className="col-span-2 rounded-lg border bg-muted/20 p-2.5 sm:col-span-1">
              <p className="text-lg font-extrabold text-primary">
                {profile.totals.titlesWon}
              </p>
              <p className="text-[11px] text-muted-foreground">Títulos</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Formulário de Edição do Próprio Perfil */}
      {isOwnProfile && isEditingProfile && (
        <Card className="border-primary/40">
          <form onSubmit={handleSaveProfile}>
            <CardHeader>
              <CardTitle className="text-base">
                Editar Dados Cadastrais
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="profFullName">Nome Completo *</Label>
                  <Input
                    id="profFullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    minLength={3}
                    maxLength={100}
                    disabled={isSavingProfile}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="profUsername">Nome de Usuário (@) *</Label>
                  <Input
                    id="profUsername"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    minLength={3}
                    maxLength={30}
                    disabled={isSavingProfile}
                  />
                </div>

                <div className="sm:col-span-2">
                  <LocationSelect
                    stateValue={state}
                    cityValue={city}
                    onStateChange={setState}
                    onCityChange={setCity}
                    stateLabel="Estado (UF) *"
                    cityLabel="Município (IBGE) *"
                    disabled={isSavingProfile}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profBio">Biografia Esportiva</Label>
                <textarea
                  id="profBio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={300}
                  disabled={isSavingProfile}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-xs font-bold text-primary">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{fullName.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Label
                    htmlFor="profAvatarUpload"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-accent"
                  >
                    {isUploadingAvatar ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {avatarUrl
                        ? "Alterar Foto de Perfil"
                        : "Enviar Foto de Perfil"}
                    </span>
                  </Label>
                  <input
                    id="profAvatarUpload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadAvatar}
                    disabled={isUploadingAvatar || isSavingProfile}
                    className="sr-only"
                  />

                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      disabled={isUploadingAvatar || isSavingProfile}
                      className="text-xs text-destructive hover:underline"
                    >
                      Remover foto
                    </button>
                  )}
                </div>
              </div>
            </CardContent>
            <CardFooter className="justify-end gap-2 border-t pt-4">
              <Button
                type="submit"
                size="sm"
                disabled={isSavingProfile || isUploadingAvatar}
                className="font-semibold"
              >
                {isSavingProfile ? "Salvando..." : "Salvar Alterações"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      )}

      {/* Ativação de Papéis Operacionais (Organizador / Proprietário de Arena) */}
      {isOwnProfile && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Papéis Operacionais na Plataforma
              </CardTitle>
            </div>
            <CardDescription>
              Habilite módulos extras na sua conta para criar campeonatos ou
              cadastrar suas quadras/arenas.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            {SELF_ASSIGNABLE_ROLES.map((roleKey) => {
              const hasThisRole = profile.roles.includes(roleKey);
              const isBusy = busyRole === roleKey;

              return (
                <Button
                  key={roleKey}
                  type="button"
                  size="sm"
                  variant={hasThisRole ? "secondary" : "outline"}
                  disabled={isBusy}
                  onClick={() => handleEnableRole(roleKey)}
                  className="gap-1.5 text-xs"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : hasThisRole ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {hasThisRole
                      ? `${ROLE_LABELS[roleKey]} (Ativo)`
                      : `Ativar ${ROLE_LABELS[roleKey]}`}
                  </span>
                </Button>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Fichas Técnicas por Modalidade */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Medal className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Modalidades & Desempenho Técnico
              </CardTitle>
            </div>
            <CardDescription>
              Estatísticas acumuladas e rating competitivo por esporte.
            </CardDescription>
          </div>

          {isOwnProfile && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowSportForm((prev) => !prev)}
              className="gap-1 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Configurar Modalidade</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {isOwnProfile && showSportForm && (
            <form
              onSubmit={handleSaveSportProfile}
              className="grid gap-3 rounded-lg border bg-muted/20 p-4 sm:grid-cols-4"
            >
              <div className="space-y-1">
                <Label className="text-xs">Modalidade</Label>
                <select
                  value={selectedSportId}
                  onChange={(e) => setSelectedSportId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm"
                >
                  {allSports.map((sport) => (
                    <option key={sport.id} value={sport.id}>
                      {sport.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Posição Principal</Label>
                <Input
                  placeholder="Ex.: Fixo, Atacante, Levantador"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  maxLength={50}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Lado Dominante</Label>
                <select
                  value={dominantSide}
                  onChange={(e) =>
                    setDominantSide(
                      e.target.value as
                        | ""
                        | "Destro"
                        | "Canhoto"
                        | "Ambidestro"
                    )
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm"
                >
                  <option value="">Não informado</option>
                  <option value="Destro">Destro</option>
                  <option value="Canhoto">Canhoto</option>
                  <option value="Ambidestro">Ambidestro</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Nível Técnico</Label>
                <div className="flex gap-2">
                  <select
                    value={skillLevel}
                    onChange={(e) =>
                      setSkillLevel(
                        e.target.value as (typeof SKILL_LEVELS)[number]
                      )
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {SKILL_LABELS[lvl] ?? lvl}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSavingSport}
                    className="h-9 shrink-0"
                  >
                    Salvar
                  </Button>
                </div>
              </div>
            </form>
          )}

          {profile.sportProfiles.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma modalidade configurada ainda.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {profile.sportProfiles.map((sp) => (
                <div
                  key={sp.id}
                  className="space-y-2 rounded-lg border p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{sp.sportName}</span>
                    <Badge variant="secondary" className="font-mono">
                      {sp.ratingPoints} RP
                    </Badge>
                  </div>

                  <p className="text-muted-foreground">
                    Nível: {SKILL_LABELS[sp.skillLevel] ?? sp.skillLevel}
                    {sp.position ? ` • Posição: ${sp.position}` : ""}
                    {sp.dominantSide ? ` • ${sp.dominantSide}` : ""}
                  </p>

                  <div className="flex flex-wrap gap-3 pt-1 font-medium text-foreground">
                    <span>{sp.matchesPlayed} jogos</span>
                    <span>
                      {sp.wins}V / {sp.draws}E / {sp.losses}D
                    </span>
                    <span>{sp.goalsOrPoints} gols/pts</span>
                    <span>{sp.assists} assist.</span>
                    <span>{sp.mvpCount} MVP</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Conquistas (Badges) e Equipes Ativas */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-500" />
              <CardTitle className="text-base">
                Conquistas Desbloqueadas ({profile.badges.length})
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profile.badges.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhuma conquista desbloqueada ainda. Participe de partidas
                oficiais para ganhar badges!
              </p>
            ) : (
              profile.badges.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs"
                >
                  <p className="font-bold text-foreground">{item.badgeName}</p>
                  <p className="text-muted-foreground">
                    {item.badgeDescription}
                  </p>
                  {item.championshipName && (
                    <p className="mt-1 text-[11px] font-medium text-primary">
                      Torneio: {item.championshipName}
                    </p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Equipes Ativas ({profile.teams.length})
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profile.teams.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Este atleta não está vinculado a nenhuma equipe ativa.
              </p>
            ) : (
              profile.teams.map((tm) => (
                <Link
                  key={tm.id}
                  href={`/teams/${tm.teamId}`}
                  className="flex items-center justify-between rounded-lg border p-3 text-xs transition-colors hover:bg-accent/40"
                >
                  <div>
                    <p className="font-bold text-foreground">{tm.teamName}</p>
                    <p className="text-muted-foreground">
                      {tm.sportName} • {tm.role}
                    </p>
                  </div>
                  {tm.jerseyNumber !== null && (
                    <Badge variant="outline" className="font-mono">
                      #{tm.jerseyNumber}
                    </Badge>
                  )}
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Últimas Partidas Disputadas */}
      {profile.recentMatches.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">
                Últimas Partidas Oficiais
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {profile.recentMatches.map((rm) => (
              <Link
                key={rm.id}
                href={`/matches/${rm.matchId}`}
                className="flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs transition-colors hover:bg-accent/40 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-bold text-foreground">
                    {rm.homeTeamName} {rm.homeScore ?? "-"} x{" "}
                    {rm.awayScore ?? "-"} {rm.awayTeamName}
                  </p>
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    <span>
                      {rm.sportName} •{" "}
                      {new Intl.DateTimeFormat("pt-BR").format(
                        new Date(rm.scheduledAt)
                      )}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">
                    {rm.goalsOrPoints} gols/pts • {rm.assists} assist.
                  </Badge>
                  {rm.isMvp && (
                    <Badge className="bg-amber-500 text-amber-950 hover:bg-amber-500">
                      MVP
                    </Badge>
                  )}
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}