// Tamanho das fotos antes do envio: lado maior até 1600 px, JPEG 70%.
// Fica em ~300-500 KB por foto, bem dentro da cota grátis do R2.
export const MAX_SIDE = 1600;
export const JPEG_QUALITY = 0.7;

/** Novo tamanho mantendo a proporção, ou null se a foto já é pequena (não aumenta). */
export function resizeTarget(width: number, height: number, max = MAX_SIDE): { width: number; height: number } | null {
  if (!(width > 0) || !(height > 0)) return null;
  const side = Math.max(width, height);
  if (side <= max) return null;
  const k = max / side;
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

/** Teto de cada foto enviada: 300 KB. */
export const MAX_UPLOAD_BYTES = 300 * 1024;

/** Degraus tentados em ordem até a foto caber no teto (lado maior em px, qualidade JPEG). */
export const SHRINK_STEPS: ReadonlyArray<{ side: number; quality: number }> = [
  { side: 1600, quality: 0.7 },
  { side: 1600, quality: 0.55 },
  { side: 1280, quality: 0.5 },
  { side: 1024, quality: 0.45 },
  { side: 800, quality: 0.4 },
];
