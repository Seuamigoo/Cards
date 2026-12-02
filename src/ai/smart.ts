import { applyAction, getLegalActions } from "../domain/actions";
import type { Action } from "../domain/actions";
import { scriptOf } from "../domain/cardScripts";
import { effectiveAttack, effectiveDefense } from "../domain/effects";
import type { Rng } from "../domain/rng";
import { opponentOf } from "../domain/state";
import type { BoardState, Card, MonsterCard, PlayerIndex, PlayerState } from "../domain/state";
import type { BotSkill } from "./skill";

/** Atributos que o bot supõe para um monstro virado para baixo do oponente (ele não "enxerga" a carta). */
const HIDDEN_STAT = 1000;
const WIN_SCORE = 1_000_000;
/** Bônus para trocas de posição e viradas, que não mudam a nota estática do tabuleiro. */
const POSITION_BONUS = 400;

type Stance = "attack" | "defense" | "down";

interface Option {
  readonly action: Action;
  readonly score: number;
}

/** Cópia do estado em que os monstros virados do oponente viram um monstro genérico. */
export function redactFor(state: BoardState, me: PlayerIndex): BoardState {
  const foe = opponentOf(me);
  const target = state.players[foe];
  if (!target.monsterZone.some((slot) => slot !== null && slot.faceDown === true)) {
    return state;
  }
  const monsterZone = target.monsterZone.map((slot) => {
    if (slot === null || slot.faceDown !== true) {
      return slot;
    }
    const hidden: MonsterCard = { ...slot.card, id: "carta-oculta", atk: HIDDEN_STAT, def: HIDDEN_STAT, keywords: [] };
    return { ...slot, card: hidden };
  });
  const players: [PlayerState, PlayerState] = [state.players[0], state.players[1]];
  players[foe] = { ...target, monsterZone };
  return { ...state, players };
}

function handValue(card: Card): number {
  switch (card.kind) {
    case "monster":
      return 500;
    case "tower":
      return 350;
    case "biome":
      return 200;
    case "spell":
      return 150;
    case "trap":
      return 50;
    default: {
      const unexpected: never = card;
      throw new Error(`Carta inválida: ${String(unexpected)}.`);
    }
  }
}

function sideValue(state: BoardState, who: PlayerIndex): number {
  const player = state.players[who];
  const other = state.players[opponentOf(who)];
  let value = player.hp;
  player.monsterZone.forEach((slot, zoneIndex) => {
    if (slot === null) {
      return;
    }
    value += effectiveAttack(player, zoneIndex, other) * 0.75 + effectiveDefense(player, zoneIndex, other) * 0.5;
  });
  if (player.towerZone !== null) {
    value += 300 + 0.2 * (player.towerZone.card.def + player.towerZone.defBonus);
  }
  for (const card of player.hand) {
    value += handValue(card);
  }
  return value;
}

/** Quanto o jogador `me` perde, em pontos de avaliação, se o oponente atacar no próximo turno dele. */
function exposure(state: BoardState, me: PlayerIndex): number {
  const player = state.players[me];
  const foe = state.players[opponentOf(me)];
  const attackers: number[] = [];
  foe.monsterZone.forEach((slot, zoneIndex) => {
    if (slot !== null && slot.position === "attack") {
      attackers.push(effectiveAttack(foe, zoneIndex, player));
    }
  });
  if (attackers.length === 0) {
    return 0;
  }
  attackers.sort((a, b) => b - a);
  const blockers = player.monsterZone.filter((slot) => slot !== null).length;
  // Cada defensor segura um atacante (os mais fortes); o resto bate direto no jogador.
  let risk = attackers.slice(blockers).reduce((sum, atk) => sum + atk, 0);
  const strongest = attackers[0] ?? 0;
  player.monsterZone.forEach((slot, zoneIndex) => {
    if (slot === null) {
      return;
    }
    const stat = slot.position === "attack" ? effectiveAttack(player, zoneIndex, foe) : effectiveDefense(player, zoneIndex, foe);
    if (stat <= strongest) {
      const worth = effectiveAttack(player, zoneIndex, foe) * 0.75 + effectiveDefense(player, zoneIndex, foe) * 0.5;
      risk += 0.35 * worth * (slot.position === "attack" ? 1 : 0.5);
    }
  });
  return risk;
}

export function evaluate(state: BoardState, me: PlayerIndex, skill: BotSkill): number {
  if (state.winner !== null) {
    return state.winner === me ? WIN_SCORE : -WIN_SCORE;
  }
  return sideValue(state, me) - sideValue(state, opponentOf(me)) - skill.caution * exposure(state, me);
}

function strongestEnemyAttack(state: BoardState, me: PlayerIndex): number {
  const foe = state.players[opponentOf(me)];
  const me2 = state.players[me];
  let best = 0;
  foe.monsterZone.forEach((slot, zoneIndex) => {
    if (slot !== null) {
      best = Math.max(best, effectiveAttack(foe, zoneIndex, me2));
    }
  });
  return best;
}

function stanceFor(card: MonsterCard, enemyMax: number, skill: BotSkill): Stance {
  if (!skill.stance || enemyMax === 0 || card.atk > enemyMax) {
    return "attack";
  }
  if (card.def >= enemyMax) {
    return skill.faceDown && card.def > card.atk ? "down" : "defense";
  }
  return "attack";
}

function variantOf(action: Extract<Action, { type: "summonMonster" }>): Stance {
  if (action.faceDown === true) {
    return "down";
  }
  return action.position === "attack" ? "attack" : "defense";
}

function summonCandidates(state: BoardState, me: PlayerIndex, legal: readonly Action[], skill: BotSkill): Action[] {
  const hand = state.players[me].hand;
  const enemyMax = strongestEnemyAttack(state, me);
  const seen = new Set<string>();
  const picked: Action[] = [];
  for (const action of legal) {
    if (action.type !== "summonMonster") {
      continue;
    }
    const card = hand[action.handIndex];
    if (card === undefined || card.kind !== "monster") {
      continue;
    }
    const want = stanceFor(card, enemyMax, skill);
    if (variantOf(action) !== want) {
      continue;
    }
    const key = `${action.handIndex}|${action.tributeZoneIndexes.join(",")}|${action.effectTargetZoneIndex ?? "-"}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    picked.push(action);
  }
  return picked;
}

interface Candidate {
  readonly action: Action;
  readonly bonus: number;
}

function candidatesFor(state: BoardState, me: PlayerIndex, legal: readonly Action[], skill: BotSkill): Candidate[] {
  const list: Candidate[] = [];
  const player = state.players[me];
  const enemyMax = strongestEnemyAttack(state, me);
  const foeHasMonsters = state.players[opponentOf(me)].monsterZone.some((slot) => slot !== null);
  if (state.phase === "battle") {
    for (const action of legal) {
      if (action.type === "attack") {
        list.push({ action, bonus: 0 });
      }
    }
    return list;
  }
  for (const action of summonCandidates(state, me, legal, skill)) {
    list.push({ action, bonus: 0 });
  }
  const spellSeen = new Set<number>();
  for (const action of legal) {
    switch (action.type) {
      case "summonTower":
      case "playBiome":
      case "activate":
        list.push({ action, bonus: 0 });
        break;
      case "playSpell": {
        const card = player.hand[action.handIndex];
        if (spellSeen.has(action.handIndex) || card === undefined) {
          break;
        }
        const buff = scriptOf(card.id)?.onActivate?.kind === "buffOwn";
        if (buff && state.phase !== "main1") {
          break;
        }
        spellSeen.add(action.handIndex);
        list.push({ action, bonus: 0 });
        break;
      }
      case "flipMonster": {
        if (!skill.faceDown) {
          break;
        }
        const slot = player.monsterZone[action.zoneIndex];
        if (slot === null || slot === undefined) {
          break;
        }
        const atk = effectiveAttack(player, action.zoneIndex, state.players[opponentOf(me)]);
        if (state.phase === "main1" && atk > 0 && (!foeHasMonsters || atk > enemyMax)) {
          list.push({ action, bonus: POSITION_BONUS });
        }
        break;
      }
      case "changePosition": {
        if (!skill.stance) {
          break;
        }
        const slot = player.monsterZone[action.zoneIndex];
        if (slot === null || slot === undefined) {
          break;
        }
        const foe = state.players[opponentOf(me)];
        const atk = effectiveAttack(player, action.zoneIndex, foe);
        const def = effectiveDefense(player, action.zoneIndex, foe);
        if (slot.position === "defense" && state.phase === "main1" && atk > 0 && (!foeHasMonsters || atk > enemyMax)) {
          list.push({ action, bonus: POSITION_BONUS });
        } else if (slot.position === "attack" && state.phase === "main2" && foeHasMonsters && atk <= enemyMax && def > atk) {
          list.push({ action, bonus: POSITION_BONUS });
        }
        break;
      }
      default:
        break;
    }
  }
  return list;
}

function scoreOf(state: BoardState, me: PlayerIndex, skill: BotSkill, base: number, candidate: Candidate): { readonly score: number; readonly next: BoardState } | null {
  const result = applyAction(state, me, candidate.action);
  if (!result.ok) {
    return null;
  }
  return { score: evaluate(result.state, me, skill) - base + candidate.bonus, next: result.state };
}

function followUp(next: BoardState, me: PlayerIndex, skill: BotSkill): number {
  if (next.winner !== null) {
    return 0;
  }
  const base = evaluate(next, me, skill);
  let best = 0;
  for (const action of getLegalActions(next, me)) {
    if (action.type !== "attack") {
      continue;
    }
    const scored = scoreOf(next, me, skill, base, { action, bonus: 0 });
    if (scored !== null && scored.score > best) {
      best = scored.score;
    }
  }
  return best;
}

/** Escolhe a ação simulando cada jogada e comparando a nota do tabuleiro antes e depois. */
export function chooseSearch(
  state: BoardState,
  me: PlayerIndex,
  legal: readonly Action[],
  rng: Rng,
  skill: BotSkill,
): Action {
  const advance: Action = legal.find((action) => action.type === "advancePhase") ?? { type: "advancePhase" };
  const view = redactFor(state, me);
  const base = evaluate(view, me, skill);
  let options: Option[] = [];
  const nexts = new Map<Action, BoardState>();
  for (const candidate of candidatesFor(view, me, legal, skill)) {
    const scored = scoreOf(view, me, skill, base, candidate);
    if (scored === null) {
      continue;
    }
    options.push({ action: candidate.action, score: scored.score });
    nexts.set(candidate.action, scored.next);
  }
  if (skill.foresight && view.phase === "battle") {
    const top = [...options].sort((a, b) => b.score - a.score).slice(0, 6);
    options = options.map((option) => {
      const next = nexts.get(option.action);
      if (next === undefined || !top.includes(option) || option.score <= 0) {
        return option;
      }
      return { action: option.action, score: option.score + 0.7 * followUp(next, me, skill) };
    });
  }
  const noisy = options.map((option) => ({
    action: option.action,
    score: option.score + (skill.noise > 0 ? (rng.next() - 0.5) * 2 * skill.noise : 0),
  }));
  const good = noisy.filter((option) => option.score > 0).sort((a, b) => b.score - a.score);
  if (good.length === 0) {
    return advance;
  }
  if (skill.mistake > 0 && rng.next() < skill.mistake) {
    if (rng.next() < 0.3) {
      return advance;
    }
    const index = Math.min(good.length - 1, Math.floor(rng.next() * good.length));
    return good[index]?.action ?? advance;
  }
  return good[0]?.action ?? advance;
}