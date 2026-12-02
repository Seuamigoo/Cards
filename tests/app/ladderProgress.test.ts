import { describe, expect, it } from "vitest";
import { MemoryStorageAdapter } from "../../src/persistence/index";
import {
  LOCAL_PROFILE_KEY,
  loadLocalProfile,
  newLocalProfile,
  parseLocalProfile,
  saveLocalProfile,
  serializeLocalProfile,
} from "../../app/src/shell/localProfile";
import { applyLadderWin, applyStarter, freshAccount, guestRecord } from "../../app/src/shell/playerData";
import { ladderBot } from "../../src/ai/ladder";

function profileJson(mutate: (record: Record<string, unknown>) => void): string {
  const base = JSON.parse(serializeLocalProfile(newLocalProfile("Rick", "2026-12-02T12:00:00.000Z"))) as { record: Record<string, unknown> };
  mutate(base.record);
  return JSON.stringify(base);
}

describe("progresso da escada no perfil local", () => {
  it("perfil novo começa em 0 e salva o progresso no mesmo item do localStorage", async () => {
    const adapter = new MemoryStorageAdapter();
    const created = newLocalProfile("Rick", "2026-12-02T12:00:00.000Z");
    expect(created.record.ladderCleared).toBe(0);
    const won = applyLadderWin(applyStarter(created.record, "vanguarda-do-reino"), 1);
    expect(await saveLocalProfile(adapter, { ...created, record: won.record })).toBe(true);
    expect(JSON.parse((await adapter.get(LOCAL_PROFILE_KEY)) ?? "{}").record.ladderCleared).toBe(1);
    expect((await loadLocalProfile(adapter))?.record.ladderCleared).toBe(1);
  });

  it("perfil antigo, sem o campo, carrega com a escada zerada", () => {
    const old = parseLocalProfile(profileJson((record) => {
      delete record.ladderCleared;
    }));
    expect(old).not.toBeNull();
    expect(old?.record.ladderCleared).toBe(0);
  });

  it("valor salvo estranho é corrigido pra um número entre 0 e 10", () => {
    for (const [raw, expected] of [["x", 0], [-4, 0], [3, 3], [99, 10], [2.9, 2]] as const) {
      const loaded = parseLocalProfile(profileJson((record) => {
        record.ladderCleared = raw;
      }));
      expect(loaded?.record.ladderCleared).toBe(expected);
    }
  });
});

describe("recompensa da escada", () => {
  it("a primeira vitória paga o prêmio do bot e registra no extrato", () => {
    const start = freshAccount();
    const out = applyLadderWin(start, 1);
    const reward = ladderBot(1)?.reward;
    expect(out.firstClear).toBe(true);
    expect(out.unlocked).toBe(2);
    expect(out.reward).toEqual(reward);
    expect(out.record.ladderCleared).toBe(1);
    expect(out.record.crystals).toBe(start.crystals + (reward?.crystals ?? 0));
    expect(out.record.essence).toBe(start.essence + (reward?.essence ?? 0));
    expect(out.record.ledger.length).toBe(start.ledger.length + 1);
    expect(out.record.ledger.some((entry) => entry.kind === "recompensa" && entry.id === "escada-1")).toBe(true);
  });

  it("repetir um nível vencido não paga de novo", () => {
    const once = applyLadderWin(freshAccount(), 1).record;
    const again = applyLadderWin(once, 1);
    expect(again.firstClear).toBe(false);
    expect(again.reward).toBeNull();
    expect(again.record.crystals).toBe(once.crystals);
    expect(again.record.ledger).toHaveLength(once.ledger.length);
  });

  it("nível trancado não conta nem paga", () => {
    const out = applyLadderWin(freshAccount(), 5);
    expect(out.firstClear).toBe(false);
    expect(out.record.ladderCleared).toBe(0);
    expect(out.record.crystals).toBe(freshAccount().crystals);
  });

  it("convidado avança na sessão mas não recebe moeda", () => {
    const guest = guestRecord();
    const out = applyLadderWin(guest, 1);
    expect(out.firstClear).toBe(true);
    expect(out.reward).toBeNull();
    expect(out.record.ladderCleared).toBe(1);
    expect(out.record.crystals).toBe(guest.crystals);
    expect(out.record.ledger).toHaveLength(guest.ledger.length);
  });

  it("vencer os dez níveis em sequência abre a escada inteira", () => {
    let record = freshAccount();
    for (let level = 1; level <= 10; level += 1) {
      const out = applyLadderWin(record, level);
      expect(out.firstClear).toBe(true);
      record = out.record;
    }
    expect(record.ladderCleared).toBe(10);
  });
});