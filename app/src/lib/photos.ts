// Envio e exibição de fotos pelo serviço de fotos (workers/fotos).
import { uploadPercent } from './progress';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { authToken } from './db';
import { MAX_UPLOAD_BYTES, SHRINK_STEPS, resizeTarget } from './photoSize';
import { reportError } from './reportErrors';

const base = process.env.EXPO_PUBLIC_FOTOS_URL;

export type PhotoKind = 'media' | 'carro' | 'post';

export function photoUrl(key: string | null | undefined): string | null {
  if (!key || !base) return null;
  return `${base}/img/${key}`;
}

/**
 * Reduz e converte pra JPEG antes de subir, até caber em 300 KB (tenta qualidade/tamanho menores em degraus).
 * Reencodar também tira GPS e outros metadados da foto.
 */
async function shrink(uri: string): Promise<Blob> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  let last: Blob | null = null;
  for (const step of SHRINK_STEPS) {
    const target = resizeTarget(original.width, original.height, step.side);
    const image = target ? await ImageManipulator.manipulate(uri).resize(target).renderAsync() : original;
    const saved = await image.saveAsync({ compress: step.quality, format: SaveFormat.JPEG });
    last = await (await fetch(saved.uri)).blob();
    if (last.size <= MAX_UPLOAD_BYTES) break;
  }
  return last as Blob;
}

/** Sobe a foto (uri local da câmera ou galeria) e devolve a chave pra gravar no banco. */
export async function uploadPhoto(uri: string, kind: PhotoKind, onProgress?: (pct: number) => void): Promise<string> {
  if (!base) throw new Error('upload_failed');
  const token = await authToken();
  if (!token) throw new Error('not_authenticated');
  let file: Blob;
  try { file = await shrink(uri); }
  catch (e) {
    // alguns navegadores (ex.: o do Instagram) travam no redimensionamento: manda a foto como veio, se for formato aceito e pequena
    reportError(e instanceof Error ? e : new Error(`shrink: ${String(e)}`));
    const raw = await (await fetch(uri)).blob();
    if (!/^image\/(jpeg|png|webp)$/.test(raw.type) || raw.size > 2.5 * 1024 * 1024) throw new Error('upload_failed');
    file = raw;
  }
  const type = file.type && /^image\/(jpeg|png|webp)$/.test(file.type) ? file.type : 'image/jpeg';
  const url = `${base}/upload?tipo=${kind}`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': type };
  // com onProgress usa XMLHttpRequest (fetch não informa quanto já subiu); sem ele, segue como sempre
  const send = (): Promise<Response> => onProgress
    ? new Promise<Response>((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open('POST', url);
        for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
        x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(uploadPercent(e.loaded, e.total)); };
        x.onload = () => resolve(new Response(x.responseText, { status: x.status }));
        x.onerror = () => reject(new Error('upload_failed'));
        x.ontimeout = () => reject(new Error('upload_failed'));
        x.send(file);
      })
    : fetch(url, { method: 'POST', headers, body: file });
  let res: Response;
  try { res = await send(); } catch { res = await send().catch(() => { throw new Error('upload_failed'); }); } // 1 nova tentativa (rede ruim)
  if (res.status === 413) throw new Error('photo_too_big');
  if (!res.ok) {
    reportError(new Error(`upload ${kind}: ${res.status} ${await res.text().catch(() => '')}`.slice(0, 300)));
    throw new Error('upload_failed');
  }
  const { key } = (await res.json()) as { key: string };
  onProgress?.(100);
  return key;
}

/** Foto pequena em data URI (pra IA reconhecer o carro): lado maior até 768 px, JPEG 70%. */
export async function photoDataUri(uri: string, max = 768): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const target = resizeTarget(original.width, original.height, max);
  const image = target ? await ImageManipulator.manipulate(uri).resize(target).renderAsync() : original;
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  if (!saved.base64) throw new Error('fotos_invalidas');
  return `data:image/jpeg;base64,${saved.base64}`;
}
