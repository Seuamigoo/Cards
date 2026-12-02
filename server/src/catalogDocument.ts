import { CardRegistry } from "../../src/catalog/index";
import type { CardValidationError } from "../../src/catalog/index";
import type { CardRecord } from "@prisma/client";

export function catalogDocument(version: number, publishedAt: string, cards: readonly CardRecord[]): string {
  return JSON.stringify({
    version,
    publishedAt,
    cards: cards.map(toDefinition),
  });
}

export function validateCatalog(json: string): { ok: true } | { ok: false; errors: readonly CardValidationError[] } {
  const parsed = CardRegistry.fromJSON(json);
  if (!parsed.ok) {
    return parsed;
  }
  return { ok: true };
}

function toDefinition(card: CardRecord): Record<string, unknown> {
  return {
    id: card.id,
    name: card.name,
    rarity: card.rarity,
    kind: card.kind,
    ...(card.level !== null ? { level: card.level } : {}),
    ...(card.atk !== null ? { atk: card.atk } : {}),
    ...(card.def !== null ? { def: card.def } : {}),
    ...(card.kind === "monster" ? { tags: monsterTags(card), keywords: readList(card.keywords) } : {}),
    ...(card.race !== null && card.race.length > 0 ? { race: card.race } : {}),
    ...(card.cardClass !== null ? { class: card.cardClass } : {}),
    ...(card.flavor !== null && card.flavor.length > 0 ? { flavor: card.flavor } : {}),
    ...(readList(card.effects).length > 0 ? { effects: readList(card.effects) } : {}),
    ...(card.imagePath !== null ? { image: { src: card.imagePath, alt: card.name } } : {}),
  };
}

/** Monstro guarda Raça e Classe em `tags` (ex.: ["HUMAN","WARRIOR"]), sem repetir. */
function monsterTags(card: CardRecord): string[] {
  const tags: string[] = [];
  for (const tag of [...readList(card.tags), card.race, card.cardClass]) {
    if (typeof tag === "string" && tag.length > 0 && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  return tags;
}

function readList(value: string | null): unknown[] {
  if (value === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
