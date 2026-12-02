/** Espaço entre as cartas da mão (negativo = sobreposição) para caber em `maxWidth`. */
export function handSpacing(count: number, cardWidth: number, maxWidth: number, gap = 6): number {
  if (count <= 1) {
    return 0;
  }
  const fit = (maxWidth - count * cardWidth) / (count - 1);
  return Math.round(Math.min(gap, fit));
}

export interface FanPose {
  /** Rotação em graus em torno da base da carta. */
  readonly angle: number;
  /** Quanto a carta desce (px): as pontas do leque ficam mais baixas. */
  readonly drop: number;
}

/** Pose de cada carta no leque, simétrica em torno do centro. */
export function fanPoses(count: number): readonly FanPose[] {
  const poses: FanPose[] = [];
  const step = count > 8 ? 2 : 3;
  for (let index = 0; index < count; index += 1) {
    const offset = index - (count - 1) / 2;
    poses.push({
      angle: Math.round(offset * step * 10) / 10,
      drop: Math.round(offset * offset * 1.6 * 10) / 10,
    });
  }
  return poses;
}
/**
 * Escala do tabuleiro para caber no espaço livre. O plano inclinado projeta cerca de 90% da
 * altura e a borda de perto cresce ~14% na largura (perspectiva).
 */
export function stageFit(availWidth: number, availHeight: number, planeWidth: number, planeHeight: number): number {
  if (planeWidth <= 0 || planeHeight <= 0 || availWidth <= 0 || availHeight <= 0) {
    return 1;
  }
  const byHeight = availHeight / (planeHeight * 0.9);
  const byWidth = availWidth / (planeWidth * 1.14);
  return Math.round(Math.max(0.45, Math.min(1.45, byHeight, byWidth)) * 1000) / 1000;
}
