// Imagem do carro 3D dentro do SVG da oficina (navegador): um <image> do próprio SVG.
// O quadro do estúdio mede 2*HALF metros; a câmera olha 0,5 m acima do chão, então a imagem sobe um pouco.
import React from 'react';
import { FRAME_METERS } from '../lib/car3d.ts';
import { ISO_ELEV_DEG, PX_PER_METER } from '../lib/garageBoard.ts';

const W = FRAME_METERS * PX_PER_METER;
const DY = 0.5 * Math.cos((ISO_ELEV_DEG * Math.PI) / 180) * PX_PER_METER;

/** `cx,cy` = o ponto do chão embaixo do meio do carro (já com a subida do elevador, se tiver). */
export function GarageCarImage({ href, cx, cy }: { href: string; cx: number; cy: number }) {
  return <image href={href} x={Math.round((cx - W / 2) * 10) / 10} y={Math.round((cy - W / 2 - DY) * 10) / 10} width={Math.round(W * 10) / 10} height={Math.round(W * 10) / 10} pointerEvents="none" />;
}
