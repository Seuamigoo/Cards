import type { BotLevel } from "../../src/ai/bot";
import type { GameMode } from "../../src/domain/index";

/** A primeira rota do app. O duelo só abre depois de Batalhar. */
export const INITIAL_SCREEN = "gate";

export type HomeEntryId = "battle" | "deck" | "collection" | "shop" | "profile";

export interface HomeEntry {
  readonly id: HomeEntryId;
  readonly label: string;
  readonly ready: boolean;
  readonly hint: string | null;
}

export type MenuAccess = "account" | "guest" | "offline";

export function homeEntries(access: MenuAccess = "account"): readonly HomeEntry[] {
  const locked = access !== "account";
  const hint = access === "offline" ? "Sem conexão." : "Faça login.";
  return [
    { id: "battle", label: "Batalhar", ready: true, hint: null },
    { id: "deck", label: "Organizar deck", ready: !locked, hint: locked ? hint : null },
    { id: "collection", label: "Coleção", ready: access !== "offline", hint: access === "offline" ? hint : null },
    { id: "shop", label: "Loja", ready: !locked, hint: locked ? hint : null },
    { id: "profile", label: "Perfil", ready: !locked, hint: locked ? hint : null },
  ];
}

export interface AiDuelRequest {
  readonly mode: GameMode;
  readonly level: BotLevel;
}

/**
 * Único pedido de J x IA.
 * Quando o duelo passar a nascer só com modo e dificuldade, troque o adaptador em main.ts que consome este objeto.
 */
export function aiDuelRequest(mode: GameMode, level: BotLevel): AiDuelRequest {
  return { mode, level };
}

/** A mesa do Dragão Brasa fica fora da tela do duelo e só no dev. */
export function showDragonTable(dev: boolean): boolean {
  return dev;
}

export function pvpHint(guest: boolean): string {
  return guest ? "Faça login." : "em breve";
}

/** Papel que o servidor devolveu no login. `null` quando não há sessão. */
export type SessionRole = "USER" | "ADMIN" | null;

export interface MenuAccessInput {
  readonly guest: boolean;
  readonly role: SessionRole;
  /** Sem conexão: igual ao convidado, só que com o aviso de rede. */
  readonly offline?: boolean;
  /** Perfil criado neste aparelho (sem servidor): libera deck, loja e perfil como numa conta. */
  readonly local?: boolean;
}

export type AdminEntryId = "test-duel" | "card-creator";
export type MenuEntryId = HomeEntryId | AdminEntryId;
export type MenuSection = "player" | "admin";

/** Rótulo da seção que só o admin enxerga. */
export const ADMIN_SECTION_LABEL = "Admin";

export interface MenuEntry {
  readonly id: MenuEntryId;
  readonly label: string;
  readonly ready: boolean;
  readonly hint: string | null;
  readonly section: MenuSection;
}

/**
 * Único lugar que decide o menu por papel.
 * Esconder a seção Admin aqui é só conforto: quem protege `/admin/*` é o servidor (`requireAdmin`).
 */
export function menuFor(access: MenuAccessInput): readonly MenuEntry[] {
  const offline = access.offline === true;
  const legacy: MenuAccess = offline ? "offline" : access.local === true ? "account" : access.guest || access.role === null ? "guest" : "account";
  const player: MenuEntry[] = homeEntries(legacy).map((entry) => ({ ...entry, section: "player" }));
  if (!isAdminAccess(access)) {
    return player;
  }
  return [
    ...player,
    { id: "test-duel", label: "Duelo de teste", ready: true, hint: null, section: "admin" },
    { id: "card-creator", label: "Criador de cartas", ready: true, hint: null, section: "admin" },
  ];
}

export function isAdminAccess(access: MenuAccessInput): boolean {
  return access.offline !== true && !access.guest && access.role === "ADMIN";
}

export type StarterDeckId = "vanguarda-do-reino" | "marcha-da-necropole";

export const TEST_DUEL_DECKS: readonly { readonly id: StarterDeckId; readonly label: string }[] = [
  { id: "vanguarda-do-reino", label: "Vanguarda do Reino" },
  { id: "marcha-da-necropole", label: "Marcha da Necrópole" },
];

export interface TestDuelSetup {
  readonly mode: GameMode;
  readonly level: BotLevel;
  readonly playerDeck: StarterDeckId;
  readonly aiDeck: StarterDeckId;
}

export const DEFAULT_TEST_DUEL: TestDuelSetup = {
  mode: "classic",
  level: "easy",
  playerDeck: "vanguarda-do-reino",
  aiDeck: "marcha-da-necropole",
};

export interface TestDuelRequest extends AiDuelRequest {
  readonly playerDeck: StarterDeckId;
  readonly aiDeck: StarterDeckId;
  /** Partida de teste do admin: não passa pela coleção nem pela economia. */
  readonly test: true;
  readonly rewards: false;
  readonly recordHistory: false;
}

/** Pedido do duelo de teste. Mesmas regras do duelo normal, só que sem recompensa nem histórico. */
export function testDuelRequest(setup: TestDuelSetup): TestDuelRequest {
  return {
    ...aiDuelRequest(setup.mode, setup.level),
    playerDeck: setup.playerDeck,
    aiDeck: setup.aiDeck,
    test: true,
    rewards: false,
    recordHistory: false,
  };
}

/**
 * Lê o `exp` do token de acesso (JWT) sem validar assinatura.
 * Serve só pra esconder a área Admin quando a sessão vence; quem decide de verdade é o servidor.
 */
export function accessTokenExpired(token: string, nowMs: number): boolean {
  const payload = token.split(".")[1];
  if (payload === undefined) {
    return false;
  }
  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const claims: unknown = JSON.parse(atob(padded));
    if (typeof claims !== "object" || claims === null) {
      return false;
    }
    const exp = (claims as { exp?: unknown }).exp;
    return typeof exp === "number" && exp * 1000 <= nowMs;
  } catch {
    return false;
  }
}
