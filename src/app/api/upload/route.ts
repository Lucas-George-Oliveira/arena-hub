import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

const ALLOWED_BUCKETS = new Set([
  "avatars",
  "team-logos",
  "venue-photos",
  "feed-posts",
  "championship-banners",
]);

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(request: Request) {
  try {
    const supabaseServer = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabaseServer.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sessão expirada. Faça login novamente para enviar imagens." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const bucket = String(formData.get("bucket") ?? "");
    const rawFolder = String(formData.get("folder") ?? user.id);

    if (!ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json(
        { error: "Destino de armazenamento inválido." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Nenhum arquivo de imagem foi enviado." },
        { status: 400 }
      );
    }

    const extension = ALLOWED_MIME_TYPES[file.type];
    if (!extension) {
      return NextResponse.json(
        { error: "Formato inválido. Envie apenas JPG, PNG ou WEBP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "A imagem excede o limite máximo de 5MB." },
        { status: 400 }
      );
    }

    const supabaseAdmin = createSupabaseAdminClient();

    // Garante que o bucket exista e esteja configurado como público
    const { data: existingBucket } = await supabaseAdmin.storage.getBucket(bucket);
    if (!existingBucket) {
      const { error: createBucketError } = await supabaseAdmin.storage.createBucket(
        bucket,
        {
          public: true,
          fileSizeLimit: MAX_FILE_SIZE_BYTES,
          allowedMimeTypes: Object.keys(ALLOWED_MIME_TYPES),
        }
      );

      if (createBucketError) {
        return NextResponse.json(
          { error: `Erro ao preparar repositório de mídia: ${createBucketError.message}` },
          { status: 500 }
        );
      }
    }

    const sanitizedFolder =
      rawFolder.replace(/[^a-zA-Z0-9-_]/g, "") || user.id;
    const uniqueId = crypto.randomUUID();
    const filePath = `${sanitizedFolder}/${uniqueId}.${extension}`;

    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = new Uint8Array(arrayBuffer);

    const { error: uploadError } = await supabaseAdmin.storage
      .from(bucket)
      .upload(filePath, fileBuffer, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `Falha ao salvar imagem: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from(bucket)
      .getPublicUrl(filePath);

    return NextResponse.json({
      publicUrl: publicUrlData.publicUrl,
      path: filePath,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro interno ao enviar imagem.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}