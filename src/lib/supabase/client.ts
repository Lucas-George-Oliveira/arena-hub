import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export type StorageBucket =
  | "avatars"
  | "team-logos"
  | "venue-photos"
  | "feed-posts"
  | "championship-banners"
  | "verification-docs"
  | "federation-docs"
  | "badges";

const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/webp",
] as const;

const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

let browserClient: SupabaseClient | undefined;

export function createSupabaseBrowserClient(): SupabaseClient {
  if (browserClient) {
    return browserClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "As variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY são obrigatórias."
    );
  }

  browserClient = createBrowserClient(supabaseUrl, supabaseAnonKey);
  return browserClient;
}

export async function uploadPublicImage(params: {
  bucket: StorageBucket;
  folder: string;
  file: File;
}): Promise<{ publicUrl: string; path: string }> {
  const { bucket, folder, file } = params;

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const isValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(
    file.type.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
  );
  const isValidExt = ALLOWED_EXTENSIONS.has(ext);

  if (!isValidMime && !isValidExt) {
    throw new Error(
      "Formato de arquivo inválido. Envie apenas imagens JPG, PNG ou WEBP."
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("A imagem excede o limite máximo de 5MB.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("bucket", bucket);
  formData.append("folder", folder);

  const response = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const payload = (await response.json()) as {
    publicUrl?: string;
    path?: string;
    error?: string;
  };

  if (!response.ok || !payload.publicUrl || !payload.path) {
    throw new Error(
      payload.error ?? "Não foi possível concluir o envio da imagem."
    );
  }

  return {
    publicUrl: payload.publicUrl,
    path: payload.path,
  };
}