import { MemoryStorageAdapter, tryCreateLocalStorageAdapter } from "../../../src/persistence/index";
import type { StorageAdapter } from "../../../src/persistence/index";
import { normalizeCleared } from "../../../src/ai/ladder";
import { freshAccount } from "./playerData";
import type { PlayerRecord } from "./playerData";

/** Perfil criado no próprio aparelho: não precisa de servidor, conta nem internet. */
export interface LocalProfile {
  readonly version: 1;
  readonly username: string;
  readonly createdAt: string;
  readonly record: PlayerRecord;
}

export const LOCAL_PROFILE_KEY = "convergencia:perfil-local";
export const USERNAME_MIN = 2;
export const USERNAME_MAX = 20;

/** `null` quando o nome serve; senão o motivo em português. */
export function usernameProblem(raw: string): string | null {
  const name = raw.trim();
  if (name.length < USERNAME_MIN) {
    return `Use pelo menos ${USERNAME_MIN} letras no nome.`;
  }
  if (name.length > USERNAME_MAX) {
    return `O nome tem no máximo ${USERNAME_MAX} caracteres.`;
  }
  return null;
}

export function newLocalProfile(username: string, now: string): LocalProfile {
  return { version: 1, username: username.trim(), createdAt: now, record: freshAccount() };
}

export function serializeLocalProfile(profile: LocalProfile): string {
  return JSON.stringify(profile);
}

/** Lê o JSON salvo. Qualquer coisa fora do formato vira `null` (o app pede pra criar o perfil de novo). */
export function parseLocalProfile(json: string | null): LocalProfile | null {
  if (json === null) {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isObject(value) || value.version !== 1) {
    return null;
  }
  if (typeof value.username !== "string" || usernameProblem(value.username) !== null) {
    return null;
  }
  if (typeof value.createdAt !== "string" || !isPlayerRecord(value.record)) {
    return null;
  }
  return { version: 1, username: value.username.trim(), createdAt: value.createdAt, record: { ...value.record, ladderCleared: normalizeCleared(value.record.ladderCleared) } };
}

export function localProfileStorage(): StorageAdapter {
  return tryCreateLocalStorageAdapter() ?? new MemoryStorageAdapter();
}

export async function loadLocalProfile(adapter: StorageAdapter): Promise<LocalProfile | null> {
  try {
    return parseLocalProfile(await adapter.get(LOCAL_PROFILE_KEY));
  } catch {
    return null;
  }
}

export async function saveLocalProfile(adapter: StorageAdapter, profile: LocalProfile): Promise<boolean> {
  try {
    await adapter.set(LOCAL_PROFILE_KEY, serializeLocalProfile(profile));
    return true;
  } catch {
    return false;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlayerRecord(value: unknown): value is PlayerRecord {
  if (!isObject(value)) {
    return false;
  }
  return (
    value.example === true &&
    typeof value.economy === "boolean" &&
    typeof value.crystals === "number" &&
    typeof value.essence === "number" &&
    typeof value.starterChosen === "boolean" &&
    Array.isArray(value.collection) &&
    value.collection.every((entry) => isObject(entry) && typeof entry.carta === "string" && typeof entry.quantidade === "number") &&
    Array.isArray(value.decks) &&
    value.decks.every(
      (deck) =>
        isObject(deck) &&
        typeof deck.id === "string" &&
        typeof deck.name === "string" &&
        (deck.mode === "classic" || deck.mode === "blitz") &&
        Array.isArray(deck.cardIds) &&
        deck.cardIds.every((id) => typeof id === "string"),
    ) &&
    Array.isArray(value.marketLocked) &&
    value.marketLocked.every((id) => typeof id === "string") &&
    Array.isArray(value.ledger)
  );
}