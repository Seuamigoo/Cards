import { describe, expect, it } from "vitest";
import { MemoryStorageAdapter } from "../../src/persistence/index";
import {
  LOCAL_PROFILE_KEY,
  loadLocalProfile,
  newLocalProfile,
  parseLocalProfile,
  saveLocalProfile,
  serializeLocalProfile,
  usernameProblem,
} from "../../app/src/shell/localProfile";
import { applyStarter } from "../../app/src/shell/playerData";
import { menuFor } from "../../app/src/home";

describe("perfil local (sem servidor)", () => {
  it("valida o nome do perfil", () => {
    expect(usernameProblem("")).not.toBeNull();
    expect(usernameProblem("  a ")).not.toBeNull();
    expect(usernameProblem("Rick")).toBeNull();
    expect(usernameProblem("x".repeat(21))).not.toBeNull();
  });

  it("cria, salva e recarrega o perfil com o deck inicial escolhido", async () => {
    const adapter = new MemoryStorageAdapter();
    expect(await loadLocalProfile(adapter)).toBeNull();
    const created = newLocalProfile("  Rick ", "2026-12-02T12:00:00.000Z");
    expect(created.username).toBe("Rick");
    expect(created.record.starterChosen).toBe(false);
    const chosen = { ...created, record: applyStarter(created.record, "vanguarda-do-reino") };
    expect(await saveLocalProfile(adapter, chosen)).toBe(true);
    const back = await loadLocalProfile(adapter);
    expect(back).toEqual(chosen);
    expect(back?.record.starterChosen).toBe(true);
    expect(back?.record.decks.length).toBeGreaterThan(0);
  });

  it("dado corrompido ou de outro formato vira null", async () => {
    expect(parseLocalProfile("{nao é json")).toBeNull();
    expect(parseLocalProfile("[]")).toBeNull();
    expect(parseLocalProfile(JSON.stringify({ version: 2 }))).toBeNull();
    const ok = JSON.parse(serializeLocalProfile(newLocalProfile("Rick", "t"))) as Record<string, unknown>;
    expect(parseLocalProfile(JSON.stringify({ ...ok, record: { ...(ok.record as object), decks: "x" } }))).toBeNull();
    const adapter = new MemoryStorageAdapter();
    void adapter.set(LOCAL_PROFILE_KEY, "lixo");
    return expect(loadLocalProfile(adapter)).resolves.toBeNull();
  });

  it("perfil local libera deck, loja e perfil no menu, mas não vira admin", () => {
    const entries = menuFor({ guest: false, role: null, local: true });
    for (const id of ["deck", "collection", "shop", "profile", "battle"]) {
      expect(entries.find((entry) => entry.id === id)?.ready).toBe(true);
    }
    expect(entries.some((entry) => entry.section === "admin")).toBe(false);
    expect(menuFor({ guest: false, role: null }).find((entry) => entry.id === "deck")?.ready).toBe(false);
  });
});