import { describe, expect, it } from "vitest";
import { applyAction, effectiveAttack, resolveConfig } from "../../src/domain/index";
import { effectiveDefense, isTerrestrial } from "../../src/domain/effects";
import type { BiomeCard, BoardState, Card, MonsterCard, MonsterInstance } from "../../src/domain/index";

function monster(id: string, atk: number, def: number, tags: readonly string[], level = 4): MonsterCard {
  return { id, name: id, rarity: "comum", kind: "monster", level, atk, def, tags, keywords: [] };
}

function biome(id: string): BiomeCard {
  return { id, name: id, rarity: "incomum", kind: "biome" };
}

function placed(card: MonsterCard): MonsterInstance {
  return { card, position: "attack", summonedThisTurn: false, changedPositionThisTurn: false, attackedThisTurn: false };
}

interface Side {
  readonly zone?: (MonsterInstance | null)[];
  readonly hand?: Card[];
  readonly biome?: BiomeCard | null;
}

function board(own: Side, enemy: Side = {}): BoardState {
  const config = resolveConfig("classic", { monsterSlots: 6, playerHp: 8000 });
  const player = (id: string, side: Side) => ({
    id,
    hp: 8000,
    hand: side.hand ?? [],
    deck: [monster("compra-1", 0, 0, ["HUMAN", "WARRIOR"], 1)],
    monsterZone: [...(side.zone ?? []), null, null, null, null, null, null].slice(0, 6),
    spellTrapZone: [null, null, null, null, null, null].slice(0, config.spellTrapSlots),
    towerZone: null,
    biomeZone: side.biome ?? null,
    graveyard: [],
    limbo: [],
    towerSummonedThisTurn: false,
    normalSummonedThisTurn: false,
    lineageDeck: [],
    convergedThisTurn: false,
  });
  return { config, turn: 2, activePlayerIndex: 0, phase: "main1", winner: null, players: [player("lina", own), player("kael", enemy)] };
}

function run(state: BoardState, action: Parameters<typeof applyAction>[2], playerIndex: 0 | 1 = 0): BoardState {
  const result = applyAction(state, playerIndex, action);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.state;
}

const human = (): MonsterInstance => placed(monster("humano", 1000, 1200, ["HUMAN", "WARRIOR"]));
const dragon = (): MonsterInstance => placed(monster("dragao", 1500, 1000, ["DRAGON", "WARRIOR"]));
const angel = (): MonsterInstance => placed(monster("anjo", 1400, 1400, ["ANGEL", "CLERIC"]));
const elemental = (): MonsterInstance => placed(monster("elemental", 1600, 1000, ["ELEMENTAL", "MAGE"]));
const demon = (): MonsterInstance => placed(monster("demonio", 1800, 1000, ["DEMON", "WARRIOR"]));
const elf = (): MonsterInstance => placed(monster("elfo", 1500, 1000, ["ELF", "ARCHER"]));
const dwarf = (): MonsterInstance => placed(monster("anao", 1000, 1600, ["DWARF", "WARRIOR"]));
const beast = (): MonsterInstance => placed(monster("besta", 1400, 1000, ["BEAST", "WARRIOR"]));
const undead = (): MonsterInstance => placed(monster("morto", 1200, 1000, ["UNDEAD", "WARRIOR"]));
const kaelthar = (): MonsterInstance => placed(monster("mestico-dragao", 2000, 1800, ["HUMAN", "DRAGON", "WARRIOR"]));

describe("isTerrestrial", () => {
  it("exclui Dragão, Anjo e Elemental, inclusive em Mestiços", () => {
    expect(isTerrestrial(["HUMAN", "WARRIOR"])).toBe(true);
    expect(isTerrestrial(["DWARF", "BEAST", "WARRIOR"])).toBe(true);
    expect(isTerrestrial(["DRAGON", "WARRIOR"])).toBe(false);
    expect(isTerrestrial(["ANGEL", "CLERIC"])).toBe(false);
    expect(isTerrestrial(["ELEMENTAL", "MAGE"])).toBe(false);
    expect(isTerrestrial(["HUMAN", "DRAGON", "WARRIOR"])).toBe(false);
    expect(isTerrestrial(["DEMON", "ANGEL", "WARRIOR"])).toBe(false);
  });
});

describe("efeitos de bioma", () => {
  it("afetam os dois lados do campo", () => {
    const state = board({ zone: [human()], biome: biome("fossa-abissal") }, { zone: [human()] });
    expect(effectiveAttack(state.players[0], 0, state.players[1])).toBe(800);
    expect(effectiveAttack(state.players[1], 0, state.players[0])).toBe(800);
  });

  it("aplica modificadores de ATK e DEF por raça e soma os dois biomas ativos", () => {
    const state = board(
      { zone: [human(), dwarf(), beast()], biome: biome("planicie-dourada") },
      { zone: [human()], biome: biome("pico-gelido") },
    );
    expect(effectiveDefense(state.players[0], 0, state.players[1])).toBe(1400);
    expect(effectiveDefense(state.players[1], 0, state.players[0])).toBe(1400);
    expect(effectiveDefense(state.players[0], 1, state.players[1])).toBe(1800);
    expect(effectiveAttack(state.players[0], 2, state.players[1])).toBe(1200);
    const stacked = board(
      { zone: [human()], biome: biome("planicie-dourada") },
      { zone: [human()], biome: biome("planicie-dourada") },
    );
    expect(effectiveDefense(stacked.players[0], 0, stacked.players[1])).toBe(1600);
  });

  it("nas Ilhas Flutuantes, Dragões ganham +300 e só os terrestres perdem 100 ATK, sem perda de DEF", () => {
    const state = board({
      zone: [dragon(), human(), angel(), elemental(), kaelthar()],
      biome: biome("ilhas-flutuantes"),
    });
    const foe = state.players[1];
    expect(effectiveAttack(state.players[0], 0, foe)).toBe(1800);
    expect(effectiveAttack(state.players[0], 1, foe)).toBe(900);
    expect(effectiveAttack(state.players[0], 2, foe)).toBe(1400);
    expect(effectiveAttack(state.players[0], 3, foe)).toBe(1600);
    expect(effectiveAttack(state.players[0], 4, foe)).toBe(2300);
    expect(effectiveDefense(state.players[0], 0, foe)).toBe(1000);
    expect(effectiveDefense(state.players[0], 1, foe)).toBe(1200);
  });

  it("a Caldeira Rubra reforça Demônios, não Dragões", () => {
    const state = board({ zone: [demon(), dragon(), elf()], biome: biome("caldeira-rubra") });
    const foe = state.players[1];
    expect(effectiveAttack(state.players[0], 0, foe)).toBe(2000);
    expect(effectiveAttack(state.players[0], 1, foe)).toBe(1500);
    expect(effectiveAttack(state.players[0], 2, foe)).toBe(1300);
  });

  it("substitui o bioma do jogador (1 por lado) e deixa o do oponente ativo", () => {
    const start = board(
      { zone: [undead(), angel()], hand: [biome("planicie-dourada")], biome: biome("pantano-das-lapides") },
      { zone: [undead()], biome: biome("pantano-das-lapides") },
    );
    expect(effectiveAttack(start.players[0], 0, start.players[1])).toBe(1600);
    expect(effectiveAttack(start.players[0], 1, start.players[1])).toBe(1000);
    const after = run(start, { type: "playBiome", handIndex: 0 });
    expect(after.players[0].biomeZone?.id).toBe("planicie-dourada");
    expect(after.players[0].limbo.map((card) => card.id)).toEqual(["pantano-das-lapides"]);
    expect(after.players[1].biomeZone?.id).toBe("pantano-das-lapides");
    expect(effectiveAttack(after.players[0], 0, after.players[1])).toBe(1400);
    expect(effectiveAttack(after.players[0], 1, after.players[1])).toBe(1200);
    expect(effectiveAttack(after.players[1], 0, after.players[0])).toBe(1400);
  });

  it("o dano de combate usa o ATK já modificado pelo bioma", () => {
    const state: BoardState = {
      ...board({ zone: [human()], biome: biome("fossa-abissal") }),
      phase: "battle",
    };
    const hit = run(state, { type: "attack", attackerZoneIndex: 0, target: { kind: "player" } });
    expect(hit.players[1].hp).toBe(7200);
  });
});
