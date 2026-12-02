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

/**
 * Fase de compra do jogador: o motor já tirou a carta do deck ao abrir o turno, mas o app
 * só a "entrega" quando o jogador clica na pilha (ou avança a fase). Até lá a carta fica oculta.
 * No turno 1 o primeiro jogador não compra.
 */
export function drawPending(state: BoardState, viewer: PlayerIndex): boolean {
  if (state.winner !== null || state.phase !== "draw" || state.activePlayerIndex !== viewer) {
    return false;
  }
  if (state.turn === 1 && viewer === 0) {
    return false;
  }
  return state.players[viewer].hand.length > 0;
}

export interface DrawTracker {
  readonly you: PileSnapshot | null;
  readonly opponent: PileSnapshot | null;
  /** O render anterior estava esperando o clique de compra. */
  readonly waiting: boolean;
}

export const FRESH_TRACKER: DrawTracker = { you: null, opponent: null, waiting: false };

/** Um passo do rastreio: devolve o novo tracker e quantas cartas voaram da pilha em cada lado. */
export function stepDraws(
  tracker: DrawTracker,
  you: PileSnapshot,
  opponent: PileSnapshot,
  pending: boolean,
): { readonly tracker: DrawTracker; readonly counts: DrawCounts } {
  const seen = drawnCount(tracker.you, you);
  // Esperando o clique: a carta fica oculta e a animação só roda quando a compra é feita.
  const youCount = pending ? 0 : tracker.waiting ? Math.max(seen, 1) : seen;
  return {
    tracker: { you, opponent, waiting: pending },
    counts: { you: youCount, opponent: drawnCount(tracker.opponent, opponent) },
  };
}

let tracker: DrawTracker = FRESH_TRACKER;

/** Esquece o duelo anterior (chame ao iniciar um duelo novo). */
export function resetDrawTracking(): void {
  tracker = FRESH_TRACKER;
}

/** Compara o estado atual com o último render e devolve quantas cartas cada lado comprou. */
export function trackDraws(state: BoardState, viewer: PlayerIndex): DrawCounts {
  const you = state.players[viewer];
  const opponent = state.players[viewer === 0 ? 1 : 0];
  const stepped = stepDraws(
    tracker,
    { deck: you.deck.length, hand: you.hand.length },
    { deck: opponent.deck.length, hand: opponent.hand.length },
    drawPending(state, viewer),
  );
  tracker = stepped.tracker;
  return stepped.counts;
}