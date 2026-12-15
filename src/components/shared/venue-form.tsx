"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ImagePlus,
  Images,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createVenueAction, updateVenueAction } from "@/actions/venue.actions";
import { LocationSelect } from "@/components/shared/location-select";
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
import { BRAZILIAN_STATES } from "@/validations/profile.schema";

export interface VenueSportOption {
  id: string;
  name: string;
}

export interface VenueSportRow {
  sportId: string;
  courtCount: number;
  surfaceType: string;
}

export type VenueAmenitiesState = {
  parking: boolean;
  lockerRoom: boolean;
  lighting: boolean;
  bar: boolean;
  wifi: boolean;
  bleachers: boolean;
  equipmentRental: boolean;
  accessible: boolean;
}

export interface VenueFormInitialData {
  id: string;
  name: string;
  description: string | null;
  address: string;
  neighborhood: string | null;
  city: string;
  state: string;
  zipCode: string | null;
  coverImageUrl: string | null;
  galleryUrls?: string[];
  hourlyRateCents: number | null;
  phone: string | null;
  whatsapp: string | null;
  amenities: Partial<VenueAmenitiesState> | null;
  sports: VenueSportRow[];
}

interface VenueFormProps {
  mode: "create" | "edit";
  userId: string;
  defaultCity: string;
  defaultState: string;
  sports: VenueSportOption[];
  initialData?: VenueFormInitialData;
  onSuccess?: () => void;
}

const AMENITY_OPTIONS: Array<{
  key: keyof VenueAmenitiesState;
  label: string;
}> = [
  { key: "lighting", label: "Iluminação Noturna" },
  { key: "lockerRoom", label: "Vestiários / Chuveiros" },
  { key: "parking", label: "Estacionamento" },
  { key: "bar", label: "Lanchonete / Bar" },
  { key: "wifi", label: "Wi-Fi Gratuito" },
  { key: "bleachers", label: "Arquibancada" },
  { key: "equipmentRental", label: "Aluguel de Coletes/Bolas" },
  { key: "accessible", label: "Acessibilidade" },
];

export function VenueForm({
  mode,
  userId,
  defaultCity,
  defaultState,
  sports,
  initialData,
  onSuccess,
}: VenueFormProps) {
  const router = useRouter();

  const [name, setName] = useState(initialData?.name ?? "");
  const [description, setDescription] = useState(
    initialData?.description ?? ""
  );
  const [address, setAddress] = useState(initialData?.address ?? "");
  const [neighborhood, setNeighborhood] = useState(
    initialData?.neighborhood ?? ""
  );
  const [city, setCity] = useState(initialData?.city ?? defaultCity);
  const [state, setState] = useState(initialData?.state ?? defaultState);
  const [zipCode, setZipCode] = useState(initialData?.zipCode ?? "");
  const [hourlyRateReais, setHourlyRateReais] = useState(
    typeof initialData?.hourlyRateCents === "number"
      ? (initialData.hourlyRateCents / 100).toFixed(2)
      : ""
  );
  const [phone, setPhone] = useState(initialData?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(initialData?.whatsapp ?? "");
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(
    initialData?.coverImageUrl ?? null
  );
  const [galleryUrls, setGalleryUrls] = useState<string[]>(
    initialData?.galleryUrls ?? []
  );
  const [publishAnnouncementPost, setPublishAnnouncementPost] = useState(true);

  const [amenities, setAmenities] = useState<VenueAmenitiesState>({
    parking: Boolean(initialData?.amenities?.parking),
    lockerRoom: Boolean(initialData?.amenities?.lockerRoom),
    lighting: Boolean(initialData?.amenities?.lighting),
    bar: Boolean(initialData?.amenities?.bar),
    wifi: Boolean(initialData?.amenities?.wifi),
    bleachers: Boolean(initialData?.amenities?.bleachers),
    equipmentRental: Boolean(initialData?.amenities?.equipmentRental),
    accessible: Boolean(initialData?.amenities?.accessible),
  });

  const [venueSports, setVenueSports] = useState<VenueSportRow[]>(
    initialData?.sports && initialData.sports.length > 0
      ? initialData.sports
      : [
          {
            sportId: sports[0]?.id ?? "",
            courtCount: 1,
            surfaceType: "",
          },
        ]
  );

  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function toggleAmenity(key: keyof VenueAmenitiesState) {
    setAmenities((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function handleAddSportRow() {
    const unusedSport =
      sports.find((s) => !venueSports.some((vs) => vs.sportId === s.id)) ??
      sports[0];

    if (!unusedSport) return;

    setVenueSports((prev) => [
      ...prev,
      {
        sportId: unusedSport.id,
        courtCount: 1,
        surfaceType: "",
      },
    ]);
  }

  function handleRemoveSportRow(index: number) {
    if (venueSports.length <= 1) return;
    setVenueSports((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleUpdateSportRow(
    index: number,
    patch: Partial<VenueSportRow>
  ) {
    setVenueSports((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  }

  async function handleUploadCover(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setIsUploadingCover(true);

    try {
      const uploaded = await uploadPublicImage({
        bucket: "venue-photos",
        folder: `venues/${userId}`,
        file,
      });
      setCoverImageUrl(uploaded.publicUrl);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a foto de capa da arena."
      );
    } finally {
      setIsUploadingCover(false);
    }
  }

  async function handleUploadGallery(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 8 - galleryUrls.length);
    if (remainingSlots === 0) {
      setErrorMessage("Limite máximo de 8 fotos na galeria atingido.");
      return;
    }

    const selectedFiles = files.slice(0, remainingSlots);
    setErrorMessage(null);
    setIsUploadingGallery(true);

    try {
      const uploadedUrls: string[] = [];
      for (const file of selectedFiles) {
        const uploaded = await uploadPublicImage({
          bucket: "venue-photos",
          folder: `venues/${userId}/gallery`,
          file,
        });
        uploadedUrls.push(uploaded.publicUrl);
      }
      setGalleryUrls((prev) => [...prev, ...uploadedUrls].slice(0, 8));
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar uma ou mais fotos da galeria."
      );
    } finally {
      setIsUploadingGallery(false);
      event.target.value = "";
    }
  }

  function handleRemoveGalleryImage(urlToRemove: string) {
    setGalleryUrls((prev) => prev.filter((url) => url !== urlToRemove));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const parsedHourly = hourlyRateReais.trim()
        ? Math.round(Number(hourlyRateReais.replace(",", ".")) * 100)
        : null;

      if (parsedHourly !== null && Number.isNaN(parsedHourly)) {
        setErrorMessage("Informe um valor por hora válido (ex.: 120.00).");
        return;
      }

      const normalizedSports = venueSports.map((item) => ({
        sportId: item.sportId,
        courtCount: Math.max(1, Number(item.courtCount) || 1),
        surfaceType: item.surfaceType.trim() || null,
      }));

      if (mode === "create") {
        const result = await createVenueAction({
          name,
          description: description.trim() || null,
          address,
          neighborhood: neighborhood.trim() || null,
          city,
          state: state as (typeof BRAZILIAN_STATES)[number],
          zipCode: zipCode.trim() || null,
          coverImageUrl,
          galleryUrls,
          amenities,
          hourlyRateCents: parsedHourly,
          phone: phone.trim() || null,
          whatsapp: whatsapp.trim() || null,
          sports: normalizedSports,
          publishAnnouncementPost,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        router.push(`/venues/${result.data.id}`);
        router.refresh();
        return;
      }

      if (!initialData?.id) {
        setErrorMessage("ID da arena não encontrado para atualização.");
        return;
      }

      const result = await updateVenueAction({
        venueId: initialData.id,
        name,
        description: description.trim() || null,
        address,
        neighborhood: neighborhood.trim() || null,
        city,
        state: state as (typeof BRAZILIAN_STATES)[number],
        zipCode: zipCode.trim() || null,
        coverImageUrl,
        galleryUrls,
        amenities,
        hourlyRateCents: parsedHourly,
        phone: phone.trim() || null,
        whatsapp: whatsapp.trim() || null,
        sports: normalizedSports,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setSuccessMessage("Dados da arena atualizados com sucesso!");
      router.refresh();
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <form onSubmit={handleSubmit}>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            <CardTitle className="text-xl">
              {mode === "create"
                ? "Cadastrar Nova Arena / Complexo Esportivo"
                : "Editar Informações da Arena"}
            </CardTitle>
          </div>
          <CardDescription>
            Preencha o endereço, estrutura e modalidades atendidas para que
            atletas e organizadores encontrem seu espaço.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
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

          {/* Dados Principais */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="venueName">Nome da Arena / Quadra *</Label>
              <Input
                id="venueName"
                placeholder="Ex.: Arena Gol de Placa Society"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={3}
                maxLength={120}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="venueDescription">Descrição e Diferenciais</Label>
              <textarea
                id="venueDescription"
                rows={3}
                placeholder="Descreva tamanho das quadras, qualidade do gramado/piso, espaço para confraternização..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                disabled={isSubmitting}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          </div>

          {/* Localização */}
          <div className="grid gap-4 sm:grid-cols-6">
            <div className="space-y-1.5 sm:col-span-4">
              <Label htmlFor="venueAddress">Endereço Completo *</Label>
              <Input
                id="venueAddress"
                placeholder="Ex.: Av. Teotônio Segurado, Quadra 402 Sul, Lote 10"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                minLength={5}
                maxLength={200}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="venueNeighborhood">Bairro / Setor</Label>
              <Input
                id="venueNeighborhood"
                placeholder="Ex.: Plano Diretor Sul"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                maxLength={80}
                disabled={isSubmitting}
              />
            </div>

            <div className="sm:col-span-4">
              <LocationSelect
                stateValue={state}
                cityValue={city}
                onStateChange={setState}
                onCityChange={setCity}
                stateLabel="Estado (UF) *"
                cityLabel="Município (IBGE) *"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="venueZipCode">CEP</Label>
              <Input
                id="venueZipCode"
                placeholder="77000-000"
                value={zipCode}
                onChange={(e) => setZipCode(e.target.value)}
                maxLength={12}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Valores e Contato */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="venueHourlyRate">
                Valor Médio / Hora (R$)
              </Label>
              <Input
                id="venueHourlyRate"
                type="number"
                step="0.01"
                min="0"
                placeholder="Ex.: 140.00"
                value={hourlyRateReais}
                onChange={(e) => setHourlyRateReais(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="venueWhatsapp">WhatsApp para Reservas</Label>
              <Input
                id="venueWhatsapp"
                placeholder="(63) 99999-0000"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                maxLength={25}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="venuePhone">Telefone Fixo / Secundário</Label>
              <Input
                id="venuePhone"
                placeholder="(63) 3215-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={25}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Foto de Capa */}
          <div className="space-y-2">
            <Label>Foto de Capa da Arena</Label>
            <div className="flex flex-wrap items-center gap-3">
              <Label
                htmlFor="venueCoverUpload"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3.5 py-2 text-xs font-semibold hover:bg-accent"
              >
                {isUploadingCover ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Enviando foto...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4" />
                    <span>
                      {coverImageUrl ? "Alterar Foto" : "Enviar Foto de Capa"}
                    </span>
                  </>
                )}
              </Label>
              <input
                id="venueCoverUpload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUploadCover}
                disabled={isUploadingCover || isSubmitting}
                className="sr-only"
              />

              {coverImageUrl && (
                <button
                  type="button"
                  onClick={() => setCoverImageUrl(null)}
                  className="text-xs text-destructive hover:underline"
                >
                  Remover foto
                </button>
              )}
            </div>

            {coverImageUrl && (
              <div className="mt-2 h-40 w-full overflow-hidden rounded-lg border bg-muted sm:w-80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverImageUrl}
                  alt="Prévia da capa da arena"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Galeria de Fotos */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label>Galeria de Fotos da Arena (Opcional • até 8)</Label>
                <p className="text-xs text-muted-foreground">
                  Mostre as quadras, vestiários, estacionamento e área de
                  convivência.
                </p>
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                {galleryUrls.length}/8 fotos
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Label
                htmlFor="venueGalleryUpload"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3.5 py-2 text-xs font-semibold hover:bg-accent"
              >
                {isUploadingGallery ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Enviando fotos...</span>
                  </>
                ) : (
                  <>
                    <Images className="h-4 w-4" />
                    <span>Adicionar Fotos à Galeria</span>
                  </>
                )}
              </Label>
              <input
                id="venueGalleryUpload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleUploadGallery}
                disabled={
                  isUploadingGallery ||
                  isSubmitting ||
                  galleryUrls.length >= 8
                }
                className="sr-only"
              />
            </div>

            {galleryUrls.length > 0 && (
              <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
                {galleryUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="group relative h-28 overflow-hidden rounded-lg border bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Foto ${idx + 1} da galeria`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveGalleryImage(url)}
                      disabled={isSubmitting}
                      title="Remover foto da galeria"
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1 text-white transition hover:bg-destructive"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Modalidades e Quadras */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label>Modalidades e Quadras Disponíveis *</Label>
                <p className="text-xs text-muted-foreground">
                  Informe cada esporte praticado no local, quantidade de quadras
                  e tipo de piso.
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddSportRow}
                disabled={isSubmitting || venueSports.length >= sports.length}
                className="gap-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar Modalidade</span>
              </Button>
            </div>

            <div className="space-y-2.5">
              {venueSports.map((row, index) => (
                <div
                  key={`${row.sportId}-${index}`}
                  className="grid items-end gap-2.5 rounded-lg border bg-muted/20 p-3 sm:grid-cols-12"
                >
                  <div className="space-y-1 sm:col-span-5">
                    <Label className="text-xs">Modalidade</Label>
                    <select
                      value={row.sportId}
                      onChange={(e) =>
                        handleUpdateSportRow(index, { sportId: e.target.value })
                      }
                      disabled={isSubmitting}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-sm"
                    >
                      {sports.map((sport) => (
                        <option key={sport.id} value={sport.id}>
                          {sport.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Quadras</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={row.courtCount}
                      onChange={(e) =>
                        handleUpdateSportRow(index, {
                          courtCount: Number(e.target.value),
                        })
                      }
                      disabled={isSubmitting}
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-4">
                    <Label className="text-xs">Tipo de Piso (Opcional)</Label>
                    <Input
                      placeholder="Ex.: Grama Sintética, Areia, Taco"
                      value={row.surfaceType}
                      onChange={(e) =>
                        handleUpdateSportRow(index, {
                          surfaceType: e.target.value,
                        })
                      }
                      maxLength={80}
                      disabled={isSubmitting}
                    />
                  </div>

                  <div className="flex justify-end sm:col-span-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => handleRemoveSportRow(index)}
                      disabled={isSubmitting || venueSports.length <= 1}
                      title="Remover modalidade"
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Comodidades */}
          <div className="space-y-2.5">
            <Label>Estrutura e Comodidades</Label>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {AMENITY_OPTIONS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border bg-background p-2.5 text-xs font-medium hover:bg-accent/40"
                >
                  <input
                    type="checkbox"
                    checked={amenities[item.key]}
                    onChange={() => toggleAmenity(item.key)}
                    disabled={isSubmitting}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {mode === "create" && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs font-medium">
              <input
                type="checkbox"
                checked={publishAnnouncementPost}
                onChange={(e) => setPublishAnnouncementPost(e.target.checked)}
                disabled={isSubmitting}
              />
              <span>
                Publicar anúncio automático da inauguração/cadastro da arena no
                feed esportivo de {city}/{state}
              </span>
            </label>
          )}
        </CardContent>

        <CardFooter className="justify-end gap-2 border-t pt-4">
          <Button
            type="submit"
            disabled={isSubmitting || isUploadingCover || isUploadingGallery}
            className="font-semibold"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span>Salvando...</span>
              </>
            ) : mode === "create" ? (
              "Cadastrar Arena"
            ) : (
              "Salvar Alterações"
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}