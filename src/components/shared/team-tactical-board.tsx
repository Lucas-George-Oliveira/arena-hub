"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpDown,
  Award,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  LayoutGrid,
  Loader2,
  Maximize2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserMinus,
  Users,
} from "lucide-react";
import { updateTeamLineupAction } from "@/actions/team.actions";
import {
  AthleteRatingCard,
  type AthleteCardData,
} from "@/components/shared/athlete-rating-card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ScoringType } from "@/generated/prisma/enums";
import {
  getFormationsForSport,
  isDoublesOrIndividualSport,
  resolveActiveFormation,
} from "@/lib/sports/formations";
import { cn } from "@/lib/utils";

export interface TacticalLineupMember extends AthleteCardData {
  isStarter: boolean;
  lineupSlot: number | null;
  dominantSide: string | null;
  sportStats: {
    matchesPlayed: number;
    wins: number;
    draws: number;
    goalsOrPoints: number;
    assists: number;
    savesOrBlocks: number;
    mvpCount: number;
    titlesWon: number;
    ratingPoints: number;
  };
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

const ROLE_LABELS: Record<string, string> = {
  CAPTAIN: "Capitão",
  CO_CAPTAIN: "Sub-Capitão",
  COACH: "Técnico",
  MEMBER: "Atleta",
};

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
  const isDoublesSport = isDoublesOrIndividualSport(sportSlug, teamSizeMin);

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
  const [viewMode, setViewMode] = useState<"board" | "grid">(
    isDoublesSport ? "grid" : "board"
  );

  // Separa comissão técnica (COACH) dos atletas elegíveis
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

  // Tap-to-swap & Drag-and-Drop states
  const [selectedSwapMemberId, setSelectedSwapMemberId] = useState<
    string | null
  >(null);
  const [draggedMemberId, setDraggedMemberId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Slot drawer & Modal ampliado
  const [activeSlotIndex, setActiveSlotIndex] = useState<number | null>(null);
  const [inspectedAthlete, setInspectedAthlete] =
    useState<TacticalLineupMember | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activeFormation = useMemo(
    () =>
      formations.find((f) => f.code === selectedFormationCode) ?? formations[0],
    [formations, selectedFormationCode]
  );

  // Mapa inverso memberId -> slotIndex para renderizar titulares por chave estável (userId)
  const slotByMemberId = useMemo(() => {
    const map = new Map<string, number>();
    for (const slot of activeFormation.slots) {
      const mId = slotMap[slot.slotIndex];
      if (mId) {
        map.set(mId, slot.slotIndex);
      }
    }
    return map;
  }, [activeFormation.slots, slotMap]);

  const starterAthletes = useMemo(
    () =>
      athletes
        .filter((a) => slotByMemberId.has(a.id))
        .sort((a, b) => a.userId.localeCompare(b.userId)),
    [athletes, slotByMemberId]
  );

  const benchAthletes = useMemo(
    () => athletes.filter((a) => !slotByMemberId.has(a.id)),
    [athletes, slotByMemberId]
  );

  const teamOverallAvg = useMemo(() => {
    const pool = starterAthletes.length > 0 ? starterAthletes : athletes;
    if (pool.length === 0) return 60;
    return Math.round(
      pool.reduce((sum, a) => sum + a.overall, 0) / pool.length
    );
  }, [starterAthletes, athletes]);

  async function persistLineup(
    nextSlotMap: Record<number, string>,
    formationCode: string,
    feedbackLabel = "Escalação salva automaticamente!"
  ) {
    if (!canManageLineup) return;
    setErrorMessage(null);
    setIsSaving(true);
    try {
      const targetDef =
        formations.find((f) => f.code === formationCode) ?? formations[0];
      const starters = targetDef.slots
        .filter((s) => Boolean(nextSlotMap[s.slotIndex]))
        .map((s) => ({
          memberId: nextSlotMap[s.slotIndex],
          lineupSlot: s.slotIndex,
        }));

      const res = await updateTeamLineupAction({
        teamId,
        formation: formationCode,
        starters,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        return;
      }

      setSuccessMessage(feedbackLabel);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  function buildSwappedSlotMap(
    prev: Record<number, string>,
    sourceMemberId: string,
    target: { slotIndex?: number; memberId?: string }
  ): Record<number, string> {
    const next = { ...prev };

    const findSlotOf = (mId: string): number | null => {
      for (const [k, v] of Object.entries(next)) {
        if (v === mId) return Number(k);
      }
      return null;
    };

    const sourceSlot = findSlotOf(sourceMemberId);

    if (target.memberId) {
      if (target.memberId === sourceMemberId) return prev;
      const targetSlot = findSlotOf(target.memberId);

      if (sourceSlot !== null) delete next[sourceSlot];
      if (targetSlot !== null) delete next[targetSlot];

      if (targetSlot !== null) next[targetSlot] = sourceMemberId;
      if (sourceSlot !== null) next[sourceSlot] = target.memberId;
      return next;
    }

    if (typeof target.slotIndex === "number") {
      const displacedMember = next[target.slotIndex];
      if (sourceSlot !== null) delete next[sourceSlot];
      next[target.slotIndex] = sourceMemberId;
      if (displacedMember && sourceSlot !== null) {
        next[sourceSlot] = displacedMember;
      }
      return next;
    }

    return prev;
  }

  function handleFormationChange(nextCode: string) {
    setSelectedFormationCode(nextCode);
    setActiveSlotIndex(null);
    setSelectedSwapMemberId(null);
    setSuccessMessage(null);

    const nextDef =
      formations.find((f) => f.code === nextCode) ?? formations[0];
    const trimmed: Record<number, string> = {};
    for (const slot of nextDef.slots) {
      if (slotMap[slot.slotIndex]) {
        trimmed[slot.slotIndex] = slotMap[slot.slotIndex];
      }
    }
    setSlotMap(trimmed);
    void persistLineup(trimmed, nextCode, `Esquema alterado para ${nextDef.label}!`);
  }

  function handleSwapOrAssign(
    sourceMemberId: string,
    target: { slotIndex?: number; memberId?: string }
  ) {
    if (!canManageLineup) return;
    const nextMap = buildSwappedSlotMap(slotMap, sourceMemberId, target);
    setSlotMap(nextMap);
    setSelectedSwapMemberId(null);
    setDraggedMemberId(null);
    setDragOverTarget(null);
    setActiveSlotIndex(null);
    void persistLineup(nextMap, activeFormation.code);
  }

  function handleStarterCardClick(member: TacticalLineupMember) {
    if (!canManageLineup) {
      setInspectedAthlete(member);
      return;
    }

    if (!selectedSwapMemberId) {
      setSelectedSwapMemberId(member.id);
      const slotIdx = slotByMemberId.get(member.id) ?? null;
      setActiveSlotIndex(slotIdx);
      return;
    }

    if (selectedSwapMemberId === member.id) {
      setSelectedSwapMemberId(null);
      setActiveSlotIndex(null);
      return;
    }

    handleSwapOrAssign(selectedSwapMemberId, { memberId: member.id });
  }

  function handleEmptySlotClick(slotIndex: number) {
    if (!canManageLineup) return;

    if (selectedSwapMemberId) {
      handleSwapOrAssign(selectedSwapMemberId, { slotIndex });
      return;
    }

    setActiveSlotIndex((prev) => (prev === slotIndex ? null : slotIndex));
  }

  function removeFromSlot(slotIndex: number) {
    const next = { ...slotMap };
    delete next[slotIndex];
    setSlotMap(next);
    setActiveSlotIndex(null);
    setSelectedSwapMemberId(null);
    void persistLineup(next, activeFormation.code, "Atleta movido para o banco!");
  }

  function promoteBenchPlayer(memberId: string) {
    if (selectedSwapMemberId && selectedSwapMemberId !== memberId) {
      handleSwapOrAssign(selectedSwapMemberId, { memberId });
      return;
    }

    if (activeSlotIndex !== null) {
      handleSwapOrAssign(memberId, { slotIndex: activeSlotIndex });
      return;
    }

    const freeSlot = activeFormation.slots.find((s) => !slotMap[s.slotIndex]);
    if (!freeSlot) {
      setSelectedSwapMemberId(memberId);
      setErrorMessage(
        "Todos os slots titulares estão preenchidos. Toque em um titular no campo para trocar de lugar."
      );
      return;
    }

    handleSwapOrAssign(memberId, { slotIndex: freeSlot.slotIndex });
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
    setSelectedSwapMemberId(null);
    void persistLineup(next, activeFormation.code, "Melhores Overalls escalados!");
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

  const selectedSwapMember = selectedSwapMemberId
    ? athletes.find((a) => a.id === selectedSwapMemberId) ?? null
    : null;

  const primaryStatLabel =
    scoringType === "POINTS"
      ? "Pontos"
      : scoringType === "SETS"
        ? "Pontos / Sets"
        : "Gols";
  const assistStatLabel =
    scoringType === "POINTS" ? "Assistências / Visão" : "Assistências";
  const defenseStatLabel =
    scoringType === "POINTS" ? "Rebotes / Tocos" : "Defesas / Bloqueios";

  return (
    <div className="space-y-6">
      {/* Modo Direto em Cards para Duplas/Individuais OU Barra Tática */}
      {isDoublesSport || viewMode === "grid" ? (
        <Card>
          <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                <LayoutGrid className="h-5 w-5 shrink-0 text-primary" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg">
                    Cards dos Atletas • {sportName}
                  </CardTitle>
                  <Badge variant="secondary" className="font-mono text-xs">
                    OVR Médio: {teamOverallAvg}
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  {isDoublesSport
                    ? "Para modalidades em dupla ou individuais, todos os atletas são exibidos em grade direta. Clique em qualquer card para ampliar."
                    : "Visualização em grade completa do elenco. Clique em qualquer card para ampliar as estatísticas."}
                </CardDescription>
              </div>
            </div>

            {!isDoublesSport && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setViewMode("board")}
                  className="w-full gap-1.5 sm:w-auto"
                >
                  <ClipboardList className="h-4 w-4 shrink-0 text-primary" />
                  <span>Ver Prancheta Tática</span>
                </Button>
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-6">
            {athletes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Nenhum atleta ativo cadastrado nesta equipe ainda.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {athletes.map((athlete) => (
                  <AthleteRatingCard
                    key={athlete.userId}
                    player={athlete}
                    teamLogoUrl={teamLogoUrl}
                    teamName={teamName}
                    onClick={() => setInspectedAthlete(athlete)}
                    footerAction={
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setInspectedAthlete(athlete)}
                        className="w-full gap-1.5 text-xs font-semibold"
                      >
                        <Maximize2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>Ampliar Card</span>
                      </Button>
                    }
                  />
                ))}
              </div>
            )}

            {coaches.length > 0 && (
              <div className="border-t border-border pt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Comissão Técnica
                </p>
                <div className="flex flex-wrap gap-2">
                  {coaches.map((coach) => (
                    <Badge
                      key={coach.id}
                      variant="secondary"
                      className="py-1 text-xs"
                    >
                      Técnico: {coach.fullName} (@{coach.username})
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Barra de Controle da Prancheta Tática */}
          <Card>
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <ClipboardList className="h-5 w-5 shrink-0 text-primary" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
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
                      ? " Arraste os cards ou toque para selecionar e trocar de posição."
                      : " Toque em qualquer card para ampliar os atributos do atleta."}
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setViewMode("grid")}
                  className="min-h-[40px] gap-1.5 sm:min-h-[38px]"
                >
                  <LayoutGrid className="h-4 w-4 shrink-0" />
                  <span>Ver em Grade</span>
                </Button>

                <select
                  aria-label="Esquema tático"
                  value={activeFormation.code}
                  onChange={(e) => handleFormationChange(e.target.value)}
                  disabled={!canManageLineup || isSaving}
                  className="flex min-h-[40px] rounded-lg border border-border bg-input px-3 py-1.5 text-sm font-semibold text-foreground outline-none focus-visible:border-primary sm:min-h-[38px]"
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
                      className="min-h-[40px] flex-1 gap-1.5 sm:min-h-[38px] sm:flex-initial"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>Auto-escalar</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        void persistLineup(
                          slotMap,
                          activeFormation.code,
                          "Escalação tática salva com sucesso!"
                        )
                      }
                      disabled={isSaving}
                      className="min-h-[40px] flex-1 gap-1.5 font-semibold sm:min-h-[38px] sm:flex-initial"
                    >
                      {isSaving ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4 shrink-0" />
                      )}
                      <span>Salvar</span>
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
                  className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              {/* Banner de Seleção Tap-to-Swap */}
              {canManageLineup && selectedSwapMember && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2.5 text-xs animate-in fade-in duration-150">
                  <div className="flex items-center gap-2">
                    <ArrowUpDown className="h-4 w-4 shrink-0 text-primary" />
                    <span>
                      <strong>{selectedSwapMember.fullName}</strong> selecionado.
                      Toque em outra posição ou atleta para trocar de lugar.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setInspectedAthlete(selectedSwapMember)}
                      className="h-7 gap-1 text-[11px]"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Ampliar Card
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSelectedSwapMemberId(null);
                        setActiveSlotIndex(null);
                      }}
                      className="h-7 text-[11px]"
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}

              {/* Campo / Quadra Tática */}
              <div
                className={cn(
                  "relative mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border-2 shadow-inner",
                  activeFormation.slots.length >= 9
                    ? "aspect-[3/4] min-h-[460px] sm:aspect-[4/3]"
                    : "aspect-[4/4.2] min-h-[380px] sm:aspect-[16/10]",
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

                {/* Camada 1: Slots vazios clicáveis e alvos de Drop */}
                {activeFormation.slots.map((slot) => {
                  const hasPlayer = Boolean(slotMap[slot.slotIndex]);
                  const isSlotSelected = activeSlotIndex === slot.slotIndex;
                  const targetKey = `slot-${slot.slotIndex}`;
                  const isDragHover = dragOverTarget === targetKey;

                  if (hasPlayer) return null;

                  return (
                    <div
                      key={targetKey}
                      style={{
                        left: `${slot.xPercent}%`,
                        top: `${slot.yPercent}%`,
                      }}
                      onDragOver={(e) => {
                        if (!canManageLineup || !draggedMemberId) return;
                        e.preventDefault();
                        setDragOverTarget(targetKey);
                      }}
                      onDragLeave={() => {
                        if (dragOverTarget === targetKey) {
                          setDragOverTarget(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (!canManageLineup || !draggedMemberId) return;
                        handleSwapOrAssign(draggedMemberId, {
                          slotIndex: slot.slotIndex,
                        });
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                    >
                      <button
                        type="button"
                        disabled={!canManageLineup}
                        onClick={() => handleEmptySlotClick(slot.slotIndex)}
                        className={cn(
                          "flex h-16 w-16 flex-col items-center justify-center rounded-xl border border-dashed border-white/35 bg-black/35 text-white/80 transition-all duration-200 hover:border-[#7C66DC] hover:bg-[#7C66DC]/25 sm:h-20 sm:w-20",
                          (isSlotSelected || isDragHover) &&
                            "scale-105 border-[#7C66DC] bg-[#7C66DC]/25 ring-2 ring-[#7C66DC]",
                          !canManageLineup && "cursor-default opacity-70"
                        )}
                      >
                        {canManageLineup && (
                          <Plus className="mb-0.5 h-4 w-4 shrink-0" />
                        )}
                        <span className="text-[11px] font-bold">
                          {slot.roleLabel}
                        </span>
                        <span className="text-[9px] opacity-70">
                          {selectedSwapMemberId ? "Mover" : "Vazio"}
                        </span>
                      </button>
                    </div>
                  );
                })}

                {/* Camada 2: Titulares com key={athlete.userId} para transição suave */}
                {starterAthletes.map((athlete) => {
                  const slotIndex = slotByMemberId.get(athlete.id);
                  const slot = activeFormation.slots.find(
                    (s) => s.slotIndex === slotIndex
                  );
                  if (!slot) return null;

                  const isSelected = selectedSwapMemberId === athlete.id;
                  const targetKey = `member-${athlete.id}`;
                  const isDragHover = dragOverTarget === targetKey;

                  return (
                    <div
                      key={athlete.userId}
                      draggable={canManageLineup}
                      onDragStart={(e) => {
                        if (!canManageLineup) return;
                        setDraggedMemberId(athlete.id);
                        setSelectedSwapMemberId(null);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", athlete.id);
                      }}
                      onDragEnd={() => {
                        setDraggedMemberId(null);
                        setDragOverTarget(null);
                      }}
                      onDragOver={(e) => {
                        if (
                          !canManageLineup ||
                          !draggedMemberId ||
                          draggedMemberId === athlete.id
                        ) {
                          return;
                        }
                        e.preventDefault();
                        setDragOverTarget(targetKey);
                      }}
                      onDragLeave={() => {
                        if (dragOverTarget === targetKey) {
                          setDragOverTarget(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (
                          !canManageLineup ||
                          !draggedMemberId ||
                          draggedMemberId === athlete.id
                        ) {
                          return;
                        }
                        handleSwapOrAssign(draggedMemberId, {
                          memberId: athlete.id,
                        });
                      }}
                      style={{
                        left: `${slot.xPercent}%`,
                        top: `${slot.yPercent}%`,
                      }}
                      className={cn(
                        "absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-all duration-500 ease-in-out motion-reduce:transition-none",
                        draggedMemberId === athlete.id && "opacity-60",
                        isDragHover && "scale-105"
                      )}
                    >
                      <AthleteRatingCard
                        variant="mini"
                        player={athlete}
                        slotRoleLabel={slot.roleLabel}
                        selected={isSelected || isDragHover}
                        onClick={() => handleStarterCardClick(athlete)}
                        onInspect={() => setInspectedAthlete(athlete)}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Seletor rápido ao clicar em um slot */}
              {canManageLineup && activeSlotDef && (
                <div className="rounded-xl border border-primary/40 bg-secondary/40 p-4 animate-in fade-in slide-in-from-bottom-1 duration-200">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <ArrowUpDown className="h-4 w-4 shrink-0 text-primary" />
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
                          <UserMinus className="h-3.5 w-3.5 shrink-0" />
                          Mover para o Banco
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setActiveSlotIndex(null);
                          setSelectedSwapMemberId(null);
                        }}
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
                          !isCurrentInSlot && slotByMemberId.has(athlete.id);
                        return (
                          <button
                            key={athlete.id}
                            type="button"
                            onClick={() =>
                              handleSwapOrAssign(athlete.id, {
                                slotIndex: activeSlotDef.slotIndex,
                              })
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

          {/* Banco de Reservas (Cards de Atleta Completos) */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 shrink-0 text-primary" />
                  <CardTitle className="text-lg">
                    Banco de Reservas & Elenco ({benchAthletes.length} no banco)
                  </CardTitle>
                </div>
                <Badge variant="outline" className="text-xs">
                  {starterAthletes.length} titulares escalados
                </Badge>
              </div>
              <CardDescription>
                Cards de atleta gerados dinamicamente com base no histórico real
                da modalidade (Overall inicial 60). Arraste para o campo ou
                clique para ampliar.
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
                    <div
                      key={athlete.userId}
                      draggable={canManageLineup}
                      onDragStart={(e) => {
                        if (!canManageLineup) return;
                        setDraggedMemberId(athlete.id);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", athlete.id);
                      }}
                      onDragEnd={() => {
                        setDraggedMemberId(null);
                        setDragOverTarget(null);
                      }}
                      onDragOver={(e) => {
                        if (
                          !canManageLineup ||
                          !draggedMemberId ||
                          draggedMemberId === athlete.id
                        ) {
                          return;
                        }
                        e.preventDefault();
                        setDragOverTarget(`bench-${athlete.id}`);
                      }}
                      onDragLeave={() => {
                        if (dragOverTarget === `bench-${athlete.id}`) {
                          setDragOverTarget(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (
                          !canManageLineup ||
                          !draggedMemberId ||
                          draggedMemberId === athlete.id
                        ) {
                          return;
                        }
                        handleSwapOrAssign(draggedMemberId, {
                          memberId: athlete.id,
                        });
                      }}
                    >
                      <AthleteRatingCard
                        player={athlete}
                        teamLogoUrl={teamLogoUrl}
                        teamName={teamName}
                        selected={
                          selectedSwapMemberId === athlete.id ||
                          dragOverTarget === `bench-${athlete.id}`
                        }
                        onClick={() => setInspectedAthlete(athlete)}
                        footerAction={
                          <div className="flex items-center gap-2">
                            {canManageLineup && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => promoteBenchPlayer(athlete.id)}
                                className="flex-1 gap-1 text-xs font-semibold"
                              >
                                <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-primary" />
                                <span>
                                  {selectedSwapMemberId
                                    ? "Trocar Lugar"
                                    : "Escalar"}
                                </span>
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setInspectedAthlete(athlete)}
                              className={cn(
                                "gap-1 text-xs",
                                !canManageLineup && "w-full"
                              )}
                            >
                              <Maximize2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Ampliar</span>
                            </Button>
                          </div>
                        }
                      />
                    </div>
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
                      <Badge
                        key={coach.id}
                        variant="secondary"
                        className="py-1 text-xs"
                      >
                        Técnico: {coach.fullName} (@{coach.username})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Modal de Card Ampliado */}
      <Dialog
        open={Boolean(inspectedAthlete)}
        onOpenChange={(open) => {
          if (!open) setInspectedAthlete(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          {inspectedAthlete && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span>{inspectedAthlete.fullName}</span>
                  <Badge variant="secondary" className="text-xs">
                    {ROLE_LABELS[inspectedAthlete.role] ??
                      inspectedAthlete.role}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  @{inspectedAthlete.username} • {teamName} ({sportName})
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-5 pt-2 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <AthleteRatingCard
                    variant="large"
                    player={inspectedAthlete}
                    teamLogoUrl={teamLogoUrl}
                    teamName={teamName}
                  />
                </div>

                <div className="flex flex-col justify-between space-y-4 sm:col-span-6">
                  <div className="space-y-3">
                    <div className="rounded-xl border border-border bg-secondary/40 p-3.5 text-xs">
                      <p className="mb-2 font-bold uppercase tracking-wider text-muted-foreground">
                        Ficha Técnica na Equipe
                      </p>
                      <dl className="space-y-1.5">
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">Posição:</dt>
                          <dd className="font-semibold">
                            {inspectedAthlete.position ?? "Não informada"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">
                            Lado Dominante:
                          </dt>
                          <dd className="font-semibold">
                            {inspectedAthlete.dominantSide ?? "Não informado"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">Camisa:</dt>
                          <dd className="font-mono font-semibold">
                            {inspectedAthlete.jerseyNumber !== null
                              ? `#${inspectedAthlete.jerseyNumber}`
                              : "—"}
                          </dd>
                        </div>
                        {inspectedAthlete.isFederated && (
                          <div className="flex justify-between gap-2 text-primary">
                            <dt className="flex items-center gap-1">
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                              Federação:
                            </dt>
                            <dd className="font-semibold">
                              {inspectedAthlete.federationName ?? "Verificado"}
                              {inspectedAthlete.federationCode
                                ? ` (${inspectedAthlete.federationCode})`
                                : ""}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="rounded-xl border border-border bg-secondary/40 p-3.5 text-xs">
                      <p className="mb-2.5 flex items-center gap-1.5 font-bold uppercase tracking-wider text-muted-foreground">
                        <Trophy className="h-3.5 w-3.5 shrink-0 text-primary" />
                        Desempenho em {sportName}
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-lg border border-border bg-background/60 p-2">
                          <p className="text-[11px] text-muted-foreground">
                            Partidas
                          </p>
                          <p className="font-mono text-base font-extrabold">
                            {inspectedAthlete.sportStats.matchesPlayed}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-background/60 p-2">
                          <p className="text-[11px] text-muted-foreground">
                            Vitórias
                          </p>
                          <p className="font-mono text-base font-extrabold">
                            {inspectedAthlete.sportStats.wins}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-background/60 p-2">
                          <p className="text-[11px] text-muted-foreground">
                            {primaryStatLabel}
                          </p>
                          <p className="font-mono text-base font-extrabold">
                            {inspectedAthlete.sportStats.goalsOrPoints}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-background/60 p-2">
                          <p className="text-[11px] text-muted-foreground">
                            {assistStatLabel}
                          </p>
                          <p className="font-mono text-base font-extrabold">
                            {inspectedAthlete.sportStats.assists}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-background/60 p-2">
                          <p className="text-[11px] text-muted-foreground">
                            {defenseStatLabel}
                          </p>
                          <p className="font-mono text-base font-extrabold">
                            {inspectedAthlete.sportStats.savesOrBlocks}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-background/60 p-2">
                          <p className="text-[11px] text-muted-foreground">
                            MVPs / Títulos
                          </p>
                          <p className="flex items-center gap-1 font-mono text-base font-extrabold">
                            <Award className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            {inspectedAthlete.sportStats.mvpCount} /{" "}
                            {inspectedAthlete.sportStats.titlesWon}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/profile/${inspectedAthlete.userId}`}
                    className={buttonVariants({
                      variant: "default",
                      className: "w-full gap-2 font-semibold",
                    })}
                  >
                    <span>Ver Perfil Completo do Atleta</span>
                    <ExternalLink className="h-4 w-4 shrink-0" />
                  </Link>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
