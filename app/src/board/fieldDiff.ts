import type { BoardState, Card, PlayerIndex } from "../../../src/domain/index";

/** Foto do campo entre dois renders, para saber o que apareceu ou foi virado. */
export interface FieldSnapshot {
  readonly monsters: readonly (readonly (string | null)[])[];
  readonly spells: readonly (readonly (string | null)[])[];
  readonly towers: readonly (string | null)[];
  readonly biomes: readonly (string | null)[];
  readonly hand: readonly number[];
  readonly limbo: readonly number[];
  readonly limboLast: readonly (Card | null)[];
}

export type FieldChange =
  | { readonly kind: "appear"; readonly zone: "monster" | "spell" | "tower" | "biome"; readonly player: PlayerIndex; readonly zoneIndex: number }
  | { readonly kind: "flip"; readonly player: PlayerIndex; readonly zoneIndex: number }
  | { readonly kind: "cast"; readonly player: PlayerIndex; readonly card: Card };

function idOf(card: Card): string {
  return card.instanceId ?? card.id;
}

export function snapshotField(state: BoardState): FieldSnapshot {
  return {
    monsters: state.players.map((player) =>
      player.monsterZone.map((slot) => (slot === null ? null : `${idOf(slot.card)}|${slot.faceDown === true ? "down" : "up"}`)),
    ),
    spells: state.players.map((player) => player.spellTrapZone.map((slot) => (slot === null ? null : idOf(slot)))),
    towers: state.players.map((player) => (player.towerZone === null ? null : idOf(player.towerZone.card))),
    biomes: state.players.map((player) => (player.biomeZone === null ? null : idOf(player.biomeZone))),
    hand: state.players.map((player) => player.hand.length),
    limbo: state.players.map((player) => player.limbo.length),
    limboLast: state.players.map((player) => player.limbo[player.limbo.length - 1] ?? null),
  };
}

/** Compara dois renders: cartas que entraram no campo, monstros virados para cima e magias lançadas. */
export function diffField(previous: FieldSnapshot | null, next: FieldSnapshot): readonly FieldChange[] {
  if (previous === null) {
    return [];
  }
  const changes: FieldChange[] = [];
  for (const player of [0, 1] as const) {
    let entered = false;
    next.monsters[player]?.forEach((key, zoneIndex) => {
      const before = previous.monsters[player]?.[zoneIndex] ?? null;
      if (key === null || key === before) {
        return;
      }
      const [id, face] = key.split("|");
      const [beforeId, beforeFace] = (before ?? "").split("|");
      if (before !== null && id === beforeId && beforeFace === "down" && face === "up") {
        changes.push({ kind: "flip", player, zoneIndex });
        return;
      }
      if (before === null || id !== beforeId) {
        entered = true;
        changes.push({ kind: "appear", zone: "monster", player, zoneIndex });
      }
    });
    next.spells[player]?.forEach((key, zoneIndex) => {
      if (key !== null && key !== (previous.spells[player]?.[zoneIndex] ?? null)) {
        entered = true;
        changes.push({ kind: "appear", zone: "spell", player, zoneIndex });
      }
    });
    if (next.towers[player] !== null && next.towers[player] !== previous.towers[player]) {
      entered = true;
      changes.push({ kind: "appear", zone: "tower", player, zoneIndex: 0 });
    }
    if (next.biomes[player] !== null && next.biomes[player] !== previous.biomes[player]) {
      entered = true;
      changes.push({ kind: "appear", zone: "biome", player, zoneIndex: 0 });
    }
    const handDrop = (previous.hand[player] ?? 0) - (next.hand[player] ?? 0);
    const limboGain = (next.limbo[player] ?? 0) - (previous.limbo[player] ?? 0);
    const last = next.limboLast[player] ?? null;
    if (!entered && handDrop > 0 && limboGain > 0 && last !== null && last.kind === "spell") {
      changes.push({ kind: "cast", player, card: last });
    }
  }
  return changes;
}

let lastSnapshot: FieldSnapshot | null = null;

export function resetFieldTracking(): void {
  lastSnapshot = null;
}

/** Devolve o que mudou no campo desde o último render e guarda a foto atual. */
export function trackField(state: BoardState): readonly FieldChange[] {
  const next = snapshotField(state);
  const changes = diffField(lastSnapshot, next);
  lastSnapshot = next;
  return changes;
}
