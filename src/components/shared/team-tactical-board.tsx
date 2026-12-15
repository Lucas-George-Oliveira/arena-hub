"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Plus,
  Save,
  Sparkles,
  UserMinus,
  Users,
} from "lucide-react";
import { updateTeamLineupAction } from "@/actions/team.actions";
import {
  FifaPlayerCard,
  type FifaCardPlayerData,
} from "@/components/shared/fifa-player-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ScoringType } from "@/generated/prisma/enums";
import {
  getFormationsForSport,
  resolveActiveFormation,
} from "@/lib/sports/formations";
import { cn } from "@/lib/utils";

export interface TacticalLineupMember extends FifaCardPlayerData {
  isStarter: boolean;
  lineupSlot: number | null;
}

interface TeamTacticalBoardProps {
  teamId: string;
  teamName: string;
  teamLogoUrl: string | null;
  sportSlug: string;
  sportName: string;
  teamSizeMin: number;
  scoringType: ScoringType;
  initialFormation: string | null;
  members: TacticalLineupMember[];
  canManageLineup: boolean;
}

export function TeamTacticalBoard({
  teamId,
  teamName,
  teamLogoUrl,
  sportSlug,
  sportName,
  teamSizeMin,
  scoringType,
  initialFormation,
  members,
  canManageLineup,
}: TeamTacticalBoardProps) {
  const router = useRouter();

  const formations = useMemo(
    () =>
      getFormationsForSport({
        sportSlug,
        teamSizeMin,
        scoringType,
      }),
    [sportSlug, teamSizeMin, scoringType]
  );

  const defaultFormation = useMemo(
    () =>
      resolveActiveFormation({
        sportSlug,
        teamSizeMin,
        scoringType,
        formationCode: initialFormation,
      }).code,
    [sportSlug, teamSizeMin, scoringType, initialFormation]
  );

  const [selectedFormationCode, setSelectedFormationCode] =
    useState<string>(defaultFormation);

  // Separa comissão técnica (COACH) dos atletas elegíveis para a prancheta
  const coaches = useMemo(
    () => members.filter((m) => m.role === "COACH"),
    [members]
  );
  const athletes = useMemo(
    () => members.filter((m) => m.role !== "COACH"),
    [members]
  );

  // Mapa slotIndex -> memberId
  const [slotMap, setSlotMap] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    for (const m of athletes) {
      if (m.isStarter && typeof m.lineupSlot === "number") {
        initial[m.lineupSlot] = m.id;
      }
    }
    return initial;
  });

  const [activeSlotIndex, setActiveSlotIndex] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activeFormation = useMemo(
    () =>
      formations.find((f) => f.code === selectedFormationCode) ?? formations[0],
    [formations, selectedFormationCode]
  );

  const assignedMemberIds = new Set(Object.values(slotMap));
  const benchAthletes = athletes.filter((a) => !assignedMemberIds.has(a.id));

  const teamOverallAvg = useMemo(() => {
    const startersList = activeFormation.slots
      .map((s) => athletes.find((a) => a.id === slotMap[s.slotIndex]))
      .filter((a): a is TacticalLineupMember => Boolean(a));
    const pool = startersList.length > 0 ? startersList : athletes;
    if (pool.length === 0) return 60;
    return Math.round(
      pool.reduce((sum, a) => sum + a.overall, 0) / pool.length
    );
  }, [activeFormation.slots, athletes, slotMap]);

  function handleFormationChange(nextCode: string) {
    setSelectedFormationCode(nextCode);
    setActiveSlotIndex(null);
    setSuccessMessage(null);
    const nextDef =
      formations.find((f) => f.code === nextCode) ?? formations[0];
    setSlotMap((prev) => {
      const trimmed: Record<number, string> = {};
      for (const slot of nextDef.slots) {
        if (prev[slot.slotIndex]) {
          trimmed[slot.slotIndex] = prev[slot.slotIndex];
        }
      }
      return trimmed;
    });
  }

  function assignAthleteToSlot(slotIndex: number, memberId: string) {
    setSuccessMessage(null);
    setErrorMessage(null);
    setSlotMap((prev) => {
      const next: Record<number, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        const keyNum = Number(k);
        if (v !== memberId && keyNum !== slotIndex) {
          next[keyNum] = v;
        }
      }
      next[slotIndex] = memberId;
      return next;
    });
    setActiveSlotIndex(null);
  }

  function removeFromSlot(slotIndex: number) {
    setSuccessMessage(null);
    setSlotMap((prev) => {
      const next = { ...prev };
      delete next[slotIndex];
      return next;
    });
    setActiveSlotIndex(null);
  }

  function promoteBenchPlayer(memberId: string) {
    if (activeSlotIndex !== null) {
      assignAthleteToSlot(activeSlotIndex, memberId);
      return;
    }

    const freeSlot = activeFormation.slots.find((s) => !slotMap[s.slotIndex]);
    if (!freeSlot) {
      setErrorMessage(
        "Todos os slots titulares estão preenchidos. Selecione um slot no campo para substituir."
      );
      return;
    }
    assignAthleteToSlot(freeSlot.slotIndex, memberId);
  }

  function autoFillStarters() {
    setErrorMessage(null);
    setSuccessMessage(null);
    const sorted = [...athletes].sort((a, b) => b.overall - a.overall);
    const next: Record<number, string> = {};
    activeFormation.slots.forEach((slot, idx) => {
      const candidate = sorted[idx];
      if (candidate) {
        next[slot.slotIndex] = candidate.id;
      }
    });
    setSlotMap(next);
    setActiveSlotIndex(null);
  }

  async function handleSaveLineup() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSaving(true);
    try {
      const starters = activeFormation.slots
        .filter((s) => Boolean(slotMap[s.slotIndex]))
        .map((s) => ({
          memberId: slotMap[s.slotIndex],
          lineupSlot: s.slotIndex,
        }));

      const res = await updateTeamLineupAction({
        teamId,
        formation: activeFormation.code,
        starters,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }

      setSuccessMessage("Prancheta tática e escalação salvas com sucesso!");
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  const surfaceBackground =
    activeFormation.fieldType === "sand"
      ? "bg-gradient-to-b from-[#493A28] via-[#3A2E20] to-[#2A2118] border-[#8B6F47]/50"
      : activeFormation.fieldType === "court"
        ? "bg-gradient-to-b from-[#2A2246] via-[#211B38] to-[#19152B] border-[#7C66DC]/40"
        : "bg-gradient-to-b from-[#173A2A] via-[#133023] to-[#0E241A] border-emerald-500/35";

  const activeSlotDef = activeFormation.slots.find(
    (s) => s.slotIndex === activeSlotIndex
  );

  return (
    <div className="space-y-6">
      {/* Barra de Controle da Prancheta Tática */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">
                Prancheta Tática • {sportName}
              </CardTitle>
              <Badge variant="secondary" className="font-mono text-xs">
                OVR Médio: {teamOverallAvg}
              </Badge>
            </div>
            <CardDescription className="mt-1">
              {activeFormation.description}
              {canManageLineup
                ? " Clique em qualquer posição no campo para escalar ou trocar atletas."
                : " Visualização oficial dos titulares e banco de reservas."}
            </CardDescription>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              aria-label="Esquema tático"
              value={activeFormation.code}
              onChange={(e) => handleFormationChange(e.target.value)}
              disabled={!canManageLineup || isSaving}
              className="flex min-h-[44px] rounded-lg border border-border bg-input px-3 py-1.5 text-sm font-semibold text-foreground outline-none focus-visible:border-primary sm:min-h-[38px]"
            >
              {formations.map((f) => (
                <option key={f.code} value={f.code}>
                  {f.label}
                </option>
              ))}
            </select>

            {canManageLineup && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={autoFillStarters}
                  disabled={isSaving || athletes.length === 0}
                  className="min-h-[44px] gap-1.5 sm:min-h-[38px]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span>Auto-escalar</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveLineup}
                  disabled={isSaving}
                  className="min-h-[44px] gap-1.5 font-semibold sm:min-h-[38px]"
                >
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>Salvar Escalação</span>
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Campo / Quadra Tática */}
          <div
            className={cn(
              "relative mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border-2 shadow-inner",
              activeFormation.slots.length >= 9
                ? "aspect-[3/4] sm:aspect-[4/3] min-h-[460px]"
                : "aspect-[4/4.2] sm:aspect-[16/10] min-h-[380px]",
              surfaceBackground
            )}
          >
            {/* Marcações geométricas sutis de campo/quadra */}
            <div className="pointer-events-none absolute inset-4 rounded-xl border border-white/15">
              <div className="absolute inset-x-0 top-1/2 border-t border-white/15" />
              <div className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" />
              <div className="absolute left-1/2 top-0 h-14 w-40 -translate-x-1/2 border-x border-b border-white/15" />
              <div className="absolute bottom-0 left-1/2 h-14 w-40 -translate-x-1/2 border-x border-t border-white/15" />
            </div>

            {activeFormation.slots.map((slot) => {
              const assignedId = slotMap[slot.slotIndex];
              const assignedPlayer = athletes.find((a) => a.id === assignedId);
              const isSelected = activeSlotIndex === slot.slotIndex;

              return (
                <div
                  key={slot.slotIndex}
                  style={{
                    left: `${slot.xPercent}%`,
                    top: `${slot.yPercent}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                >
                  {assignedPlayer ? (
                    <FifaPlayerCard
                      variant="mini"
                      player={assignedPlayer}
                      slotRoleLabel={slot.roleLabel}
                      selected={isSelected}
                      onClick={
                        canManageLineup
                          ? () =>
                              setActiveSlotIndex((prev) =>
                                prev === slot.slotIndex ? null : slot.slotIndex
                              )
                          : undefined
                      }
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={!canManageLineup}
                      onClick={() =>
                        setActiveSlotIndex((prev) =>
                          prev === slot.slotIndex ? null : slot.slotIndex
                        )
                      }
                      className={cn(
                        "flex h-16 w-16 flex-col items-center justify-center rounded-xl border border-dashed border-white/35 bg-black/35 text-white/80 transition-all duration-200 hover:border-[#7C66DC] hover:bg-[#7C66DC]/25 sm:h-20 sm:w-20",
                        isSelected && "border-[#7C66DC] ring-2 ring-[#7C66DC]",
                        !canManageLineup && "cursor-default opacity-70"
                      )}
                    >
                      {canManageLineup && <Plus className="mb-0.5 h-4 w-4" />}
                      <span className="text-[11px] font-bold">
                        {slot.roleLabel}
                      </span>
                      <span className="text-[9px] opacity-70">Vazio</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Seletor rápido ao clicar em um slot */}
          {canManageLineup && activeSlotDef && (
            <div className="rounded-xl border border-primary/40 bg-secondary/40 p-4 animate-in fade-in slide-in-from-bottom-1 duration-200">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <ArrowUpDown className="h-4 w-4 text-primary" />
                  <span>
                    Escalar atleta para a posição {activeSlotDef.roleLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {slotMap[activeSlotDef.slotIndex] && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => removeFromSlot(activeSlotDef.slotIndex)}
                      className="h-8 gap-1 text-xs"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      Mover para o Banco
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setActiveSlotIndex(null)}
                    className="h-8 text-xs"
                  >
                    Fechar
                  </Button>
                </div>
              </div>

              {athletes.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Convide atletas para o elenco para poder escalá-los aqui.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {athletes.map((athlete) => {
                    const isCurrentInSlot =
                      slotMap[activeSlotDef.slotIndex] === athlete.id;
                    const isElsewhere =
                      !isCurrentInSlot && assignedMemberIds.has(athlete.id);
                    return (
                      <button
                        key={athlete.id}
                        type="button"
                        onClick={() =>
                          assignAthleteToSlot(
                            activeSlotDef.slotIndex,
                            athlete.id
                          )
                        }
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                          isCurrentInSlot
                            ? "border-primary bg-primary/15"
                            : "border-border bg-card hover:bg-secondary"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-foreground">
                            {athlete.fullName}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {athlete.position ?? "Sem posição"}{" "}
                            {isElsewhere ? "• Já escalado" : "• Banco"}
                          </p>
                        </div>
                        <Badge variant="secondary" className="font-mono">
                          OVR {athlete.overall}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Banco de Reservas (Cards FIFA Completos) */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">
                Banco de Reservas & Elenco ({benchAthletes.length} disponíveis no
                banco)
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-xs">
              {athletes.length - benchAthletes.length} titulares escalados
            </Badge>
          </div>
          <CardDescription>
            Cards FIFA gerados dinamicamente com base no histórico real da
            modalidade (Overall inicial 60).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {benchAthletes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Todos os atletas elegíveis do elenco já estão escalados como
              titulares no campo.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {benchAthletes.map((athlete) => (
                <FifaPlayerCard
                  key={athlete.id}
                  player={athlete}
                  teamLogoUrl={teamLogoUrl}
                  teamName={teamName}
                  footerAction={
                    canManageLineup ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => promoteBenchPlayer(athlete.id)}
                        className="w-full gap-1.5 text-xs font-semibold"
                      >
                        <Plus className="h-3.5 w-3.5 text-primary" />
                        <span>Promover a Titular</span>
                      </Button>
                    ) : undefined
                  }
                />
              ))}
            </div>
          )}

          {coaches.length > 0 && (
            <div className="mt-6 border-t border-border pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Comissão Técnica
              </p>
              <div className="flex flex-wrap gap-2">
                {coaches.map((coach) => (
                  <Badge key={coach.id} variant="secondary" className="py-1 text-xs">
                    Técnico: {coach.fullName} (@{coach.username})
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
