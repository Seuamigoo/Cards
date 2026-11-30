import { describe, expect, it } from "vitest";
import { applyAction, effectiveAttack, resolveConfig } from "../../src/domain/index";
import { effectiveDefense } from "../../src/domain/effects";
import type { BoardState, Card, MonsterCard, MonsterInstance, SpellCard, TowerInstance } from "../../src/domain/index";

function monster(id: string, atk: number, def: number, tags: readonly string[], level = 4): MonsterCard {
  return { id, name: id, rarity: "comum", kind: "monster", level, atk, def, tags, keywords: [] };
}

function spell(id: string): SpellCard {
  return { id, name: id, rarity: "comum", kind: "spell" };
}

function placed(card: MonsterCard): MonsterInstance {
  return { card, position: "attack", summonedThisTurn: false, changedPositionThisTurn: false, attackedThisTurn: false };
}

function tower(id: string, def = 2000): TowerInstance {
  return { card: { id, name: id, rarity: "rara", kind: "tower", def }, defBonus: 0 };
}

interface Side {
  readonly zone?: (MonsterInstance | null)[];
  readonly hand?: Card[];
  readonly spells?: (SpellCard | null)[];
  readonly deck?: Card[];
  readonly tower?: TowerInstance | null;
  readonly lineage?: MonsterCard[];
}

function board(own: Side, enemy: Side = {}, phase: BoardState["phase"] = "main1"): BoardState {
  const config = resolveConfig("classic", { monsterSlots: 3, playerHp: 8000, enableConvergence: true });
  const player = (id: string, side: Side) => ({
    id,
    hp: 8000,
    hand: side.hand ?? [],
    deck: side.deck ?? [monster("compra-1", 0, 0, ["HUMAN", "WARRIOR"], 1), monster("compra-2", 0, 0, ["HUMAN", "WARRIOR"], 1)],
    monsterZone: [...(side.zone ?? []), null, null, null].slice(0, 3),
    spellTrapZone: [...(side.spells ?? []), null, null, null, null, null, null].slice(0, config.spellTrapSlots),
    towerZone: side.tower ?? null,
    biomeZone: null,
    graveyard: [],
    limbo: [],
    towerSummonedThisTurn: false,
    normalSummonedThisTurn: false,
    lineageDeck: side.lineage ?? [],
    convergedThisTurn: false,
  });
  return { config, turn: 2, activePlayerIndex: 0, phase, winner: null, players: [player("lina", own), player("kael", enemy)] };
}

function run(state: BoardState, action: Parameters<typeof applyAction>[2]): BoardState {
  const result = applyAction(state, 0, action);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.state;
}

const activate = { type: "activateSpellTrap" as const, zoneIndex: 0 };

describe("efeitos ligados dos lotes 2 a 5", () => {
  it("magias de cura, dano e compra resolvem ao ativar", () => {
    expect(run(board({ spells: [spell("atadura-de-pano")] }), activate).players[0].hp).toBe(8400);
    expect(run(board({ spells: [spell("faisca-rasteira")] }), activate).players[1].hp).toBe(7700);
    const drawn = run(board({ spells: [spell("reconhecimento")] }), activate);
    expect(drawn.players[0].hand).toHaveLength(2);
    expect(drawn.players[0].limbo.map((card) => card.id)).toEqual(["reconhecimento"]);
  });

  it("magias com condição de tag usam o valor maior só quando a condição vale", () => {
    expect(run(board({ spells: [spell("bencao-celeste")] }), activate).players[0].hp).toBe(8600);
    const angel = placed(monster("anjo", 1000, 1000, ["ANGEL", "CLERIC"]));
    expect(run(board({ spells: [spell("bencao-celeste")], zone: [angel] }), activate).players[0].hp).toBe(9200);
    const abyssal = placed(monster("abissal", 1000, 1000, ["ABYSSAL", "MAGE"]));
    expect(run(board({ spells: [spell("pressao-das-profundezas")], zone: [abyssal] }), activate).players[1].hp).toBe(7200);
    const oneBeast = board({ spells: [spell("chamado-da-matilha")], zone: [placed(monster("b1", 1000, 1000, ["BEAST", "WARRIOR"]))] });
    expect(run(oneBeast, activate).players[0].hand).toHaveLength(0);
    const twoBeasts = board({
      spells: [spell("chamado-da-matilha")],
      zone: [placed(monster("b1", 1000, 1000, ["BEAST", "WARRIOR"])), placed(monster("b2", 1000, 1000, ["BEAST", "WARRIOR"]))],
    });
    expect(run(twoBeasts, activate).players[0].hand).toHaveLength(2);
  });

  it("magias de bônus de ATK valem até o fim do turno", () => {
    const human = placed(monster("humano", 1000, 1000, ["HUMAN", "WARRIOR"]));
    const beast = placed(monster("besta", 1000, 1000, ["BEAST", "WARRIOR"]));
    const sworn = run(board({ spells: [spell("juramento-da-cidadela")], zone: [human, beast] }), activate);
    expect(effectiveAttack(sworn.players[0], 0)).toBe(1300);
    expect(effectiveAttack(sworn.players[0], 1)).toBe(1300);
    expect(effectiveAttack(run(board({ spells: [spell("juramento-da-cidadela")], zone: [beast] }), activate).players[0], 0)).toBe(1000);
    const swarm = [placed(monster("s1", 500, 500, ["SWARM", "WARRIOR"])), placed(monster("s2", 500, 500, ["SWARM", "WARRIOR"])), beast];
    const furious = run(board({ spells: [spell("enxame-furioso")], zone: swarm }), activate);
    expect(effectiveAttack(furious.players[0], 0)).toBe(700);
    expect(effectiveAttack(furious.players[0], 2)).toBe(1000);
    const ended = run({ ...run(board({ spells: [spell("clamor-de-guerra")], zone: [beast] }), activate), phase: "main2" }, { type: "advancePhase" });
    expect(effectiveAttack(ended.players[0], 0)).toBe(1000);
  });

  it("efeitos de invocação novos: dreno, cura condicional e compra", () => {
    const erelim = run(board({ hand: [monster("erelim-o-renegado", 2300, 2100, ["DEMON", "ANGEL", "WARRIOR"], 4)] }), {
      type: "summonMonster",
      handIndex: 0,
      zoneIndex: 0,
      position: "attack",
      tributeZoneIndexes: [],
    });
    expect(erelim.players[0].hp).toBe(8400);
    expect(erelim.players[1].hp).toBe(7600);
    const oracle = monster("oraculo-de-engrenagens", 1700, 2000, ["AUTOMATON", "CLERIC"], 4);
    const summon = { type: "summonMonster" as const, handIndex: 0, zoneIndex: 1, position: "attack" as const, tributeZoneIndexes: [] };
    expect(run(board({ hand: [oracle] }), summon).players[0].hp).toBe(8000);
    expect(run(board({ hand: [oracle], zone: [placed(monster("auto", 1000, 1000, ["AUTOMATON", "WARRIOR"]))] }), summon).players[0].hp).toBe(8600);
  });

  it("Mestiço invocado por Convergência dispara o efeito de entrada", () => {
    const tormenta = { ...monster("tormenta-das-profundezas", 2400, 2000, ["ELEMENTAL", "ABYSSAL", "MAGE"], 7), rarity: "epica" as const };
    const state = board(
      {
        zone: [placed(monster("elemental", 1000, 1000, ["ELEMENTAL", "WARRIOR"])), placed(monster("abissal", 1000, 1000, ["ABYSSAL", "WARRIOR"]))],
        lineage: [tormenta],
      },
      { zone: [placed(monster("alvo", 1500, 1000, ["HUMAN", "WARRIOR"]))] },
    );
    const after = run(state, { type: "converge", lineageIndex: 0, zoneIndex: 2, position: "attack", materialZoneIndexes: [0, 1] });
    expect(after.players[0].monsterZone[2]?.card.id).toBe("tormenta-das-profundezas");
    expect(effectiveAttack(after.players[1], 0)).toBe(1100);
  });

  it("Torres novas dão bônus de Raça aos seus monstros", () => {
    const dragon = placed(monster("dragao", 1500, 1000, ["DRAGON", "WARRIOR"]));
    expect(effectiveAttack(board({ zone: [dragon], tower: tower("ninho-de-brasas") }).players[0], 0)).toBe(1700);
    const swarm = placed(monster("enxame", 1000, 1000, ["SWARM", "WARRIOR"]));
    const hive = board({ zone: [swarm], tower: tower("colmeia-viva") });
    expect(effectiveAttack(hive.players[0], 0)).toBe(1100);
    expect(effectiveDefense(hive.players[0], 0)).toBe(1100);
  });
});

describe("Dragão Brasa opção B", () => {
  const filhote = (): MonsterCard => monster("filhote-de-brasa", 1100, 900, ["DRAGON", "WARRIOR"], 3);
  const dragon = (): MonsterCard => ({ ...monster("dragao-brasa", 2100, 2200, ["DRAGON", "WARRIOR"], 7), rarity: "epica", keywords: ["perfurar"] });

  function fused(): BoardState {
    return run(board({ zone: [placed(filhote()), placed(filhote()), placed(filhote())], hand: [dragon(), dragon()] }), {
      type: "fuseBrasa",
      handIndex: 0,
      zoneIndex: 1,
      position: "attack",
      materialZoneIndexes: [0, 1, 2],
    });
  }

  it("entra sem tributo nem invocação normal, com enjoo, +300 por Filhote e só 1 por turno", () => {
    const state = fused();
    const slot = state.players[0].monsterZone[1];
    expect(slot?.card.id).toBe("dragao-brasa");
    expect(slot?.summonedThisTurn).toBe(true);
    expect(slot?.materials).toHaveLength(3);
    expect(state.players[0].normalSummonedThisTurn).toBe(false);
    expect(effectiveAttack(state.players[0], 1)).toBe(3000);
    expect(state.players[0].monsterZone.filter((zone) => zone !== null)).toHaveLength(1);
    expect(applyAction(state, 0, { type: "fuseBrasa", handIndex: 0, zoneIndex: 0, position: "attack", materialZoneIndexes: [0, 1, 2] }).ok).toBe(false);
  });

  it("Perfurar causa dano contra monstro em Defesa", () => {
    const state = fused();
    const wall = { ...placed(monster("muro", 0, 2000, ["HUMAN", "WARRIOR"])), position: "defense" as const };
    const ready: BoardState = {
      ...state,
      phase: "battle",
      players: [
        { ...state.players[0], monsterZone: state.players[0].monsterZone.map((zone) => (zone === null ? null : { ...zone, summonedThisTurn: false })) },
        { ...state.players[1], monsterZone: [wall, null, null] },
      ],
    };
    const hit = run(ready, { type: "attack", attackerZoneIndex: 1, target: { kind: "monster", zoneIndex: 0 } });
    expect(hit.players[1].hp).toBe(7000);
  });

  it("ao virar tributo na própria zona, o Filhote vai pro Limbo e não fica perdido", () => {
    const state = fused();
    const big = monster("gigante", 2500, 2000, ["HUMAN", "WARRIOR"], 6);
    const ready: BoardState = { ...state, players: [{ ...state.players[0], hand: [big] }, state.players[1]] };
    const after = run(ready, { type: "summonMonster", handIndex: 0, zoneIndex: 1, position: "attack", tributeZoneIndexes: [1] });
    expect(after.players[0].monsterZone[1]?.card.id).toBe("gigante");
    expect(after.players[0].limbo.map((card) => card.id).sort()).toEqual(["dragao-brasa", "filhote-de-brasa", "filhote-de-brasa", "filhote-de-brasa"]);
  });

  it("ao virar tributo de outra zona, 1 Filhote volta em Defesa sem contar como invocação", () => {
    const state = fused();
    const big = monster("gigante", 2500, 2000, ["HUMAN", "WARRIOR"], 6);
    const ready: BoardState = { ...state, players: [{ ...state.players[0], hand: [big] }, state.players[1]] };
    const after = run(ready, { type: "summonMonster", handIndex: 0, zoneIndex: 0, position: "attack", tributeZoneIndexes: [1] });
    expect(after.players[0].monsterZone[0]?.card.id).toBe("gigante");
    expect(after.players[0].monsterZone[1]).toMatchObject({ card: { id: "filhote-de-brasa" }, position: "defense" });
    expect(after.players[0].limbo.map((card) => card.id).sort()).toEqual(["dragao-brasa", "filhote-de-brasa", "filhote-de-brasa"]);
    expect(after.players[0].hp).toBe(8000);
    expect(after.players[1].hp).toBe(8000);
  });

  it("como material de Convergência, devolve o Filhote fora da zona do Mestiço", () => {
    const state = fused();
    const kaelthar = { ...monster("draconato-kaelthar", 2400, 2000, ["HUMAN", "DRAGON", "WARRIOR"], 7), rarity: "epica" as const };
    const human = placed(monster("humano", 1000, 1000, ["HUMAN", "WARRIOR"]));
    const ready: BoardState = {
      ...state,
      players: [{ ...state.players[0], monsterZone: [human, state.players[0].monsterZone[1] ?? null, null], lineageDeck: [kaelthar] }, state.players[1]],
    };
    const after = run(ready, { type: "converge", lineageIndex: 0, zoneIndex: 2, position: "attack", materialZoneIndexes: [0, 1] });
    expect(after.players[0].monsterZone[2]?.card.id).toBe("draconato-kaelthar");
    expect(after.players[0].monsterZone[1]).toMatchObject({ card: { id: "filhote-de-brasa" }, position: "defense" });
    expect(after.players[0].limbo.map((card) => card.id).sort()).toEqual(["dragao-brasa", "filhote-de-brasa", "filhote-de-brasa", "humano"]);
  });
});
