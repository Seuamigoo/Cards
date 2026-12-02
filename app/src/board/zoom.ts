import type { BoardState, Card, PlayerIndex } from "../../../src/domain/index";
import type { DuelViewState } from "./duel";

export interface ZoomTarget {
  readonly card: Card;
  readonly origin: "hand" | "field";
  /** Slot de monstro, quando a carta está no campo. */
  readonly zoneIndex: number | null;
}

/**
 * Carta que o painel de zoom mostra: a da mão selecionada ou o monstro próprio selecionado
 * no campo. Nulo se nada está selecionado ou se o jogador fechou o painel (X ou Esc).
 */
export function zoomTarget(state: BoardState, viewer: PlayerIndex, view: DuelViewState): ZoomTarget | null {
  if (view.zoomClosed === true || state.winner !== null) {
    return null;
  }
  const player = state.players[viewer];
  const { handIndex, zoneIndex } = view.selection;
  if (handIndex !== null) {
    const card = player.hand[handIndex];
    return card === undefined ? null : { card, origin: "hand", zoneIndex: null };
  }
  if (zoneIndex !== null) {
    const slot = player.monsterZone[zoneIndex];
    return slot === null || slot === undefined ? null : { card: slot.card, origin: "field", zoneIndex };
  }
  return null;
}

export function kindLabel(kind: Card["kind"]): string {
  switch (kind) {
    case "monster":
      return "Monstro";
    case "spell":
      return "Magia";
    case "trap":
      return "Armadilha";
    case "tower":
      return "Torre";
    case "biome":
      return "Bioma";
    default: {
      const unexpected: never = kind;
      return String(unexpected);
    }
  }
}

export function rarityLabel(rarity: Card["rarity"]): string {
  switch (rarity) {
    case "comum":
      return "Comum";
    case "incomum":
      return "Incomum";
    case "rara":
      return "Rara";
    case "epica":
      return "Épica";
    case "lendaria":
      return "Lendária";
    case "mitica":
      return "Mítica";
    default:
      return String(rarity);
  }
}