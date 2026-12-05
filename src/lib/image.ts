/**
 * Redimensiona uma imagem no navegador antes do upload.
 * - "square": corta o centro em quadrado (logo).
 * - "fit": mantém a proporção (capa).
 * O lado maior fica com no máximo `max` px. Saída em WebP quando o
 * navegador suporta; senão, JPEG.
 */
export type ResizeMode = "square" | "fit";

export async function resizeImage(file: File, mode: ResizeMode, max = 800): Promise<{ blob: Blob; ext: "webp" | "jpg"; type: string }> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  const img = await loadImage(file);
  const sw = img.naturalWidth, sh = img.naturalHeight;
  if (!sw || !sh) throw new Error("Não foi possível ler a imagem.");

  let sx = 0, sy = 0, cw = sw, ch = sh;
  if (mode === "square") {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2; sy = (sh - side) / 2; cw = ch = side;
  }
  const scale = Math.min(1, max / Math.max(cw, ch));
  const w = Math.round(cw * scale), h = Math.round(ch * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Seu navegador não conseguiu processar a imagem.");
  ctx.fillStyle = "#fff"; // fundo branco para PNG transparente virar JPEG sem preto
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, cw, ch, 0, 0, w, h);

  const webp = await toBlob(canvas, "image/webp", 0.85);
  if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp", type: "image/webp" };
  const jpg = await toBlob(canvas, "image/jpeg", 0.85);
  if (!jpg) throw new Error("Não foi possível converter a imagem.");
  return { blob: jpg, ext: "jpg", type: "image/jpeg" };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Formato de imagem não suportado.")); };
    img.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
