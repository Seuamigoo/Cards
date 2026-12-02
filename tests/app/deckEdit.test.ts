import { describe, expect, it } from "vitest";
import catalogFile from "../../catalog/cards.json";
import { CardRegistry } from "../../src/catalog/index";
import { applyStarter, createExamplePlayerData, editDeck, freshAccount, validateDecks } from "../../app/src/shell/playerData";

const loaded = CardRegistry.fromJSON(JSON.stringify(catalogFile));
if (!loaded.ok) {
  throw new Error("catálogo inválido");
}
const rarityOf = (id: string) => loaded.registry.get(id)?.rarity ?? null;
const record = applyStarter(freshAccount(), "vanguarda-do-reino");

describe("adicionar e remover carta do deck", () => {
  it("remover de um deck com o tamanho mínimo funciona e é salvo (antes era recusado em silêncio)", async () => {
    const classic = record.decks.find((deck) => deck.mode === "classic");
    const id = classic?.cardIds[0] ?? "";
    const edit = editDeck(record, "classic", id, -1, rarityOf);
    expect(edit.ok).toBe(true);
    if (!edit.ok) {
      return;
    }
    const service = createExamplePlayerData(record);
    const saved = await service.saveDecks(edit.decks, rarityOf);
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.record.decks.find((deck) => deck.mode === "classic")?.cardIds).toHaveLength(39);
      expect(saved.record.decks.find((deck) => deck.mode === "blitz")?.cardIds).toHaveLength(20);
    }
  });

  it("depois de remover dá para adicionar a cópia de volta, e só até o que a coleção tem", async () => {
    const classic = record.decks.find((deck) => deck.mode === "classic");
    const id = classic?.cardIds[0] ?? "";
    const service = createExamplePlayerData(record);
    const removed = editDeck(record, "classic", id, -1, rarityOf);
    if (!removed.ok) {
      throw new Error(removed.reason);
    }
    const afterRemove = await service.saveDecks(removed.decks, rarityOf);
    if (!afterRemove.ok) {
      throw new Error(afterRemove.motivo);
    }
    const added = editDeck(afterRemove.record, "classic", id, 1, rarityOf);
    expect(added.ok).toBe(true);
    if (added.ok) {
      expect(added.decks.find((deck) => deck.mode === "classic")?.cardIds).toHaveLength(40);
    }
    const tooMany = editDeck(record, "classic", id, 1, rarityOf);
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) {
      expect(tooMany.reason).toContain("Cópias insuficientes");
    }
  });

  it("carta que não está no deck não sai, e carta desconhecida é recusada", () => {
    const missing = editDeck(record, "classic", "rei-ferreiro-thorvak", -1, rarityOf);
    expect(missing.ok).toBe(false);
    expect(editDeck(record, "classic", "nao-existe", 1, rarityOf).ok).toBe(false);
  });

  it("o tamanho continua exigido na validação para batalhar", () => {
    const classic = record.decks.find((deck) => deck.mode === "classic");
    const short = { ...record.decks[0]!, cardIds: (classic?.cardIds ?? []).slice(1), mode: "classic" as const };
    expect(validateDecks([short], rarityOf)).toContain("40 a 60");
    expect(validateDecks([short], rarityOf, { size: false })).toBeNull();
  });
});