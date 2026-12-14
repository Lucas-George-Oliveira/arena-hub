"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Loader2,
  MapPin,
  ShieldCheck,
  Trophy,
  Upload,
  UserCheck,
} from "lucide-react";
import { completeOnboardingAction } from "@/actions/profile.actions";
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

export interface OnboardingSportOption {
  id: string;
  slug: string;
  name: string;
  positions: string[];
}

interface OnboardingFormProps {
  authUserId: string;
  authEmail: string;
  sports: OnboardingSportOption[];
}

type SelfAssignableRole = (typeof SELF_ASSIGNABLE_ROLES)[number];
type SkillLevelOption = (typeof SKILL_LEVELS)[number];

interface SelectedSportConfig {
  sportId: string;
  position: string;
  dominantSide: "Destro" | "Canhoto" | "Ambidestro" | "";
  skillLevel: SkillLevelOption;
}

const ROLE_DETAILS: Record<
  SelfAssignableRole,
  { title: string; description: string }
> = {
  PLAYER: {
    title: "Jogador / Capitão de Equipe",
    description:
      "Participe de times e atléticas, marque amistosos, dispute torneios e acumule estatísticas e badges.",
  },
  ORGANIZER: {
    title: "Organizador de Campeonatos",
    description:
      "Crie torneios completos, configure regulamentos e desempates, aprove equipes e lance súmulas.",
  },
  VENUE_OWNER: {
    title: "Local de Jogos (Arena / Quadra)",
    description:
      "Cadastre suas quadras ou campos, receba jogos e impulsione seu espaço na região.",
  },
};

const SKILL_LEVEL_LABELS: Record<SkillLevelOption, string> = {
  BEGINNER: "Iniciante",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo / Atlética",
};

export function OnboardingForm({
  authUserId,
  authEmail,
  sports,
}: OnboardingFormProps) {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState<(typeof BRAZILIAN_STATES)[number]>("GO");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [primaryRole, setPrimaryRole] = useState<SelfAssignableRole>("PLAYER");
  const [additionalRoles, setAdditionalRoles] = useState<SelfAssignableRole[]>(
    []
  );
  const [selectedSports, setSelectedSports] = useState<
    Record<string, SelectedSportConfig>
  >({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>(
    {}
  );

  function handleUsernameChange(value: string) {
    const sanitized = value
      .toLowerCase()
      .replace(/^@+/, "")
      .replace(/[^a-z0-9_]/g, "");
    setUsername(sanitized);
  }

  async function handleAvatarFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setGlobalError(null);
    setIsUploadingAvatar(true);

    try {
      const uploaded = await uploadPublicImage({
        bucket: "avatars",
        folder: authUserId,
        file,
      });
      setAvatarUrl(uploaded.publicUrl);
    } catch (error) {
      setGlobalError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a foto de perfil."
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  function handleSelectPrimaryRole(role: SelfAssignableRole) {
    setPrimaryRole(role);
    setAdditionalRoles((prev) => prev.filter((item) => item !== role));
  }

  function handleToggleAdditionalRole(role: SelfAssignableRole) {
    if (role === primaryRole) return;
    setAdditionalRoles((prev) =>
      prev.includes(role)
        ? prev.filter((item) => item !== role)
        : [...prev, role]
    );
  }

  function handleToggleSport(sportId: string) {
    setSelectedSports((prev) => {
      if (prev[sportId]) {
        const next = { ...prev };
        delete next[sportId];
        return next;
      }

      return {
        ...prev,
        [sportId]: {
          sportId,
          position: "",
          dominantSide: "",
          skillLevel: "INTERMEDIATE",
        },
      };
    });
  }

  function updateSportConfig(
    sportId: string,
    patch: Partial<SelectedSportConfig>
  ) {
    setSelectedSports((prev) => {
      const current = prev[sportId];
      if (!current) return prev;
      return {
        ...prev,
        [sportId]: {
          ...current,
          ...patch,
        },
      };
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGlobalError(null);
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const sportProfilesPayload = Object.values(selectedSports).map((item) => ({
        sportId: item.sportId,
        position: item.position.trim() || null,
        dominantSide: item.dominantSide || null,
        skillLevel: item.skillLevel,
      }));

      const result = await completeOnboardingAction({
        fullName,
        username,
        city,
        state,
        bio: bio.trim() || null,
        avatarUrl,
        primaryRole,
        additionalRoles,
        sportProfiles: sportProfilesPayload,
      });

      if (!result.success) {
        setGlobalError(result.error);
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        return;
      }

      router.push("/feed");
      router.refresh();
    } catch {
      setGlobalError("Erro inesperado ao salvar seu perfil. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="w-full max-w-2xl border-border/60 shadow-lg">
      <CardHeader className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium text-primary">
          <Trophy className="h-4 w-4" />
          <span>Configuração Inicial • {authEmail}</span>
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">
          Monte seu Perfil Esportivo
        </CardTitle>
        <CardDescription>
          Essas informações conectam você a times, adversários compatíveis,
          arenas e campeonatos da sua cidade.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-6">
          {globalError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{globalError}</span>
            </div>
          )}

          {/* Seção 1: Identidade e Localização */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2 text-sm font-semibold text-foreground">
              <UserCheck className="h-4 w-4 text-primary" />
              <span>1. Identidade e Localização Base</span>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-sm font-bold text-muted-foreground">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt="Preview do avatar"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>FOTO</span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="avatarUpload"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium shadow-xs hover:bg-accent"
                >
                  {isUploadingAvatar ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Enviando imagem...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      <span>Enviar foto de perfil (JPG, PNG ou WEBP)</span>
                    </>
                  )}
                </Label>
                <input
                  id="avatarUpload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarFileChange}
                  disabled={isUploadingAvatar || isSubmitting}
                  className="sr-only"
                />
                <p className="text-xs text-muted-foreground">
                  Opcional. Tamanho máximo de 2MB.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="fullName">Nome Completo *</Label>
                <Input
                  id="fullName"
                  placeholder="Ex.: Lucas Andrade"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  disabled={isSubmitting}
                />
                {fieldErrors.fullName && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.fullName[0]}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="username">Nome de Usuário (@username) *</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    @
                  </span>
                  <Input
                    id="username"
                    placeholder="lucas_andrade"
                    value={username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    required
                    disabled={isSubmitting}
                    className="pl-7"
                  />
                </div>
                {fieldErrors.username && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.username[0]}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="city">Cidade Principal *</Label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="city"
                    placeholder="Ex.: Goiânia"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    required
                    disabled={isSubmitting}
                    className="pl-9"
                  />
                </div>
                {fieldErrors.city && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.city[0]}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="state">Estado (UF) *</Label>
                <select
                  id="state"
                  value={state}
                  onChange={(e) =>
                    setState(e.target.value as (typeof BRAZILIAN_STATES)[number])
                  }
                  disabled={isSubmitting}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {BRAZILIAN_STATES.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio">Bio Esportiva (Opcional)</Label>
              <Input
                id="bio"
                placeholder="Ex.: Capitão da Atlética de Engenharia • Jogo futsal e society"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={300}
                disabled={isSubmitting}
              />
            </div>
          </section>

          {/* Seção 2: Papel Principal e Perfis Adicionais */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>2. Como você vai usar o Arena Hub?</span>
            </div>

            <div className="grid gap-3">
              {SELF_ASSIGNABLE_ROLES.map((roleKey) => {
                const isSelected = primaryRole === roleKey;
                const info = ROLE_DETAILS[roleKey];

                return (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => handleSelectPrimaryRole(roleKey)}
                    disabled={isSubmitting}
                    className={`flex flex-col items-start rounded-lg border p-3.5 text-left transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-semibold text-foreground">
                        {info.title}
                      </span>
                      {isSelected && (
                        <Badge variant="default" className="text-xs">
                          Perfil Principal
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {info.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 rounded-lg bg-muted/40 p-3">
              <p className="text-xs font-medium text-foreground">
                Deseja habilitar também outras funções na mesma conta?
              </p>
              <div className="flex flex-wrap gap-2">
                {SELF_ASSIGNABLE_ROLES.filter((r) => r !== primaryRole).map(
                  (extraRole) => {
                    const checked = additionalRoles.includes(extraRole);
                    return (
                      <button
                        key={extraRole}
                        type="button"
                        onClick={() => handleToggleAdditionalRole(extraRole)}
                        disabled={isSubmitting}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          checked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-accent"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                        <span>{ROLE_DETAILS[extraRole].title}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          </section>

          {/* Seção 3: Modalidades Praticadas */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold text-foreground">
                3. Modalidades que você pratica
              </span>
              <span className="text-xs text-muted-foreground">
                Selecione uma ou mais
              </span>
            </div>

            {sports.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                Nenhuma modalidade cadastrada ainda. Rode{" "}
                <code className="font-mono">npx prisma db seed</code> para
                popular os esportes iniciais.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {sports.map((sport) => {
                  const active = Boolean(selectedSports[sport.id]);
                  return (
                    <button
                      key={sport.id}
                      type="button"
                      onClick={() => handleToggleSport(sport.id)}
                      disabled={isSubmitting}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      <span>{sport.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {Object.values(selectedSports).length > 0 && (
              <div className="space-y-3">
                {Object.values(selectedSports).map((config) => {
                  const sportMeta = sports.find((s) => s.id === config.sportId);
                  if (!sportMeta) return null;

                  return (
                    <div
                      key={config.sportId}
                      className="space-y-3 rounded-lg border bg-muted/20 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">
                          Ficha Técnica • {sportMeta.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleSport(config.sportId)}
                          className="text-xs text-muted-foreground hover:text-destructive"
                        >
                          Remover
                        </button>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Nível Competitivo</Label>
                          <select
                            value={config.skillLevel}
                            onChange={(e) =>
                              updateSportConfig(config.sportId, {
                                skillLevel: e.target
                                  .value as SkillLevelOption,
                              })
                            }
                            disabled={isSubmitting}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs"
                          >
                            {SKILL_LEVELS.map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {SKILL_LEVEL_LABELS[lvl]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">Posição Principal</Label>
                          {sportMeta.positions.length > 0 ? (
                            <select
                              value={config.position}
                              onChange={(e) =>
                                updateSportConfig(config.sportId, {
                                  position: e.target.value,
                                })
                              }
                              disabled={isSubmitting}
                              className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs"
                            >
                              <option value="">Qualquer posição</option>
                              {sportMeta.positions.map((pos) => (
                                <option key={pos} value={pos}>
                                  {pos}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Input
                              placeholder="Ex.: Pivô, Atacante..."
                              value={config.position}
                              onChange={(e) =>
                                updateSportConfig(config.sportId, {
                                  position: e.target.value,
                                })
                              }
                              disabled={isSubmitting}
                              className="h-9 text-xs"
                            />
                          )}
                        </div>

                        <div className="space-y-1">
                          <Label className="text-xs">Dominância</Label>
                          <select
                            value={config.dominantSide}
                            onChange={(e) =>
                              updateSportConfig(config.sportId, {
                                dominantSide: e.target
                                  .value as SelectedSportConfig["dominantSide"],
                              })
                            }
                            disabled={isSubmitting}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs"
                          >
                            <option value="">Não informar</option>
                            <option value="Destro">Destro</option>
                            <option value="Canhoto">Canhoto</option>
                            <option value="Ambidestro">Ambidestro</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </CardContent>

        <CardFooter>
          <Button
            type="submit"
            className="w-full font-semibold"
            disabled={isSubmitting || isUploadingAvatar}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Finalizando cadastro...
              </>
            ) : (
              "Concluir e Entrar na Plataforma"
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}