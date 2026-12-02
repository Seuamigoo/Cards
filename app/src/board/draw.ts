import type { BoardState, PlayerIndex } from "../../../src/domain/index";

/** Foto das contagens de uma pilha de cartas entre dois renders do duelo. */
export interface PileSnapshot {
  readonly deck: number;
  readonly hand: number;
}

export interface DrawCounts {
  readonly you: number;
  readonly opponent: number;
}

/** Quantas cartas foram compradas entre dois renders: o deck diminuiu e a mão cresceu. */
export function drawnCount(previous: PileSnapshot | null, next: PileSnapshot): number {
  if (previous === null) {
    return 0;
  }
  const deckDrop = previous.deck - next.deck;
  const handGain = next.hand - previous.hand;
  if (deckDrop <= 0 || handGain <= 0) {
    return 0;
  }
  return Math.min(deckDrop, handGain);
}

/** Quantas camadas desenhar na pilha 3D: cresce com o deck, de 1 a 14 (0 se vazio). */
export function deckLayers(count: number): number {
  if (count <= 0) {
    return 0;
  }
  return Math.min(14, Math.max(1, Math.ceil(count / 3)));
}

let lastYou: PileSnapshot | null = null;
let lastOpponent: PileSnapshot | null = null;

/** Esquece o duelo anterior (chame ao iniciar um duelo novo). */
export function resetDrawTracking(): void {
  lastYou = null;
  lastOpponent = null;
}

/** Compara o estado atual com o último render e devolve quantas cartas cada lado comprou. */
export function trackDraws(state: BoardState, viewer: PlayerIndex): DrawCounts {
  const you = state.players[viewer];
  const opponent = state.players[viewer === 0 ? 1 : 0];
  const nextYou: PileSnapshot = { deck: you.deck.length, hand: you.hand.length };
  const nextOpponent: PileSnapshot = { deck: opponent.deck.length, hand: opponent.hand.length };
  const counts: DrawCounts = {
    you: drawnCount(lastYou, nextYou),
    opponent: drawnCount(lastOpponent, nextOpponent),
  };
  lastYou = nextYou;
  lastOpponent = nextOpponent;
  return counts;
}