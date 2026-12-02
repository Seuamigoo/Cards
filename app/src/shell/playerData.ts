import { ladderBot, registerLadderWin } from "../../../src/ai/ladder";
import type { LadderReward } from "../../../src/ai/ladder";
import { STARTER_DECKS, starterCardIds } from "../../../src/catalog/index";
import type { CardRarity, GameMode } from "../../../src/domain/index";
import { addCopy, copyLimit, deckSizeStatus, removeCopy } from "./deckRules";
import { forgeCost } from "./economy";

/**
 * Formato previsto do servidor:
 * GET /collection -> CartaQuantidade[]
 * GET /decks -> DeckGravado[]
 * PUT /decks -> a validação fica no servidor; o exemplo aplica a mesma regra local.
 */
export interface CartaQuantidade {
  readonly carta: string;
  readonly quantidade: number;
}

export interface DeckGravado {
  readonly id: string;
  readonly name: string;
  readonly mode: GameMode;
  readonly cardIds: readonly string[];
}

export interface Movimento {
  readonly id: string;
  readonly kind: "compra" | "abertura" | "venda" | "recompensa" | "forja";
  readonly text: string;
  readonly crystals: number;
  readonly essence: number;
}

export interface PlayerRecord {
  readonly example: true;
  readonly economy: boolean;
  readonly crystals: number;
  readonly essence: number;
  readonly collection: readonly CartaQuantidade[];
  readonly decks: readonly DeckGravado[];
  readonly starterChosen: boolean;
  readonly marketLocked: readonly string[];
  readonly ledger: readonly Movimento[];
  /** Maior nível da escada de bots já vencido (0 a 10). Perfis antigos não têm o campo: contam como 0. */
  readonly ladderCleared?: number;
}

export interface PlayerDataService {
  load(): Promise<PlayerRecord>;
  saveDecks(
    decks: readonly DeckGravado[],
    rarityOf: (cardId: string) => CardRarity | null,
  ): Promise<{ readonly ok: true; readonly record: PlayerRecord } | { readonly ok: false; readonly motivo: string }>;
  chooseStarter(starterId: string): Promise<PlayerRecord>;
}

const EXAMPLE_LEDGER: readonly Movimento[] = [
  { id: "ex-1", kind: "compra", text: "Deck Vanguarda do Reino", crystals: -1000, essence: 0 },
  { id: "ex-2", kind: "abertura", text: "Caixa do Despertar", crystals: -250, essence: 0 },
  { id: "ex-3", kind: "venda", text: "Poção de Campanha", crystals: 0, essence: 5 },
];

export function guestRecord(): PlayerRecord {
  const quantities = new Map<string, number>();
  for (const starter of STARTER_DECKS) {
    for (const entry of starter.counts) {
      quantities.set(entry.cardId, Math.max(quantities.get(entry.cardId) ?? 0, entry.classic));
    }
  }
  return {
    example: true,
    economy: false,
    crystals: 0,
    essence: 0,
    collection: [...quantities.entries()].map(([carta, quantidade]) => ({ carta, quantidade })),
    decks: STARTER_DECKS.flatMap((starter) => decksOf(starter.id)),
    starterChosen: true,
    marketLocked: [],
    ledger: [],
    ladderCleared: 0,
  };
}

export function freshAccount(): PlayerRecord {
  return {
    example: true,
    economy: true,
    crystals: 3200,
    essence: 2400,
    collection: [],
    decks: [],
    starterChosen: false,
    marketLocked: ["rei-aldren"],
    ledger: EXAMPLE_LEDGER,
    ladderCleared: 0,
  };
}

export function applyStarter(record: PlayerRecord, starterId: string): PlayerRecord {
  const starter = STARTER_DECKS.find((item) => item.id === starterId);
  if (starter === undefined) {
    return record;
  }
  return {
    ...record,
    starterChosen: true,
    collection: starter.counts
      .filter((entry) => entry.classic > 0)
      .map((entry) => ({ carta: entry.cardId, quantidade: entry.classic })),
    decks: decksOf(starter.id),
  };
}

export function createExamplePlayerData(initial: PlayerRecord = freshAccount()): PlayerDataService {
  let current = initial;
  return {
    async load() {
      return current;
    },
    async saveDecks(decks, rarityOf) {
      // Editar o deck passa por tamanhos fora da faixa (ex.: 39 de 40). O tamanho só é exigido ao batalhar.
      const motivo = validateDecks(decks, rarityOf, { size: false });
      if (motivo !== null) {
        return { ok: false, motivo };
      }
      current = { ...current, decks: decks.map((deck) => ({ ...deck, cardIds: [...deck.cardIds] })) };
      return { ok: true, record: current };
    },
    async chooseStarter(starterId) {
      current = applyStarter(current, starterId);
      return current;
    },
  };
}

export function validateDecks(
  decks: readonly DeckGravado[],
  rarityOf: (cardId: string) => CardRarity | null,
  options: { readonly size?: boolean } = {},
): string | null {
  for (const deck of decks) {
    const size = deckSizeStatus(deck.mode, deck.cardIds.length);
    if (options.size !== false && !size.valid) {
      return size.reason;
    }
    const counts = new Map<string, number>();
    for (const cardId of deck.cardIds) {
      counts.set(cardId, (counts.get(cardId) ?? 0) + 1);
    }
    for (const [cardId, count] of counts) {
      const rarity = rarityOf(cardId);
      if (rarity === null) {
        return "O deck tem uma carta desconhecida.";
      }
      if (count > copyLimit(rarity)) {
        return rarity === "lendaria" || rarity === "mitica"
          ? "Lendária e Mítica: só 1 cópia por deck."
          : "Limite de 3 cópias da mesma carta por deck.";
      }
    }
  }
  return null;
}

function decksOf(starterId: string): readonly DeckGravado[] {
  const starter = STARTER_DECKS.find((item) => item.id === starterId);
  const name = starter?.name ?? starterId;
  return [
    { id: `${starterId}-classic`, name, mode: "classic", cardIds: [...starterCardIds(starterId, "classic")] },
    { id: `${starterId}-blitz`, name, mode: "blitz", cardIds: [...starterCardIds(starterId, "blitz")] },
  ];
}

/** Resultado de adicionar ou tirar uma cópia: os decks novos, ou o motivo da recusa. */
export type DeckEdit =
  | { readonly ok: true; readonly decks: readonly DeckGravado[] }
  | { readonly ok: false; readonly reason: string };

/** Lógica pura do botão Adicionar/Remover do deck, só no deck do modo escolhido. */
export function editDeck(
  record: PlayerRecord,
  mode: GameMode,
  cardId: string,
  direction: 1 | -1,
  rarityOf: (cardId: string) => CardRarity | null,
): DeckEdit {
  const rarity = rarityOf(cardId);
  if (rarity === null) {
    return { ok: false, reason: "Carta desconhecida." };
  }
  const target = record.decks.find((deck) => deck.mode === mode);
  if (target === undefined) {
    return { ok: false, reason: "Você ainda não tem deck neste modo." };
  }
  const owned = record.collection.find((entry) => entry.carta === cardId)?.quantidade ?? 0;
  const changed = direction > 0
    ? addCopy(target.cardIds, cardId, owned, rarity, record.marketLocked.includes(cardId))
    : removeCopy(target.cardIds, cardId);
  if (!changed.ok) {
    return { ok: false, reason: changed.reason };
  }
  return {
    ok: true,
    decks: record.decks.map((deck) => (deck.mode === mode ? { ...deck, cardIds: [...changed.deck] } : deck)),
  };
}
export interface LadderOutcome {
  readonly record: PlayerRecord;
  /** `true` só na primeira vitória sobre aquele nível. */
  readonly firstClear: boolean;
  /** Nível que acabou de abrir, ou `null`. */
  readonly unlocked: number | null;
  /** Recompensa creditada agora, ou `null` (repetição, nível trancado ou conta sem economia). */
  readonly reward: LadderReward | null;
}

/**
 * Registra a vitória no nível da escada. Repetir um nível já vencido não paga de novo.
 * A recompensa simbólica só entra na carteira de contas com economia (perfil local).
 */
export function applyLadderWin(record: PlayerRecord, level: number): LadderOutcome {
  const win = registerLadderWin(record.ladderCleared ?? 0, level);
  if (!win.firstClear) {
    return { record: { ...record, ladderCleared: win.cleared }, firstClear: false, unlocked: null, reward: null };
  }
  const bot = ladderBot(level);
  const paid = record.economy && bot !== null ? bot.reward : null;
  const next: PlayerRecord = paid === null || bot === null
    ? { ...record, ladderCleared: win.cleared }
    : {
        ...record,
        ladderCleared: win.cleared,
        crystals: record.crystals + paid.crystals,
        essence: record.essence + paid.essence,
        ledger: [
          { id: `escada-${level}`, kind: "recompensa", text: `Escada, nível ${level}: ${bot.name}`, crystals: paid.crystals, essence: paid.essence },
          ...record.ledger,
        ],
      };
  return { record: next, firstClear: true, unlocked: win.unlocked, reward: paid };
}

/** Forja de Essência: troca Essência por uma cópia da carta. Só em contas com carteira. */
export function forgeCard(
  record: PlayerRecord,
  cardId: string,
  name: string,
  rarity: CardRarity,
): { readonly ok: true; readonly record: PlayerRecord } | { readonly ok: false; readonly motivo: string } {
  if (!record.economy) {
    return { ok: false, motivo: "A Forja precisa de um perfil com carteira." };
  }
  const cost = forgeCost(rarity);
  if (record.essence < cost) {
    return { ok: false, motivo: `Faltam ${cost - record.essence} de Essência.` };
  }
  const owned = record.collection.some((entry) => entry.carta === cardId);
  const collection = owned
    ? record.collection.map((entry) => (entry.carta === cardId ? { ...entry, quantidade: entry.quantidade + 1 } : entry))
    : [...record.collection, { carta: cardId, quantidade: 1 }];
  return {
    ok: true,
    record: {
      ...record,
      essence: record.essence - cost,
      collection,
      ledger: [{ id: `forja-${record.ledger.length}`, kind: "forja", text: `Forja: ${name}`, crystals: 0, essence: -cost }, ...record.ledger],
    },
  };
}
