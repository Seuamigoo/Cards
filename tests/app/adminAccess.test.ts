import { describe, expect, it } from "vitest";
import {
  ADMIN_SECTION_LABEL,
  DEFAULT_TEST_DUEL,
  accessTokenExpired,
  homeEntries,
  menuFor,
  testDuelRequest,
} from "../../app/src/home";

const ADMIN_LABELS = ["Duelo de teste", "Criador de cartas"];

function token(claims: Record<string, unknown>): string {
  const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.assinatura`;
}

describe("menu por papel", () => {
  it("convidado e USER não veem nada de admin, e o menu fica igual ao de antes", () => {
    const guestMenu = menuFor({ guest: true, role: null });
    const userMenu = menuFor({ guest: false, role: "USER" });
    const offlineMenu = menuFor({ guest: true, role: null, offline: true });
    for (const menu of [guestMenu, userMenu, offlineMenu]) {
      expect(menu.map((entry) => entry.label)).not.toContain("Duelo de teste");
      expect(menu.map((entry) => entry.label)).not.toContain("Criador de cartas");
      expect(menu.every((entry) => entry.section === "player")).toBe(true);
    }
    expect(userMenu.map(({ section: _section, ...entry }) => entry)).toEqual(homeEntries("account"));
    expect(guestMenu.map(({ section: _section, ...entry }) => entry)).toEqual(homeEntries("guest"));
    expect(offlineMenu.map(({ section: _section, ...entry }) => entry)).toEqual(homeEntries("offline"));
  });

  it("ADMIN ganha Duelo de teste e Criador de cartas na seção Admin", () => {
    const menu = menuFor({ guest: false, role: "ADMIN" });
    const admin = menu.filter((entry) => entry.section === "admin");
    expect(admin.map((entry) => entry.label)).toEqual(ADMIN_LABELS);
    expect(admin.every((entry) => entry.ready)).toBe(true);
    expect(ADMIN_SECTION_LABEL).toBe("Admin");
    expect(menu.filter((entry) => entry.section === "player").map(({ section: _section, ...entry }) => entry)).toEqual(homeEntries("account"));
  });

  it("papel ADMIN sem sessão válida (convidado ou offline) não mostra a área Admin", () => {
    expect(menuFor({ guest: true, role: "ADMIN" }).some((entry) => entry.section === "admin")).toBe(false);
    expect(menuFor({ guest: false, role: "ADMIN", offline: true }).some((entry) => entry.section === "admin")).toBe(false);
  });
});

describe("duelo de teste", () => {
  it("vem com Vanguarda do Reino contra Marcha da Necrópole", () => {
    expect(DEFAULT_TEST_DUEL).toEqual({
      mode: "classic",
      level: "easy",
      playerDeck: "vanguarda-do-reino",
      aiDeck: "marcha-da-necropole",
    });
  });

  it("devolve os decks e o modo escolhidos e marca a partida como teste, sem recompensa", () => {
    const request = testDuelRequest({ mode: "blitz", level: "normal", playerDeck: "marcha-da-necropole", aiDeck: "vanguarda-do-reino" });
    expect(request).toEqual({
      mode: "blitz",
      level: "normal",
      playerDeck: "marcha-da-necropole",
      aiDeck: "vanguarda-do-reino",
      test: true,
      rewards: false,
      recordHistory: false,
    });
  });
});

describe("sessão de admin", () => {
  it("percebe quando o token de acesso venceu", () => {
    const now = Date.UTC(2026, 11, 2, 12, 0, 0);
    expect(accessTokenExpired(token({ exp: now / 1000 - 1 }), now)).toBe(true);
    expect(accessTokenExpired(token({ exp: now / 1000 + 600 }), now)).toBe(false);
    expect(accessTokenExpired("sem-formato", now)).toBe(false);
  });
});
