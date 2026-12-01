import { describe, expect, it } from "vitest";
import catalogFile from "../../catalog/cards.json";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { ART_IDS } from "../../src/catalog/artIds";
import { CardRegistry } from "../../src/catalog/index";
import { CATALOG_CARDS } from "../../src/catalog/cards";
import { CARD_SCRIPTS } from "../../src/domain/cardScripts";

const ASSETS = resolve(__dirname, "../../assets/cards");
const ATK_CAP: Readonly<Record<number, number>> = { 1: 1200, 2: 1200, 3: 1800, 4: 1800, 5: 2500, 6: 2500, 7: 3000, 8: 3000 };
const KEYWORD_TEXT: Readonly<Record<string, string>> = {
  impeto: "Ímpeto.",
  provocar: "Provocar.",
  perfurar: "Perfurar.",
  ataqueTorre: "Pode atacar a Torre inimiga mesmo havendo monstros inimigos.",
};

function loadRegistry(): CardRegistry {
  const loaded = CardRegistry.fromJSON(JSON.stringify(catalogFile));
  if (!loaded.ok) {
    throw new Error(JSON.stringify(loaded.errors));
  }
  return loaded.registry;
}

describe("catálogo com as 224 cartas aprovadas", () => {
  it("tem 224 cartas, ids únicos e o JSON gerado bate com as fontes em TypeScript", () => {
    const registry = loadRegistry();
    expect(CATALOG_CARDS).toHaveLength(224);
    expect(registry.all()).toHaveLength(224);
    expect(new Set(CATALOG_CARDS.map((card) => card.id)).size).toBe(224);
    expect(catalogFile.cards.map((card) => card.id)).toEqual(CATALOG_CARDS.map((card) => card.id));
  });

  it("respeita a curva de ATK por Nível", () => {
    const registry = loadRegistry();
    const outside = registry
      .byKind("monster")
      .flatMap((card) => (card.kind === "monster" && card.atk > (ATK_CAP[card.level] ?? 0) ? [`${card.id} Nv ${card.level} ATK ${card.atk}`] : []));
    expect(outside).toEqual([]);
  });

  it("traz o Dragão Brasa na opção B", () => {
    const dragon = loadRegistry().get("dragao-brasa");
    expect(dragon).toMatchObject({ kind: "monster", rarity: "epica", level: 7, atk: 2100, def: 2200, keywords: ["perfurar"] });
    const printed = catalogFile.cards.find((card) => card.id === "dragao-brasa");
    expect(printed?.effects.every((effect) => effect.implemented)).toBe(true);
  });

  it("aceita cartas sem habilidade (vanilla) com texto de história", () => {
    const vanilla = CATALOG_CARDS.filter((card) => card.kind === "monster" && card.effects.length === 0);
    expect(vanilla.length).toBeGreaterThan(60);
    for (const card of vanilla) {
      expect(card.keywords ?? []).toEqual([]);
      expect(card.flavor?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it("só marca implemented quando há script no motor ou palavra-chave", () => {
    const wrong: string[] = [];
    for (const card of CATALOG_CARDS) {
      const keywordTexts = new Set((card.keywords ?? []).map((keyword) => KEYWORD_TEXT[keyword]));
      const scripted = CARD_SCRIPTS[card.id] !== undefined;
      for (const effect of card.effects) {
        if (effect.implemented && !scripted && !keywordTexts.has(effect.text)) {
          wrong.push(`${card.id}: ${effect.text}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    const orphanScripts = Object.keys(CARD_SCRIPTS).filter((id) => !CATALOG_CARDS.some((card) => card.id === id));
    expect(orphanScripts).toEqual([]);
  });

  it("aponta para a arte final .webp quando existe e para o placeholder .svg quando não", () => {
    for (const card of loadRegistry().all()) {
      const file = `${card.id}.${ART_IDS.has(card.id) ? "webp" : "svg"}`;
      expect(card.image?.src).toBe(`assets/cards/${file}`);
      expect(existsSync(resolve(ASSETS, file)), file).toBe(true);
    }
  });

  it("ART_IDS bate com os .webp de assets/cards (sem contar o placeholder)", () => {
    const onDisk = readdirSync(ASSETS)
      .filter((file) => file.endsWith(".webp") && file !== "placeholder.webp")
      .map((file) => file.slice(0, -".webp".length))
      .sort();
    expect([...ART_IDS].sort()).toEqual(onDisk);
  });

  it("tem os 12 biomas, com a Caldeira Rubra dos Demônios e as Ilhas Flutuantes sem perda de DEF", () => {
    const registry = loadRegistry();
    expect(registry.byKind("biome")).toHaveLength(12);
    expect(CATALOG_CARDS.filter((card) => card.kind === "biome")).toHaveLength(12);
    const caldeira = CATALOG_CARDS.find((card) => card.id === "caldeira-rubra");
    expect(caldeira?.effects[0]).toEqual({
      text: "Todos os Demônios ganham +200 ATK. Todos os Elfos perdem 200 ATK.",
      implemented: true,
    });
    expect(caldeira?.flavor).toContain("enxofre");
    const ilhas = CATALOG_CARDS.find((card) => card.id === "ilhas-flutuantes");
    expect(ilhas?.effects[0]?.text).toContain("+300 ATK");
    expect(ilhas?.effects[0]?.text).toContain("terrestres");
    expect(ilhas?.effects[0]?.text).not.toContain("DEF");
    expect(ilhas?.effects[0]?.implemented).toBe(true);
    expect(registry.get("grande-templo-oficina")?.name).toBe("Grande Templo-Oficina");
    for (const card of CATALOG_CARDS.filter((entry) => entry.kind === "biome")) {
      expect(card.effects.every((effect) => effect.implemented)).toBe(true);
    }
  });
});
