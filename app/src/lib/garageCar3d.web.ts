// Carro 3D de verdade na oficina (navegador): o mesmo estúdio do mapa e da garagem desenha o carro numa imagem,
// com a câmera na mesma inclinação isométrica do tabuleiro, e a oficina cola essa imagem em cima do chão.
// Se o aparelho não tiver WebGL, devolve null e a oficina usa o desenho em SVG.
import { useEffect, useRef, useState } from 'react';
import { getStudio } from './car3d.ts';
import { specKey } from './car3d.ts';
import type { CarSpec } from './car3dTypes.ts';
import { ISO_ELEV_DEG, ISO_REL } from './garageBoard.ts';

const SIZE = 512;

export function useGarageCarImage(spec: CarSpec, rot: 0 | 1): string | null {
  const [, force] = useState(0);
  const out = useRef<string | null>(null);
  const specRef = useRef(spec);
  specRef.current = spec;
  const key = `${specKey(spec)}|${rot}`;

  useEffect(() => {
    const studio = getStudio();
    if (!studio) { out.current = null; force((n) => n + 1); return; }
    const cv = document.createElement('canvas');
    cv.width = SIZE; cv.height = SIZE;
    const render = () => {
      try {
        // o brilho neon e a sombra do chão são do tabuleiro; aqui só o carro
        studio.draw(cv, { ...specRef.current, neon: null, me: false }, { rel: ISO_REL[rot], pitch: 0, elev: ISO_ELEV_DEG, zoom: 1, wheel: 0, lights: true });
        out.current = cv.toDataURL('image/png');
      } catch { out.current = null; }
      force((n) => n + 1);
    };
    render();
    // o carro do kit baixa depois: quando chegar (rev muda), desenha de novo
    let rev = studio.rev;
    const t = setInterval(() => { if (studio.rev !== rev) { rev = studio.rev; render(); } }, 500);
    return () => clearInterval(t);
  }, [key, rot]);

  return out.current;
}
