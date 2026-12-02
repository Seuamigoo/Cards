import { describe, expect, it } from "vitest";
import {
  CLASS_OPTIONS,
  RACE_OPTIONS,
  changeKind,
  emptyForm,
  filterCards,
  formFromCard,
  formToBody,
  imageProblem,
  previewCard,
  previewCopy,
  serverFormErrors,
  validateForm,
  visibleFields,
} from "../../app/src/admin/cardForm";
import type { CardFormState } from "../../app/src/admin/cardForm";

function monster(patch: Partial<CardFormState> = {}): CardFormState {
  return { ...emptyForm("monster"), name: "Lâmina de Teste", race: "HUMAN", cardClass: "WARRIOR", level: "4", atk: "1500", def: "1200", ...patch };
}

describe("campos visíveis por tipo", () => {
  it("monstro mostra tudo, Torre só Raça e DEF, magia/armadilha/Bioma sem stats", () => {
    expect(visibleFields("monster")).toEqual({ race: true, cardClass: true, level: true, atk: true, def: true });
    expect(visibleFields("tower")).toEqual({ race: true, cardClass: false, level: false, atk: false, def: true });
    for (const kind of ["spell", "trap", "biome"] as const) {
      expect(visibleFields(kind)).toEqual({ race: false, cardClass: false, level: false, atk: false, def: false });
    }
  });

  it("Raça e Classe usam as tags do catálogo, separadas", () => {
    expect(CLASS_OPTIONS).toEqual(["ARCHER", "ASSASSIN", "CLERIC", "MAGE", "WARRIOR"]);
    expect(RACE_OPTIONS).toContain("DRAGON");
    expect(RACE_OPTIONS).not.toContain("WARRIOR");
    expect(RACE_OPTIONS.length + CLASS_OPTIONS.length).toBe(17);
  });

  it("trocar o tipo limpa o que o novo tipo não usa", () => {
    const tower = changeKind(monster(), "tower");
    expect(tower).toMatchObject({ kind: "tower", race: "HUMAN", cardClass: "", level: "", atk: "", def: "1200" });
    const spell = changeKind(tower, "spell");
    expect(spell).toMatchObject({ kind: "spell", race: "", level: "", atk: "", def: "" });
  });
});

describe("validação de forma", () => {
  it("aceita monstro completo e exige nível de 1 a 8", () => {
    expect(validateForm(monster())).toEqual({});
    expect(validateForm(monster({ level: "0" }))).toHaveProperty("level");
    expect(validateForm(monster({ level: "9" }))).toHaveProperty("level");
    expect(validateForm(monster({ level: "8" }))).toEqual({});
    expect(validateForm(monster({ atk: "" }))).toHaveProperty("atk");
    expect(validateForm(monster({ race: "" }))).toHaveProperty("race");
    expect(validateForm(monster({ cardClass: "" }))).toHaveProperty("cardClass");
  });

  it("Torre sem ATK e com DEF", () => {
    const tower = { ...emptyForm("tower"), name: "Bastião", def: "1800" };
    expect(validateForm(tower)).toEqual({});
    expect(validateForm({ ...tower, atk: "500" })).toEqual({ atk: "Torre não tem ATK." });
    expect(validateForm({ ...tower, def: "" })).toHaveProperty("def");
  });

  it("magia sem stats", () => {
    const spell = { ...emptyForm("spell"), name: "Faísca" };
    expect(validateForm(spell)).toEqual({});
    expect(validateForm({ ...spell, level: "3" })).toHaveProperty("level");
    expect(validateForm({ ...spell, atk: "100" })).toHaveProperty("atk");
    expect(validateForm({ ...spell, def: "100" })).toHaveProperty("def");
  });

  it("flavor até 200 e efeito até 500 caracteres; arte png/jpg/webp até 2 MB", () => {
    expect(validateForm(monster({ flavor: "x".repeat(201) }))).toHaveProperty("flavor");
    expect(validateForm(monster({ effects: ["x".repeat(501)] }))).toHaveProperty("effects");
    expect(imageProblem({ type: "image/webp", size: 1000 })).toBeNull();
    expect(imageProblem({ type: "image/gif", size: 1000 })).not.toBeNull();
    expect(imageProblem({ type: "image/png", size: 2 * 1024 * 1024 + 1 })).toBe("Imagem acima de 2 MB.");
  });
});

describe("formulário para o corpo da API", () => {
  it("monstro: efeitos em lista e tags com Raça e Classe", () => {
    const body = formToBody(monster({ effects: ["Compre 1 carta.", "  ", "Ganhe +200 ATK."], flavor: " Firme. " }));
    expect(body).toEqual({
      name: "Lâmina de Teste",
      kind: "monster",
      rarity: "comum",
      status: "draft",
      level: 4,
      atk: 1500,
      def: 1200,
      race: "HUMAN",
      class: "WARRIOR",
      tags: ["HUMAN", "WARRIOR"],
      effects: [{ text: "Compre 1 carta." }, { text: "Ganhe +200 ATK." }],
      flavor: "Firme.",
    });
    expect(JSON.stringify(body)).not.toContain("implemented");
  });

  it("Torre só manda DEF (e Raça se tiver); magia não manda stats", () => {
    const tower = formToBody({ ...emptyForm("tower"), name: "Ninho", def: "2000", race: "DRAGON" });
    expect(tower).toMatchObject({ kind: "tower", def: 2000, race: "DRAGON" });
    expect(tower).not.toHaveProperty("atk");
    expect(tower).not.toHaveProperty("level");
    expect(tower).not.toHaveProperty("tags");
    const spell = formToBody({ ...emptyForm("spell"), name: "Faísca", effects: ["Cause 300 de dano."] });
    expect(spell).toEqual({ name: "Faísca", kind: "spell", rarity: "comum", status: "draft", effects: [{ text: "Cause 300 de dano." }], flavor: "" });
  });

  it("carta existente volta pro formulário e mantém a 2ª raça do Mestiço", () => {
    const form = formFromCard({
      id: "draconato-kaelthar",
      name: "Draconato Kaelthar",
      rarity: "lendaria",
      kind: "monster",
      atk: 2600,
      def: 2000,
      level: 7,
      status: "published",
      imagePath: null,
      cardClass: "WARRIOR",
      race: null,
      tags: JSON.stringify(["HUMAN", "DRAGON", "WARRIOR"]),
      effects: JSON.stringify([{ text: "Efeito.", implemented: true }]),
      flavor: null,
    });
    expect(form).toMatchObject({ race: "HUMAN", cardClass: "WARRIOR", extraTags: ["DRAGON"], effects: ["Efeito."], status: "published" });
    expect(formToBody(form).tags).toEqual(["HUMAN", "DRAGON", "WARRIOR"]);
  });

  it("preview usa a carta do domínio com os stats do tipo, efeito e flavor", () => {
    const tower = { ...emptyForm("tower"), name: "Bastião", def: "1800", flavor: "Pedra antiga.", effects: ["Protege."] };
    expect(previewCard(tower, null)).toEqual({ id: "nova-carta", name: "Bastião", rarity: "comum", kind: "tower", def: 1800, flavor: "Pedra antiga." });
    expect(previewCopy(tower)).toEqual({ effect: "Protege.", flavor: "Pedra antiga." });
    expect(previewCard(monster(), "blob:arte")).toMatchObject({ kind: "monster", level: 4, atk: 1500, def: 1200, tags: ["HUMAN", "WARRIOR"], image: { src: "blob:arte" } });
  });

  it("erros do servidor vão pro campo certo, e a lista filtra por nome, tipo, raridade e status", () => {
    expect(serverFormErrors({ error: "Carta inválida.", field: "atk", issues: [{ field: "atk", message: "Torre não tem ATK." }] })).toEqual({ atk: "Torre não tem ATK." });
    expect(serverFormErrors({ error: "Carta inválida.", field: "class", issues: [{ field: "class", message: "x" }] })).toEqual({ cardClass: "x" });
    const cards = [
      { name: "Ninho de Brasas", kind: "tower", rarity: "rara", status: "draft" },
      { name: "Faísca", kind: "spell", rarity: "comum", status: "published" },
    ];
    expect(filterCards(cards, { query: "ninho", kind: "", rarity: "", status: "" }).map((c) => c.name)).toEqual(["Ninho de Brasas"]);
    expect(filterCards(cards, { query: "faisca", kind: "spell", rarity: "comum", status: "published" })).toHaveLength(1);
    expect(filterCards(cards, { query: "", kind: "", rarity: "", status: "draft" })).toHaveLength(1);
  });
});
