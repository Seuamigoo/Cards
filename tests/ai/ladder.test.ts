import { describe, expect, it } from "vitest";
import catalogFile from "../../catalog/cards.json";
import { chooseAction } from "../../src/ai/bot";
import type { BotBrain } from "../../src/ai/bot";
import {
  LADDER,
  ladderBot,
  ladderDeckIds,
  ladderSkill,
  ladderStatus,
  nextLadderLevel,
  normalizeCleared,
  registerLadderWin,
  isLadderUnlocked,
} from "../../src/ai/ladder";
import { LADDER_SIZE, botSkill } from "../../src/ai/skill";
import { redactFor } from "../../src/ai/smart";
import { CardRegistry, buildDeck } from "../../src/catalog/index";
import { applyAction, createInitialState, createSeededRng, getLegalActions, resolveConfig } from "../../src/domain/index";
import type { Action, BoardState, GameMode } from "../../src/domain/index";

const loaded = CardRegistry.fromJSON(JSON.stringify(catalogFile));
if (!loaded.ok) {
  throw new Error("catálogo inválido");
}
const registry = loaded.registry;

function deckOf(ids: readonly string[]) {
  const deck = buildDeck(registry, [...ids]);
  if (!deck.ok) {
    throw new Error(`deck inválido: ${JSON.stringify(deck)}`);
  }
  return deck.cards;
}

function isDeliberate(action: Action): boolean {
  return action.type === "flipMonster" || action.type === "changePosition" || (action.type === "summonMonster" && action.faceDown === true);
}

function play(a: { deck: readonly string[]; brain: BotBrain }, b: { deck: readonly string[]; brain: BotBrain }, seed: number, mode: GameMode): 0 | 1 | null {
  let state = createInitialState(resolveConfig(mode), ["a", "b"], [deckOf(a.deck), deckOf(b.deck)], createSeededRng(seed));
  const rng = createSeededRng(seed * 7 + 1);
  const brains = [a.brain, b.brain];
  for (let steps = 0; state.winner === null && state.turn <= 80 && steps < 4000; steps += 1) {
    const index = state.activePlayerIndex;
    const action = chooseAction(state, index, rng, brains[index] ?? "easy");
    if (action === null) {
      break;
    }
    const result = applyAction(state, index, action);
    if (!result.ok) {
      throw new Error(`ação ilegal ${JSON.stringify(action)}: ${result.error}`);
    }
    state = result.state;
  }
  return state.winner;
}

describe("escada de oponentes: estrutura", () => {
  it("tem 10 bots com nível, nome, retrato existente e recompensa crescente", () => {
    expect(LADDER).toHaveLength(LADDER_SIZE);
    expect(LADDER.map((bot) => bot.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(LADDER.map((bot) => bot.id)).size).toBe(10);
    let lastCrystals = 0;
    let lastTotal = 0;
    for (const bot of LADDER) {
      expect(bot.name.length).toBeGreaterThan(2);
      expect(registry.get(bot.portraitCardId)).toBeDefined();
      const total = bot.reward.crystals + bot.reward.essence;
      expect(bot.reward.crystals).toBeGreaterThan(lastCrystals);
      expect(total).toBeGreaterThanOrEqual(lastTotal);
      lastCrystals = bot.reward.crystals;
      lastTotal = total;
    }
  });

  it("todo deck da escada é válido no Clássico e no Blitz", () => {
    for (const bot of LADDER) {
      for (const mode of ["classic", "blitz"] as const) {
        const ids = ladderDeckIds(bot.level, mode);
        expect(ids.length).toBeGreaterThanOrEqual(mode === "classic" ? 40 : 25);
        expect(ids.length).toBeLessThanOrEqual(mode === "classic" ? 60 : 30);
        expect(buildDeck(registry, [...ids]).ok).toBe(true);
      }
    }
    expect(ladderDeckIds(0, "classic")).toEqual([]);
    expect(ladderBot(11)).toBeNull();
  });

  it("a habilidade da IA só melhora de nível em nível (menos erro, menos ruído, mais critério)", () => {
    for (let level = 3; level <= LADDER_SIZE; level += 1) {
      const lo = botSkill(level - 1);
      const hi = botSkill(level);
      expect(hi.tier).toBeGreaterThan(lo.tier);
      expect(hi.mistake).toBeLessThanOrEqual(lo.mistake);
      expect(hi.noise).toBeLessThanOrEqual(lo.noise);
      expect(hi.caution).toBeGreaterThanOrEqual(lo.caution);
      expect(Number(hi.faceDown)).toBeGreaterThanOrEqual(Number(lo.faceDown));
      expect(Number(hi.foresight)).toBeGreaterThanOrEqual(Number(lo.foresight));
    }
    expect(ladderSkill(1).engine).toBe("random");
    expect(ladderSkill(2).engine).toBe("search");
    expect(botSkill(0).tier).toBe(1);
    expect(botSkill(99).tier).toBe(LADDER_SIZE);
  });
});

describe("escada de oponentes: progresso", () => {
  it("só abre o próximo nível depois de vencer o anterior", () => {
    expect(isLadderUnlocked(0, 1)).toBe(true);
    expect(isLadderUnlocked(0, 2)).toBe(false);
    expect(isLadderUnlocked(3, 4)).toBe(true);
    expect(isLadderUnlocked(3, 5)).toBe(false);
    expect(isLadderUnlocked(3, 2)).toBe(true);
    expect(isLadderUnlocked(10, 11)).toBe(false);
    expect(nextLadderLevel(0)).toBe(1);
    expect(nextLadderLevel(9)).toBe(10);
    expect(nextLadderLevel(10)).toBeNull();
    expect([1, 2, 3, 4].map((level) => ladderStatus(2, level))).toEqual(["cleared", "cleared", "next", "locked"]);
  });

  it("vencer o nível seguinte avança, repetir ou pular não muda nada", () => {
    expect(registerLadderWin(0, 1)).toEqual({ cleared: 1, firstClear: true, unlocked: 2 });
    expect(registerLadderWin(1, 1)).toMatchObject({ cleared: 1, firstClear: false });
    expect(registerLadderWin(1, 3)).toMatchObject({ cleared: 1, firstClear: false });
    expect(registerLadderWin(9, 10)).toEqual({ cleared: 10, firstClear: true, unlocked: null });
    expect(registerLadderWin(10, 10).firstClear).toBe(false);
  });

  it("normaliza valores estranhos vindos de um perfil salvo", () => {
    expect(normalizeCleared(undefined)).toBe(0);
    expect(normalizeCleared("5")).toBe(0);
    expect(normalizeCleared(Number.NaN)).toBe(0);
    expect(normalizeCleared(-3)).toBe(0);
    expect(normalizeCleared(4.7)).toBe(4);
    expect(normalizeCleared(99)).toBe(LADDER_SIZE);
  });
});

describe("IA da escada", () => {
  it("escolhe sempre uma ação legal em todos os níveis", () => {
    for (const level of [1, 3, 6, 8, 10]) {
      const brain = ladderSkill(level);
      const rng = createSeededRng(level);
      let state = createInitialState(resolveConfig("classic"), ["a", "b"], [deckOf(ladderDeckIds(level, "classic")), deckOf(ladderDeckIds(5, "classic"))], createSeededRng(level + 40));
      for (let steps = 0; steps < 200 && state.winner === null; steps += 1) {
        const index = state.activePlayerIndex;
        const action = chooseAction(state, index, rng, brain);
        expect(action).not.toBeNull();
        expect(getLegalActions(state, index)).toContainEqual(action);
        if (action === null) {
          break;
        }
        const result = applyAction(state, index, action);
        if (!result.ok) {
          throw new Error(result.error);
        }
        state = result.state;
      }
    }
  });

  it("o nível 1 (sorteio) nunca baixa virado, vira ou troca de posição quando há outra jogada", () => {
    const deck = ladderDeckIds(1, "classic");
    for (const seed of [1, 2, 3]) {
      let state = createInitialState(resolveConfig("classic"), ["a", "b"], [deckOf(deck), deckOf(deck)], createSeededRng(seed));
      const rng = createSeededRng(seed + 9);
      for (let steps = 0; steps < 600 && state.winner === null; steps += 1) {
        const index = state.activePlayerIndex;
        const legal = getLegalActions(state, index);
        const action = chooseAction(state, index, rng, ladderSkill(1));
        if (action === null) {
          break;
        }
        if (isDeliberate(action)) {
          expect(legal.every(isDeliberate)).toBe(true);
        }
        const result = applyAction(state, index, action);
        if (!result.ok) {
          throw new Error(result.error);
        }
        state = result.state;
      }
    }
  });

  it("o bot não enxerga a carta virada do oponente (redactFor troca por 1000/1000)", () => {
    const base = createInitialState(resolveConfig("classic"), ["a", "b"], [deckOf(ladderDeckIds(2, "classic")), deckOf(ladderDeckIds(2, "classic"))], createSeededRng(3));
    const secret = deckOf(ladderDeckIds(10, "classic")).find((card) => card.kind === "monster" && card.atk >= 2000);
    if (secret === undefined || secret.kind !== "monster") {
      throw new Error("sem monstro forte no deck");
    }
    const foe = base.players[1];
    const zone = foe.monsterZone.map((slot, index) =>
      index === 0
        ? { card: secret, position: "defense" as const, faceDown: true, summonedThisTurn: false, changedPositionThisTurn: false, attackedThisTurn: false }
        : slot);
    const state: BoardState = { ...base, players: [base.players[0], { ...foe, monsterZone: zone }] };
    const view = redactFor(state, 0);
    const seen = view.players[1].monsterZone[0];
    expect(seen?.card.kind === "monster" ? [seen.card.atk, seen.card.def] : []).toEqual([1000, 1000]);
    expect(seen?.card.id).not.toBe(secret.id);
    expect(state.players[1].monsterZone[0]?.card.id).toBe(secret.id);
    expect(redactFor(base, 0)).toBe(base);
  });
});

describe("escada de oponentes: dificuldade crescente", () => {
  const SEEDS = Array.from({ length: 60 }, (_, index) => index + 1);

  it("cada nível vence o anterior (deck e IA dele contra deck e IA do anterior, lados trocados)", () => {
    for (let level = 2; level <= LADDER_SIZE; level += 1) {
      const hi = { deck: ladderDeckIds(level, "classic"), brain: ladderSkill(level) as BotBrain };
      const lo = { deck: ladderDeckIds(level - 1, "classic"), brain: ladderSkill(level - 1) as BotBrain };
      let hiWins = 0;
      let loWins = 0;
      for (const seed of SEEDS) {
        const first = play(hi, lo, seed, "classic");
        if (first === 0) hiWins += 1;
        if (first === 1) loWins += 1;
        const second = play(lo, hi, seed + 100, "classic");
        if (second === 1) hiWins += 1;
        if (second === 0) loWins += 1;
      }
      expect(hiWins, `nível ${level} (${hiWins} x ${loWins}) deveria bater o ${level - 1}`).toBeGreaterThan(loWins);
    }
  }, 240_000);

  it("o último bot massacra o primeiro", () => {
    let top = 0;
    let bottom = 0;
    for (const seed of [1, 2, 3, 4]) {
      const a = play({ deck: ladderDeckIds(10, "classic"), brain: ladderSkill(10) }, { deck: ladderDeckIds(1, "classic"), brain: ladderSkill(1) }, seed, "classic");
      if (a === 0) top += 1;
      if (a === 1) bottom += 1;
    }
    expect(top).toBeGreaterThanOrEqual(3);
    expect(bottom).toBeLessThanOrEqual(1);
  }, 120_000);
});