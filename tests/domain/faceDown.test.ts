import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions, resolveConfig } from "../../src/domain/index";
import type { BoardState, Card, MonsterCard, MonsterInstance } from "../../src/domain/index";

function monster(id: string, atk: number, def: number, level = 4): MonsterCard {
  return { id, name: id, rarity: "comum", kind: "monster", level, atk, def, tags: ["HUMAN", "WARRIOR"], keywords: [] };
}

function placed(card: MonsterCard, extra: Partial<MonsterInstance> = {}): MonsterInstance {
  return { card, position: "attack", summonedThisTurn: false, changedPositionThisTurn: false, attackedThisTurn: false, ...extra };
}

function board(own: (MonsterInstance | null)[], hand: Card[], foe: (MonsterInstance | null)[] = [null, null, null]): BoardState {
  const config = resolveConfig("classic", { monsterSlots: 3, playerHp: 8000 });
  const player = (id: string, zone: (MonsterInstance | null)[], cards: Card[]) => ({
    id,
    hp: 8000,
    hand: cards,
    deck: [monster("compra", 0, 0, 1)],
    monsterZone: zone,
    spellTrapZone: Array.from({ length: config.spellTrapSlots }, () => null),
    towerZone: null,
    biomeZone: null,
    graveyard: [],
    limbo: [],
    towerSummonedThisTurn: false,
    normalSummonedThisTurn: false,
    lineageDeck: [],
    convergedThisTurn: false,
  });
  return {
    config,
    turn: 3,
    activePlayerIndex: 0,
    phase: "main1",
    winner: null,
    players: [player("lina", own, hand), player("kael", foe, [])],
  };
}

describe("monstro virado para baixo", () => {
  it("oferece baixar virado para baixo (sempre em defesa) além de ataque e defesa", () => {
    const state = board([null, null, null], [monster("guarda", 1200, 1000, 3)]);
    const legal = getLegalActions(state, 0).filter((action) => action.type === "summonMonster" && action.zoneIndex === 0);
    expect(legal.some((action) => action.type === "summonMonster" && action.faceDown === true && action.position === "defense")).toBe(true);
    expect(legal.some((action) => action.type === "summonMonster" && action.faceDown !== true && action.position === "attack")).toBe(true);
  });

  it("baixa virado para baixo, marca faceDown e gasta a invocação normal", () => {
    const state = board([null, null, null], [monster("guarda", 1200, 1000, 3)]);
    const result = applyAction(state, 0, { type: "summonMonster", handIndex: 0, zoneIndex: 1, position: "defense", tributeZoneIndexes: [], faceDown: true });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const slot = result.state.players[0].monsterZone[1];
    expect(slot?.faceDown).toBe(true);
    expect(slot?.position).toBe("defense");
    expect(result.state.players[0].normalSummonedThisTurn).toBe(true);
  });

  it("recusa baixar virado para baixo em ataque", () => {
    const state = board([null, null, null], [monster("guarda", 1200, 1000, 3)]);
    const result = applyAction(state, 0, { type: "summonMonster", handIndex: 0, zoneIndex: 0, position: "attack", tributeZoneIndexes: [], faceDown: true });
    expect(result.ok).toBe(false);
  });

  it("não deixa mudar a posição de um monstro virado para baixo", () => {
    const state = board([placed(monster("guarda", 1200, 1000), { position: "defense", faceDown: true }), null, null], []);
    expect(applyAction(state, 0, { type: "changePosition", zoneIndex: 0 }).ok).toBe(false);
    expect(getLegalActions(state, 0).some((action) => action.type === "changePosition")).toBe(false);
  });

  it("vira para cima no turno seguinte: fica em ataque e revelado", () => {
    const state = board([placed(monster("guarda", 1200, 1000), { position: "defense", faceDown: true }), null, null], []);
    expect(getLegalActions(state, 0).some((action) => action.type === "flipMonster" && action.zoneIndex === 0)).toBe(true);
    const result = applyAction(state, 0, { type: "flipMonster", zoneIndex: 0 });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const slot = result.state.players[0].monsterZone[0];
    expect(slot?.faceDown).toBeUndefined();
    expect(slot?.position).toBe("attack");
  });

  it("não vira no mesmo turno em que foi baixado", () => {
    const state = board([placed(monster("guarda", 1200, 1000), { position: "defense", faceDown: true, summonedThisTurn: true }), null, null], []);
    expect(applyAction(state, 0, { type: "flipMonster", zoneIndex: 0 }).ok).toBe(false);
  });

  it("não vira um monstro que já está virado para cima", () => {
    const state = board([placed(monster("guarda", 1200, 1000)), null, null], []);
    expect(applyAction(state, 0, { type: "flipMonster", zoneIndex: 0 }).ok).toBe(false);
  });

  it("revela o monstro virado para baixo quando ele é atacado e usa a DEF", () => {
    const hidden = placed(monster("escudeiro", 500, 2000), { position: "defense", faceDown: true });
    const state = { ...board([placed(monster("lamina", 1500, 800)), null, null], [], [hidden, null, null]), phase: "battle" as const };
    const result = applyAction(state, 0, { type: "attack", attackerZoneIndex: 0, target: { kind: "monster", zoneIndex: 0 } });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const defender = result.state.players[1].monsterZone[0];
    expect(defender?.faceDown).toBeUndefined();
  });
});

describe("magia jogada ativada ou baixada", () => {
  const spell: Card = { id: "magia-teste", name: "Magia", rarity: "comum", kind: "spell" };

  it("oferece ativar na hora e baixar virada", () => {
    const state = board([null, null, null], [spell]);
    const legal = getLegalActions(state, 0);
    expect(legal.some((action) => action.type === "playSpell" && action.zoneIndex === 0)).toBe(true);
    expect(legal.some((action) => action.type === "setSpellTrap" && action.zoneIndex === 0)).toBe(true);
  });

  it("ativar na hora tira a magia da mão e a resolve (vai para o limbo)", () => {
    const state = board([null, null, null], [spell]);
    const result = applyAction(state, 0, { type: "playSpell", handIndex: 0, zoneIndex: 0 });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const player = result.state.players[0];
    expect(player.hand).toHaveLength(0);
    expect(player.spellTrapZone[0]).toBeNull();
    expect(player.limbo.map((card) => card.id)).toContain("magia-teste");
  });

  it("armadilha só pode ser baixada, nunca ativada da mão", () => {
    const trap: Card = { id: "armadilha-teste", name: "Armadilha", rarity: "comum", kind: "trap" };
    const state = board([null, null, null], [trap]);
    const legal = getLegalActions(state, 0);
    expect(legal.some((action) => action.type === "playSpell")).toBe(false);
    expect(applyAction(state, 0, { type: "playSpell", handIndex: 0, zoneIndex: 0 }).ok).toBe(false);
  });
});