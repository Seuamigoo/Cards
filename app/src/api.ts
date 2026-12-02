import type { AdminCardRecord, CardBody } from "./admin/cardForm";
import { readStoredServer, serverBase } from "./serverUrl";

const buildUrl = import.meta.env.VITE_API_URL ?? "";

export function apiUrl(path: string): string {
  const stored = typeof localStorage === "undefined" ? null : readStoredServer(localStorage);
  const base = serverBase(buildUrl, stored);
  return `${base}${path}`;
}

export interface Session {
  accessToken: string;
  role: "USER" | "ADMIN";
  username: string;
}

export async function registerAccount(email: string, username: string, password: string): Promise<string | null> {
  const response = await fetch(apiUrl("/auth/register"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, username, password }),
  });
  if (!response.ok) {
    return "Não foi possível cadastrar.";
  }
  return null;
}

export async function loginAccount(email: string, password: string): Promise<Session | string> {
  const response = await fetch(apiUrl("/auth/login"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    return "Credenciais inválidas.";
  }
  return (await response.json()) as Session;
}

export type AdminFailure = { readonly ok: false; readonly status: number; readonly body: unknown };

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function adminHeaders(token: string, json: boolean): Record<string, string> {
  return json ? { "content-type": "application/json", authorization: `Bearer ${token}` } : { authorization: `Bearer ${token}` };
}

export async function adminCards(token: string): Promise<{ readonly ok: true; readonly cards: AdminCardRecord[] } | AdminFailure> {
  const response = await fetch(apiUrl("/admin/cards"), { headers: adminHeaders(token, false) });
  const body = await readBody(response);
  if (!response.ok || !Array.isArray(body)) {
    return { ok: false, status: response.status, body };
  }
  return { ok: true, cards: body as AdminCardRecord[] };
}

/** POST pra carta nova, PATCH pra carta existente. */
export async function saveCard(token: string, card: CardBody, id: string | null): Promise<{ readonly ok: true; readonly card: AdminCardRecord } | AdminFailure> {
  const response = await fetch(apiUrl(id === null ? "/admin/cards" : `/admin/cards/${id}`), {
    method: id === null ? "POST" : "PATCH",
    headers: adminHeaders(token, true),
    body: JSON.stringify(card),
  });
  const body = await readBody(response);
  if (!response.ok) {
    return { ok: false, status: response.status, body };
  }
  return { ok: true, card: body as AdminCardRecord };
}

export async function uploadCardImage(token: string, id: string, file: File): Promise<{ readonly ok: true; readonly card: AdminCardRecord } | AdminFailure> {
  const form = new FormData();
  form.set("image", file);
  const response = await fetch(apiUrl(`/admin/cards/${id}/image`), {
    method: "POST",
    headers: adminHeaders(token, false),
    body: form,
  });
  const body = await readBody(response);
  if (!response.ok) {
    return { ok: false, status: response.status, body };
  }
  return { ok: true, card: body as AdminCardRecord };
}

export async function deleteCard(token: string, id: string): Promise<{ readonly ok: true } | AdminFailure> {
  const response = await fetch(apiUrl(`/admin/cards/${id}`), { method: "DELETE", headers: adminHeaders(token, false) });
  if (!response.ok) {
    return { ok: false, status: response.status, body: await readBody(response) };
  }
  return { ok: true };
}

export interface PublishError {
  readonly index: number;
  readonly cardId: string | null;
  readonly code: string;
  readonly message: string;
}

export async function publishCatalog(
  token: string,
): Promise<{ readonly ok: true; readonly version: number; readonly publishedAt: string } | (AdminFailure & { readonly errors: readonly PublishError[] })> {
  const response = await fetch(apiUrl("/admin/catalog/publish"), { method: "POST", headers: adminHeaders(token, false) });
  const body = await readBody(response);
  if (!response.ok) {
    const errors = typeof body === "object" && body !== null && Array.isArray((body as { errors?: unknown }).errors)
      ? ((body as { errors: PublishError[] }).errors)
      : [];
    return { ok: false, status: response.status, body, errors };
  }
  const published = body as { version: number; publishedAt: string };
  return { ok: true, version: published.version, publishedAt: published.publishedAt };
}
