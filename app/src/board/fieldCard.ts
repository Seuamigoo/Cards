import type { BattlePosition, Card } from "../../../src/domain/index";
import { renderCardImage } from "./face";
import { fieldOrientation, levelStars } from "./fieldLayout";

export interface FieldCardSpec {
  readonly card: Card;
  /** Mostrar a frente. Falso: só o verso (virado para baixo ou carta que o jogador não vê). */
  readonly showFace: boolean;
  /** Posição de batalha do monstro; nulo para o resto. */
  readonly position: BattlePosition | null;
  readonly atk: number | null;
  readonly def: number | null;
  readonly level: number | null;
}

/**
 * Carta no campo: a carta inteira dentro do slot, sem texto legível.
 * ATK/DEF e estrelas ficam num overlay que não gira junto com a carta.
 */
export function renderFieldCard(spec: FieldCardSpec): HTMLElement {
  const orientation = fieldOrientation(spec.card.kind, spec.position, spec.showFace);
  const root = document.createElement("div");
  root.className = `field-card is-${orientation}`;
  root.dataset.orientation = orientation;
  root.dataset.face = spec.showFace ? "up" : "down";
  root.dataset.kind = spec.card.kind;
  root.dataset.rarity = spec.card.rarity;
  root.setAttribute("aria-hidden", "true");
  const card = document.createElement("div");
  card.className = "fc-card";
  if (spec.showFace) {
    const art = document.createElement("div");
    art.className = "fc-art";
    art.append(renderCardImage(spec.card));
    const gem = document.createElement("span");
    gem.className = "fc-gem";
    card.append(art, gem);
  } else {
    const back = document.createElement("div");
    back.className = "fc-back";
    card.append(back);
  }
  root.append(card);
  if (spec.showFace && spec.level !== null && spec.level > 0) {
    const stars = document.createElement("span");
    stars.className = "fc-level";
    stars.textContent = levelStars(spec.level);
    root.append(stars);
  }
  if (spec.showFace && (spec.atk !== null || spec.def !== null)) {
    const stats = document.createElement("span");
    stats.className = "fc-stats";
    if (spec.atk !== null) {
      const atk = document.createElement("span");
      atk.className = spec.position === "defense" ? "fc-atk" : "fc-atk is-active";
      atk.textContent = `ATK ${spec.atk}`;
      stats.append(atk);
    }
    if (spec.def !== null) {
      const def = document.createElement("span");
      def.className = spec.position === "defense" || spec.atk === null ? "fc-def is-active" : "fc-def";
      def.textContent = `DEF ${spec.def}`;
      stats.append(def);
    }
    root.append(stats);
  }
  return root;
}