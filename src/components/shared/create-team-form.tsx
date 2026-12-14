"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  GraduationCap,
  Loader2,
  MapPin,
  Megaphone,
  Shield,
  Upload,
} from "lucide-react";
import { createTeamAction } from "@/actions/team.actions";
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
import { Label } from "@/components/ui/label";
import { uploadPublicImage } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  BRAZILIAN_STATES,
  SKILL_LEVELS,
} from "@/validations/profile.schema";

export interface TeamSportOption {
  id: string;
  name: string;
}

interface CreateTeamFormProps {
  userId: string;
  defaultCity: string;
  defaultState: string;
  sports: TeamSportOption[];
}

type SkillLevelOption = (typeof SKILL_LEVELS)[number];

const SKILL_LEVEL_LABELS: Record<SkillLevelOption, string> = {
  BEGINNER: "Iniciante (Recreativo)",
  INTERMEDIATE: "Intermediário",
  ADVANCED: "Avançado",
  COMPETITIVE: "Competitivo / Atlética Universitária",
};

export function CreateTeamForm({
  userId,
  defaultCity,
  defaultState,
  sports,
}: CreateTeamFormProps) {
  const router = useRouter();

  const initialUf = (BRAZILIAN_STATES as readonly string[]).includes(
    defaultState
  )
    ? (defaultState as (typeof BRAZILIAN_STATES)[number])
    : "GO";

  const [name, setName] = useState("");
  const [sportId, setSportId] = useState(sports[0]?.id ?? "");
  const [city, setCity] = useState(defaultCity);
  const [state, setState] =
    useState<(typeof BRAZILIAN_STATES)[number]>(initialUf);
  const [skillLevel, setSkillLevel] =
    useState<SkillLevelOption>("INTERMEDIATE");
  const [description, setDescription] = useState("");
  const [isUniversityAthletic, setIsUniversityAthletic] = useState(false);
  const [universityName, setUniversityName] = useState("");
  const [publishRecruitingPost, setPublishRecruitingPost] = useState(false);

  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>(
    {}
  );

  async function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setGlobalError(null);
    setIsUploadingLogo(true);

    try {
      const uploaded = await uploadPublicImage({
        bucket: "team-logos",
        folder: userId,
        file,
      });
      setLogoUrl(uploaded.publicUrl);
    } catch (error) {
      setGlobalError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar o escudo da equipe."
      );
    } finally {
      setIsUploadingLogo(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGlobalError(null);
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await createTeamAction({
        name,
        sportId,
        city,
        state,
        skillLevel,
        description: description.trim() || null,
        logoUrl,
        isUniversityAthletic,
        universityName: isUniversityAthletic
          ? universityName.trim() || null
          : null,
        publishRecruitingPost,
      });

      if (!result.success) {
        setGlobalError(result.error);
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        return;
      }

      router.push(`/teams/${result.data.id}`);
      router.refresh();
    } catch {
      setGlobalError("Erro inesperado ao criar equipe. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link
          href="/teams"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 text-muted-foreground"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Times</span>
        </Link>
      </div>

      <Card className="border-border/60 shadow-md">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
            <Shield className="h-4 w-4" />
            <span>Nova Equipe ou Atlética</span>
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">
            Criar Equipe Esportiva
          </CardTitle>
          <CardDescription>
            Você será definido automaticamente como Capitão da equipe e poderá
            convidar atletas, aceitar amistosos e realizar inscrições em
            campeonatos.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-5">
            {globalError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            {/* Upload de Escudo */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted text-xs font-bold text-muted-foreground">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt="Escudo da equipe"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>ESCUDO</span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="teamLogoUpload"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-medium shadow-xs hover:bg-accent"
                >
                  {isUploadingLogo ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Enviando escudo...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {logoUrl
                          ? "Alterar escudo da equipe"
                          : "Enviar escudo / brasão (opcional)"}
                      </span>
                    </>
                  )}
                </Label>
                <input
                  id="teamLogoUpload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleLogoChange}
                  disabled={isUploadingLogo || isSubmitting}
                  className="sr-only"
                />
                <p className="text-xs text-muted-foreground">
                  JPG, PNG ou WEBP até 2MB.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="teamName">Nome da Equipe / Atlética *</Label>
                <Input
                  id="teamName"
                  placeholder="Ex.: Atlética Predadores Futsal"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={3}
                  maxLength={80}
                  disabled={isSubmitting}
                />
                {fieldErrors.name && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.name[0]}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="teamSport">Modalidade Principal *</Label>
                <select
                  id="teamSport"
                  value={sportId}
                  onChange={(e) => setSportId(e.target.value)}
                  required
                  disabled={isSubmitting || sports.length === 0}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {sports.map((sport) => (
                    <option key={sport.id} value={sport.id}>
                      {sport.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.sportId && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.sportId[0]}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="teamCity">Cidade Sede *</Label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="teamCity"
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

              <div className="space-y-1.5">
                <Label htmlFor="teamState">Estado (UF) *</Label>
                <select
                  id="teamState"
                  value={state}
                  onChange={(e) =>
                    setState(e.target.value as (typeof BRAZILIAN_STATES)[number])
                  }
                  disabled={isSubmitting}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {BRAZILIAN_STATES.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="teamSkillLevel">Nível Competitivo *</Label>
              <select
                id="teamSkillLevel"
                value={skillLevel}
                onChange={(e) =>
                  setSkillLevel(e.target.value as SkillLevelOption)
                }
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {SKILL_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {SKILL_LEVEL_LABELS[lvl]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="teamDescription">
                Apresentação da Equipe (Opcional)
              </Label>
              <textarea
                id="teamDescription"
                rows={3}
                placeholder="Conte quando o time costuma jogar, estilo de jogo ou objetivo na temporada..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={400}
                disabled={isSubmitting}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            {/* Opção Atlética Universitária */}
            <div className="space-y-3 rounded-lg border bg-muted/30 p-3.5">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={isUniversityAthletic}
                  onChange={(e) => setIsUniversityAthletic(e.target.checked)}
                  disabled={isSubmitting}
                  className="mt-0.5 h-4 w-4 rounded border-input"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <GraduationCap className="h-4 w-4 text-primary" />
                    <span>Esta equipe é uma Atlética Universitária</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Identifica a equipe como associação atlética acadêmica para
                    jogos universitários e torneios intercursos.
                  </p>
                </div>
              </label>

              {isUniversityAthletic && (
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="universityName" className="text-xs">
                    Instituição de Ensino (Universidade / Faculdade)
                  </Label>
                  <Input
                    id="universityName"
                    placeholder="Ex.: UFG, PUC Goiás, UFT..."
                    value={universityName}
                    onChange={(e) => setUniversityName(e.target.value)}
                    maxLength={120}
                    disabled={isSubmitting}
                    className="h-8 bg-background text-xs"
                  />
                </div>
              )}
            </div>

            {/* Opção Publicar Anúncio de Recrutamento */}
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-3.5">
              <input
                type="checkbox"
                checked={publishRecruitingPost}
                onChange={(e) => setPublishRecruitingPost(e.target.checked)}
                disabled={isSubmitting}
                className="mt-0.5 h-4 w-4 rounded border-input"
              />
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Megaphone className="h-4 w-4 text-primary" />
                  <span>Publicar anúncio de recrutamento no Feed Local</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Divulga automaticamente a nova equipe na região para atrair
                  atletas interessados em integrar o elenco.
                </p>
              </div>
            </label>
          </CardContent>

          <CardFooter className="justify-end gap-2">
            <Link
              href="/teams"
              className={buttonVariants({ variant: "ghost" })}
            >
              Cancelar
            </Link>
            <Button
              type="submit"
              disabled={isSubmitting || isUploadingLogo || sports.length === 0}
              className="font-semibold"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Criando equipe...
                </>
              ) : (
                "Criar Equipe"
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}