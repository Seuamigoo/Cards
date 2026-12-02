import type { BattlePosition, Card } from "../../../src/domain/index";

export type FieldOrientation = "vertical" | "horizontal";

/**
 * Orientação da carta no campo (leitura do Duel Links):
 * monstro em ataque fica em pé; em defesa ou virado para baixo, deitado.
 * Magia, armadilha, Torre e Bioma ficam sempre em pé.
 */
export function fieldOrientation(
  kind: Card["kind"],
  position: BattlePosition | null,
  showFace: boolean,
): FieldOrientation {
  if (kind !== "monster") {
    return "vertical";
  }
  if (!showFace || position === "defense") {
    return "horizontal";
  }
  return "vertical";
}

/** Estrelas do nível (até 12; a partir daí o número). */
export function levelStars(level: number): string {
  const safe = Math.max(0, Math.floor(level));
  return safe > 12 ? `★×${safe}` : "★".repeat(safe);
}
