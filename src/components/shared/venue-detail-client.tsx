"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Wallet,
} from "lucide-react";
import {
  confirmMockPaymentAction,
  createBoostCampaignAction,
} from "@/actions/billing-boost.actions";
import {
  EntityReviewsSection,
  type EntityReviewItem,
} from "@/components/shared/entity-reviews-section";
import {
  VenueForm,
  type VenueAmenitiesState,
  type VenueSportOption,
} from "@/components/shared/venue-form";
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
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface VenueDetailSportItem {
  id: string;
  sportId: string;
  sportName: string;
  courtCount: number;
  surfaceType: string | null;
}

export interface VenueChampionshipSummary {
  id: string;
  name: string;
  status: string;
  startDate: string;
  sportName: string;
}

export interface VenueDetailData {
  id: string;
  name: string;
  description: string | null;
  address: string;
  neighborhood: string | null;
  city: string;
  state: string;
  zipCode: string | null;
  coverImageUrl: string | null;
  galleryUrls: string[];
  hourlyRateCents: number | null;
  phone: string | null;
  whatsapp: string | null;
  isVerified: boolean;
  isBoosted: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  amenities: Partial<VenueAmenitiesState> | null;
  owner: {
    id: string;
    fullName: string;
    username: string;
  };
  sports: VenueDetailSportItem[];
  championships: VenueChampionshipSummary[];
}

interface VenueDetailClientProps {
  venue: VenueDetailData;
  isOwner: boolean;
  currentUserId: string;
  allSports: VenueSportOption[];
  reviews?: EntityReviewItem[];
  myReview?: { rating: number; comment: string };
}

interface BoostCheckoutState {
  transactionId: string;
  grossAmountCents: number;
  pixCopyPaste: string | null;
}

const AMENITY_LABELS: Record<keyof VenueAmenitiesState, string> = {
  lighting: "Iluminação Noturna",
  lockerRoom: "Vestiários / Chuveiros",
  parking: "Estacionamento",
  bar: "Lanchonete / Bar",
  wifi: "Wi-Fi Gratuito",
  bleachers: "Arquibancada",
  equipmentRental: "Aluguel de Coletes/Bolas",
  accessible: "Acessibilidade",
};

function formatCurrencyBRL(cents: number | null): string {
  if (cents === null || cents <= 0) return "Sob consulta";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function VenueDetailClient({
  venue,
  isOwner,
  currentUserId,
  allSports,
  reviews = [],
  myReview,
}: VenueDetailClientProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);

  const [boostDays, setBoostDays] = useState<number>(7);
  const [boostPaymentMethod, setBoostPaymentMethod] = useState<
    "PIX" | "CREDIT_CARD"
  >("PIX");
  const [isCreatingBoost, setIsCreatingBoost] = useState(false);
  const [checkout, setCheckout] = useState<BoostCheckoutState | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activeAmenities = Object.entries(venue.amenities ?? {})
    .filter(([, value]) => Boolean(value))
    .map(
      ([key]) =>
        AMENITY_LABELS[key as keyof VenueAmenitiesState] ?? key
    );

  const whatsappDigits = venue.whatsapp?.replace(/\D/g, "") ?? "";
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/55${whatsappDigits}?text=${encodeURIComponent(
        `Olá! Vi a arena ${venue.name} no Arena Hub e gostaria de verificar horários disponíveis.`
      )}`
    : null;

  async function handleCreateBoost() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setCheckout(null);
    setIsCreatingBoost(true);

    try {
      const result = await createBoostCampaignAction({
        targetType: "VENUE",
        championshipId: null,
        venueId: venue.id,
        durationDays: Number(boostDays),
        paymentMethod: boostPaymentMethod,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      const raw = result.data as Record<string, unknown>;
      const tx =
        raw.transaction && typeof raw.transaction === "object"
          ? (raw.transaction as Record<string, unknown>)
          : null;

      if (tx && typeof tx.id === "string") {
        setCheckout({
          transactionId: tx.id,
          grossAmountCents:
            typeof tx.grossAmountCents === "number"
              ? tx.grossAmountCents
              : boostDays * 1990,
          pixCopyPaste:
            typeof tx.pixCopyPaste === "string" ? tx.pixCopyPaste : null,
        });
        setSuccessMessage(
          "Campanha criada! Conclua o pagamento abaixo para ativar o selo Destaque Local."
        );
      } else {
        setSuccessMessage("Impulsionamento ativado com sucesso!");
      }

      router.refresh();
    } finally {
      setIsCreatingBoost(false);
    }
  }

  async function handleConfirmMockPayment() {
    if (!checkout) return;
    setErrorMessage(null);
    setIsConfirmingPayment(true);

    try {
      const result = await confirmMockPaymentAction({
        transactionId: checkout.transactionId,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setCheckout(null);
      setSuccessMessage(
        "Pagamento confirmado! Sua arena agora está destacada no topo das buscas da cidade."
      );
      router.refresh();
    } finally {
      setIsConfirmingPayment(false);
    }
  }

  async function handleCopyPix(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      // Ignora erro de permissão de clipboard
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/venues"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 text-muted-foreground"
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar para Arenas</span>
        </Link>

        {isOwner && (
          <Button
            type="button"
            size="sm"
            variant={isEditing ? "secondary" : "outline"}
            onClick={() => setIsEditing((prev) => !prev)}
            className="gap-1.5 font-semibold"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>{isEditing ? "Cancelar Edição" : "Editar Arena"}</span>
          </Button>
        )}
      </div>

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

      {isEditing && isOwner ? (
        <VenueForm
          mode="edit"
          userId={currentUserId}
          defaultCity={venue.city}
          defaultState={venue.state}
          sports={allSports}
          initialData={{
            id: venue.id,
            name: venue.name,
            description: venue.description,
            address: venue.address,
            neighborhood: venue.neighborhood,
            city: venue.city,
            state: venue.state,
            zipCode: venue.zipCode,
            coverImageUrl: venue.coverImageUrl,
            galleryUrls: venue.galleryUrls,
            hourlyRateCents: venue.hourlyRateCents,
            phone: venue.phone,
            whatsapp: venue.whatsapp,
            amenities: venue.amenities,
            sports: venue.sports.map((s) => ({
              sportId: s.sportId,
              courtCount: s.courtCount,
              surfaceType: s.surfaceType ?? "",
            })),
          }}
          onSuccess={() => setIsEditing(false)}
        />
      ) : (
        <>
          {/* Cabeçalho Principal da Arena */}
          <Card className="overflow-hidden">
            {venue.coverImageUrl && (
              <div className="h-48 w-full overflow-hidden border-b bg-muted sm:h-64">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={venue.coverImageUrl}
                  alt={venue.name}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {venue.isVerified && (
                    <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Arena Verificada</span>
                    </Badge>
                  )}

                  {(venue.ratingCount ?? 0) > 0 && (
                    <Badge variant="secondary" className="gap-1">
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      <span>
                        {(venue.ratingAvg ?? 0).toFixed(1)} ({venue.ratingCount})
                      </span>
                    </Badge>
                  )}

                  {venue.isBoosted && (
                    <Badge className="gap-1 bg-amber-500 text-amber-950 hover:bg-amber-500">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Destaque Local</span>
                    </Badge>
                  )}

                  <Badge variant="outline">
                    {venue.city}/{venue.state}
                  </Badge>
                </div>

                <span className="text-xs text-muted-foreground">
                  Gestão:{" "}
                  <Link
                    href={`/profile/${venue.owner.id}`}
                    className="font-semibold text-foreground hover:underline"
                  >
                    {venue.owner.fullName}
                  </Link>
                </span>
              </div>

              <div>
                <CardTitle className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {venue.name}
                </CardTitle>
                {venue.description && (
                  <CardDescription className="mt-2 whitespace-pre-line text-sm">
                    {venue.description}
                  </CardDescription>
                )}
              </div>

              <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 text-xs sm:grid-cols-3">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-semibold text-foreground">Endereço</p>
                    <p className="text-muted-foreground">
                      {venue.address}
                      {venue.neighborhood ? ` — ${venue.neighborhood}` : ""}
                      <br />
                      {venue.city}/{venue.state}
                      {venue.zipCode ? ` • CEP ${venue.zipCode}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-semibold text-foreground">
                      Locação Média
                    </p>
                    <p className="text-sm font-bold text-foreground">
                      {formatCurrencyBRL(venue.hourlyRateCents)}
                      {venue.hourlyRateCents ? " / hora" : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-semibold text-foreground">Contato</p>
                    <p className="text-muted-foreground">
                      {venue.whatsapp ?? venue.phone ?? "Não informado"}
                    </p>
                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block font-semibold text-emerald-600 hover:underline"
                      >
                        Chamar no WhatsApp →
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </CardHeader>
          </Card>

          {/* Galeria de Fotos */}
          {venue.galleryUrls.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Galeria da Arena ({venue.galleryUrls.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {venue.galleryUrls.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="h-32 overflow-hidden rounded-lg border bg-muted"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`${venue.name} - foto ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Modalidades / Quadras e Comodidades */}
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base">
                    Quadras e Modalidades
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {venue.sports.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border bg-muted/20 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-foreground">
                        {item.sportName}
                      </p>
                      {item.surfaceType && (
                        <p className="text-muted-foreground">
                          Piso: {item.surfaceType}
                        </p>
                      )}
                    </div>
                    <Badge variant="secondary">
                      {item.courtCount}{" "}
                      {item.courtCount === 1 ? "quadra" : "quadras"}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Estrutura e Comodidades
                </CardTitle>
              </CardHeader>
              <CardContent>
                {activeAmenities.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Nenhuma comodidade detalhada pelo proprietário.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {activeAmenities.map((label) => (
                      <Badge key={label} variant="outline" className="text-xs">
                        {label}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Campeonatos Sediados nesta Arena */}
          {venue.championships.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base">
                    Campeonatos Sediados nesta Arena
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                {venue.championships.map((champ) => (
                  <Link
                    key={champ.id}
                    href={`/championships/${champ.id}`}
                    className="flex items-center justify-between rounded-lg border p-3 text-xs transition-colors hover:bg-accent/40"
                  >
                    <div>
                      <p className="font-bold text-foreground">{champ.name}</p>
                      <p className="text-muted-foreground">
                        {champ.sportName} • Início{" "}
                        {new Intl.DateTimeFormat("pt-BR").format(
                          new Date(champ.startDate)
                        )}
                      </p>
                    </div>
                    <Calendar className="h-4 w-4 shrink-0 text-primary" />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Painel de Impulsionamento (Boost) para o Dono da Arena */}
          {isOwner && (
            <Card className="border-amber-500/40">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-500" />
                  <CardTitle className="text-base">
                    Impulsionar Arena na Região (Boost Local)
                  </CardTitle>
                </div>
                <CardDescription>
                  Coloque <strong>{venue.name}</strong> no topo do diretório de
                  arenas de{" "}
                  <strong>
                    {venue.city}/{venue.state}
                  </strong>{" "}
                  para atrair reservas e organizadores de torneios.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="venueBoostDays">Duração da Campanha</Label>
                    <select
                      id="venueBoostDays"
                      value={boostDays}
                      onChange={(e) => setBoostDays(Number(e.target.value))}
                      disabled={isCreatingBoost}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    >
                      <option value={3}>3 dias (R$ 59,70)</option>
                      <option value={7}>7 dias (R$ 139,30)</option>
                      <option value={15}>15 dias (R$ 298,50)</option>
                      <option value={30}>30 dias (R$ 597,00)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="venueBoostMethod">Forma de Pagamento</Label>
                    <select
                      id="venueBoostMethod"
                      value={boostPaymentMethod}
                      onChange={(e) =>
                        setBoostPaymentMethod(
                          e.target.value as "PIX" | "CREDIT_CARD"
                        )
                      }
                      disabled={isCreatingBoost}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    >
                      <option value="PIX">Pix Instantâneo</option>
                      <option value="CREDIT_CARD">Cartão de Crédito</option>
                    </select>
                  </div>
                </div>

                {checkout && (
                  <div className="space-y-3 rounded-lg border border-amber-500/60 bg-amber-500/5 p-3.5 text-xs">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="flex items-center gap-1.5">
                        <CreditCard className="h-4 w-4 text-amber-600" />
                        <span>Pagamento Pendente</span>
                      </span>
                      <span>
                        {formatCurrencyBRL(checkout.grossAmountCents)}
                      </span>
                    </div>

                    {checkout.pixCopyPaste && (
                      <div className="flex items-center gap-2">
                        <Input
                          readOnly
                          value={checkout.pixCopyPaste}
                          className="h-8 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopyPix(checkout.pixCopyPaste!)}
                          className="h-8 shrink-0 gap-1"
                        >
                          {copiedPix ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copiar Pix</span>
                            </>
                          )}
                        </Button>
                      </div>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      disabled={isConfirmingPayment}
                      onClick={handleConfirmMockPayment}
                      className="gap-1.5 font-semibold"
                    >
                      {isConfirmingPayment ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>Confirmar Pagamento (Ambiente Teste)</span>
                    </Button>
                  </div>
                )}
              </CardContent>

              <CardFooter className="border-t pt-4">
                <Button
                  type="button"
                  disabled={isCreatingBoost}
                  onClick={handleCreateBoost}
                  className="gap-1.5 font-semibold"
                >
                  {isCreatingBoost ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>Contratar Destaque Local</span>
                </Button>
              </CardFooter>
            </Card>
          )}

          <EntityReviewsSection
            title="Avaliações e Nota da Arena"
            targetType="VENUE"
            targetVenueId={venue.id}
            ratingAvg={venue.ratingAvg ?? 0}
            ratingCount={venue.ratingCount ?? reviews.length}
            reviews={reviews}
            canReview={venue.owner.id !== currentUserId}
            initialMyRating={myReview?.rating}
            initialMyComment={myReview?.comment}
          />
        </>
      )}
    </div>
  );
}