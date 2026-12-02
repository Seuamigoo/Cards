import { describe, expect, it } from "vitest";
import { deckLayers, drawnCount } from "../../app/src/board/draw";

describe("detecção de compra", () => {
  it("primeiro render não conta como compra", () => {
    expect(drawnCount(null, { deck: 35, hand: 5 })).toBe(0);
  });

  it("deck diminui e mão cresce: compra", () => {
    expect(drawnCount({ deck: 35, hand: 5 }, { deck: 34, hand: 6 })).toBe(1);
    expect(drawnCount({ deck: 35, hand: 5 }, { deck: 33, hand: 7 })).toBe(2);
  });

  it("só jogar carta da mão ou reembaralhar não é compra", () => {
    expect(drawnCount({ deck: 35, hand: 5 }, { deck: 35, hand: 4 })).toBe(0);
    expect(drawnCount({ deck: 35, hand: 5 }, { deck: 35, hand: 5 })).toBe(0);
    expect(drawnCount({ deck: 10, hand: 3 }, { deck: 40, hand: 5 })).toBe(0);
  });

  it("deck que perde cartas sem a mão crescer (descarte do topo) não é compra", () => {
    expect(drawnCount({ deck: 35, hand: 5 }, { deck: 33, hand: 5 })).toBe(0);
  });

  it("mão que ganha carta sem sair do deck (efeito de busca no limbo) não é compra", () => {
    expect(drawnCount({ deck: 35, hand: 5 }, { deck: 35, hand: 6 })).toBe(0);
  });

  it("camadas da pilha 3D acompanham o deck", () => {
    expect(deckLayers(0)).toBe(0);
    expect(deckLayers(1)).toBe(1);
    expect(deckLayers(35)).toBe(12);
    expect(deckLayers(40)).toBe(14);
    expect(deckLayers(200)).toBe(14);
    expect(deckLayers(20)).toBeLessThan(deckLayers(40));
  });
});