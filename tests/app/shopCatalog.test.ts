import { describe, expect, it } from "vitest";
import { CATALOG_CARDS } from "../../src/catalog/cards";
import { exampleShowcase } from "../../app/src/shell/shopSource";

describe("loja com o catálogo completo", () => {
  it("sem catálogo só tem as duas caixas fixas", () => {
    expect(exampleShowcase().boxes.map((box) => box.id)).toEqual(["caixa-despertar", "caixa-fronteiras"]);
  });

  it("a Caixa Convergência reúne toda carta que as outras caixas não têm, sem repetir", () => {
    const ids = CATALOG_CARDS.map((card) => card.id);
    const boxes = exampleShowcase(ids).boxes;
    expect(boxes.map((box) => box.id)).toContain("caixa-convergencia");
    const all = boxes.flatMap((box) => box.cardIds);
    expect(new Set(all)).toEqual(new Set(ids));
    expect(all.length).toBe(new Set(all).size);
  });
});