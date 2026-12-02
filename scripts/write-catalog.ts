import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG_CARDS, CATALOG_PENDING } from "../src/catalog/cards.ts";
import { cardImage, placeholderSvg } from "../src/catalog/despertar.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cardsDir = resolve(root, "assets/cards");
mkdirSync(cardsDir, { recursive: true });

// Arte final = assets/cards/<id>.webp (o placeholder.webp é só o fallback genérico).
const withArt = new Set(
  readdirSync(cardsDir)
    .filter((file) => file.endsWith(".webp") && file !== "placeholder.webp")
    .map((file) => file.slice(0, -".webp".length)),
);

const toJson = (card: (typeof CATALOG_CARDS)[number]) => ({
  id: card.id,
  name: card.name,
  rarity: card.rarity,
  kind: card.kind,
  ...(card.level !== undefined ? { level: card.level } : {}),
  ...(card.atk !== undefined ? { atk: card.atk } : {}),
  ...(card.def !== undefined ? { def: card.def } : {}),
  ...(card.tags !== undefined ? { tags: card.tags } : {}),
  ...(card.classTag !== undefined ? { class: card.classTag } : {}),
  ...(card.keywords !== undefined ? { keywords: card.keywords } : {}),
  effects: card.effects,
  ...(card.todo !== undefined ? { todo: card.todo } : {}),
  ...(card.flavor !== undefined ? { flavor: card.flavor } : {}),
  image: cardImage(card, withArt.has(card.id)),
});

// Placeholder SVG só para quem ainda não tem arte; quem ganhou .webp perde o .svg.
for (const card of [...CATALOG_CARDS, ...CATALOG_PENDING]) {
  const svg = resolve(cardsDir, `${card.id}.svg`);
  if (withArt.has(card.id)) {
    if (existsSync(svg)) {
      unlinkSync(svg);
    }
  } else {
    writeFileSync(svg, placeholderSvg(card), "utf8");
  }
}

const artIds = [...withArt].sort();
writeFileSync(
  resolve(root, "src/catalog/artIds.ts"),
  `/** Gerado por scripts/write-catalog.ts a partir de assets/cards/*.webp. Não edite à mão. */\nexport const ART_IDS: ReadonlySet<string> = new Set([\n${artIds.map((id) => `  "${id}",`).join("\n")}\n]);\n`,
  "utf8",
);

const document = {
  version: 1,
  publishedAt: "2026-11-30T00:00:00.000Z",
  cards: CATALOG_CARDS.map(toJson),
  pending: CATALOG_PENDING.map(toJson),
};

writeFileSync(resolve(root, "catalog/cards.json"), `${JSON.stringify(document, null, 2)}\n`, "utf8");
console.log(`cartas ${document.cards.length} pendentes ${document.pending.length} com arte ${artIds.length}`);