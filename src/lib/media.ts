import { supabase } from "@/lib/supabase";
import { resizeImage, type ResizeMode } from "@/lib/image";

export const MEDIA_BUCKET = "restaurant-media";

/** Caminho dentro do bucket a partir da URL pública (null se não for deste bucket). */
export function mediaPath(url?: string | null) {
  const marker = `/object/public/${MEDIA_BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length).split("?")[0]) : null;
}

/**
 * Redimensiona (máx. 800 px) e envia para <restaurantId>/<folder>/<prefixo>-<horário>.<ext>.
 * Devolve a URL pública.
 */
export async function uploadMedia(file: File, restaurantId: string, folder: string, prefix: string, mode: ResizeMode = "fit") {
  if (file.size > 20 * 1024 * 1024) throw new Error("Imagem muito grande (máximo 20 MB).");
  const img = await resizeImage(file, mode, 800);
  const path = `${restaurantId}/${folder}/${prefix}-${Date.now()}.${img.ext}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, img.blob, { contentType: img.type, cacheControl: "31536000", upsert: false });
  if (error) throw error;
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Apaga o arquivo de uma URL pública do bucket. Falha silenciosa: um arquivo órfão não deve travar a tela. */
export async function removeMedia(url?: string | null) {
  const path = mediaPath(url);
  if (path) await supabase.storage.from(MEDIA_BUCKET).remove([path]);
}
