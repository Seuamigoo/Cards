import { describe, expect, it } from "vitest";
import { VENDOR_ESSENCE, forgeCost } from "../../app/src/shell/economy";
import { forgeCard, freshAccount, guestRecord } from "../../app/src/shell/playerData";

describe("Forja de Essência", () => {
  it("custa 10× o desfazer e bate com o vendedor", () => {
    expect(forgeCost("comum")).toBe(50);
    expect(forgeCost("epica")).toBe(VENDOR_ESSENCE.epica);
    expect(forgeCost("mitica")).toBe(VENDOR_ESSENCE.mitica);
  });

  it("debita Essência, soma a cópia e registra no extrato", () => {
    const start = { ...freshAccount(), essence: 500 };
    const result = forgeCard(start, "carta-x", "Carta X", "rara");
    if (!result.ok) {
      throw new Error(result.motivo);
    }
    expect(result.record.essence).toBe(0);
    expect(result.record.collection.find((entry) => entry.carta === "carta-x")?.quantidade).toBe(1);
    expect(result.record.ledger[0]).toMatchObject({ kind: "forja", essence: -500 });
    const again = forgeCard({ ...result.record, essence: 500 }, "carta-x", "Carta X", "rara");
    expect(again.ok && again.record.collection.find((entry) => entry.carta === "carta-x")?.quantidade).toBe(2);
  });

  it("recusa sem saldo ou sem carteira", () => {
    expect(forgeCard({ ...freshAccount(), essence: 10 }, "carta-x", "Carta X", "rara").ok).toBe(false);
    expect(forgeCard(guestRecord(), "carta-x", "Carta X", "comum").ok).toBe(false);
  });
});