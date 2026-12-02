import { CLASS_TAGS } from "../../../src/domain/rules";
import type { Card, CardRarity } from "../../../src/domain/index";

/**
 * Lógica pura do Criador de cartas: campos por tipo, validação de forma e conversão pro corpo da API.
 * Não redefine regra do jogo. As mesmas regras de forma são conferidas de novo no servidor,
 * e o catálogo inteiro ainda passa por `validateCatalog` na hora de publicar.
 */

export type CardKind = Card["kind"];
export type CardStatus = "draft" | "published";

export const KIND_OPTIONS: readonly { readonly value: CardKind; readonly label: string }[] = [
  { value: "monster", label: "Monstro" },
  { value: "spell", label: "Magia" },
  { value: "trap", label: "Armadilha" },
  { value: "tower", label: "Torre" },
  { value: "biome", label: "Bioma" },
];

export const RARITY_OPTIONS: readonly { readonly value: CardRarity; readonly label: string }[] = [
  { value: "comum", label: "Comum" },
  { value: "incomum", label: "Incomum" },
  { value: "rara", label: "Rara" },
  { value: "epica", label: "Épica" },
  { value: "lendaria", label: "Lendária" },
  { value: "mitica", label: "Mítica" },
];

/** Tags que existem hoje no catálogo. */
export const ALL_TAGS = [
  "ABYSSAL", "ANGEL", "ARCHER", "ASSASSIN", "AUTOMATON", "BEAST", "CLERIC", "DEMON", "DRAGON",
  "DWARF", "ELEMENTAL", "ELF", "HUMAN", "MAGE", "SWARM", "UNDEAD", "WARRIOR",
] as const;

const CLASS_SET = new Set<string>(CLASS_TAGS);
export const CLASS_OPTIONS: readonly string[] = ALL_TAGS.filter((tag) => CLASS_SET.has(tag));
export const RACE_OPTIONS: readonly string[] = ALL_TAGS.filter((tag) => !CLASS_SET.has(tag));

export const FLAVOR_MAX = 200;
export const EFFECT_MAX = 500;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES: readonly string[] = ["image/png", "image/jpeg", "image/webp"];

export interface CardFormState {
  readonly id: string | null;
  readonly name: string;
  readonly kind: CardKind;
  readonly rarity: CardRarity;
  readonly race: string;
  readonly cardClass: string;
  /** Tags que não são a Raça nem a Classe escolhidas (ex.: a 2ª raça de um Mestiço). Preservadas ao salvar. */
  readonly extraTags: readonly string[];
  readonly keywords: readonly string[];
  readonly level: string;
  readonly atk: string;
  readonly def: string;
  readonly effects: readonly string[];
  readonly flavor: string;
  readonly status: CardStatus;
  readonly imagePath: string | null;
}

export type FormField = "name" | "kind" | "rarity" | "race" | "cardClass" | "level" | "atk" | "def" | "effects" | "flavor" | "image" | "status";
export type FormErrors = Partial<Record<FormField, string>>;

export interface VisibleFields {
  readonly race: boolean;
  readonly cardClass: boolean;
  readonly level: boolean;
  readonly atk: boolean;
  readonly def: boolean;
}

export function emptyForm(kind: CardKind = "monster"): CardFormState {
  return {
    id: null,
    name: "",
    kind,
    rarity: "comum",
    race: "",
    cardClass: "",
    extraTags: [],
    keywords: [],
    level: kind === "monster" ? "4" : "",
    atk: "",
    def: "",
    effects: [""],
    flavor: "",
    status: "draft",
    imagePath: null,
  };
}

/** Torre só DEF; magia, armadilha e Bioma sem stats. Raça vale pra monstro e pra Torre (ex.: Ninho de Brasas). */
export function visibleFields(kind: CardKind): VisibleFields {
  switch (kind) {
    case "monster":
      return { race: true, cardClass: true, level: true, atk: true, def: true };
    case "tower":
      return { race: true, cardClass: false, level: false, atk: false, def: true };
    case "spell":
    case "trap":
    case "biome":
      return { race: false, cardClass: false, level: false, atk: false, def: false };
    default: {
      const unexpected: never = kind;
      throw new Error(`Tipo inválido: ${String(unexpected)}.`);
    }
  }
}

/** Troca o tipo e limpa o que o novo tipo não usa. */
export function changeKind(state: CardFormState, kind: CardKind): CardFormState {
  const visible = visibleFields(kind);
  return {
    ...state,
    kind,
    race: visible.race ? state.race : "",
    cardClass: visible.cardClass ? state.cardClass : "",
    extraTags: kind === "monster" ? state.extraTags : [],
    level: visible.level ? (state.level.length > 0 ? state.level : "4") : "",
    atk: visible.atk ? state.atk : "",
    def: visible.def ? state.def : "",
  };
}

function readInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  return Number(trimmed);
}

export function validateForm(state: CardFormState): FormErrors {
  const errors: FormErrors = {};
  const visible = visibleFields(state.kind);
  if (state.name.trim().length === 0) {
    errors.name = "Dê um nome à carta.";
  }
  if (visible.level) {
    const level = readInt(state.level);
    if (level === null || level < 1 || level > 8) {
      errors.level = "Nível de 1 a 8.";
    }
  } else if (state.level.trim().length > 0) {
    errors.level = "Este tipo não tem Nível.";
  }
  for (const field of ["atk", "def"] as const) {
    const label = field === "atk" ? "ATK" : "DEF";
    if (visible[field]) {
      if (readInt(state[field]) === null) {
        errors[field] = `${label} precisa ser um inteiro maior ou igual a zero.`;
      }
    } else if (state[field].trim().length > 0) {
      errors[field] = state.kind === "tower" ? "Torre não tem ATK." : `Este tipo não tem ${label}.`;
    }
  }
  if (state.kind === "monster") {
    if (!RACE_OPTIONS.includes(state.race)) {
      errors.race = "Escolha a Raça.";
    }
    if (!CLASS_OPTIONS.includes(state.cardClass)) {
      errors.cardClass = "Escolha a Classe.";
    }
  }
  if (state.effects.some((text) => text.trim().length > EFFECT_MAX)) {
    errors.effects = `Cada efeito tem até ${EFFECT_MAX} caracteres.`;
  }
  if (state.flavor.trim().length > FLAVOR_MAX) {
    errors.flavor = `Flavor com até ${FLAVOR_MAX} caracteres.`;
  }
  return errors;
}

export function imageProblem(file: { readonly type: string; readonly size: number }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) {
    return "Use png, jpg ou webp.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Imagem acima de 2 MB.";
  }
  return null;
}

export interface CardBody {
  readonly name: string;
  readonly kind: CardKind;
  readonly rarity: CardRarity;
  readonly status: CardStatus;
  readonly level?: number;
  readonly atk?: number;
  readonly def?: number;
  readonly race?: string;
  readonly class?: string;
  readonly tags?: readonly string[];
  readonly effects: readonly { readonly text: string }[];
  readonly flavor: string;
}

/** Monstro: tags com Raça e Classe (mais as extras, como a 2ª raça do Mestiço), sem repetir. */
export function formTags(state: CardFormState): readonly string[] {
  const tags: string[] = [];
  for (const tag of [state.race, ...state.extraTags, state.cardClass]) {
    if (tag.length > 0 && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  return tags;
}

export function formEffects(state: CardFormState): readonly { readonly text: string }[] {
  return state.effects.map((text) => text.trim()).filter((text) => text.length > 0).map((text) => ({ text }));
}

/** Corpo do POST/PATCH em /admin/cards. Efeito vai só com o texto: o servidor grava `implemented: false`. */
export function formToBody(state: CardFormState): CardBody {
  const visible = visibleFields(state.kind);
  const level = readInt(state.level);
  const atk = readInt(state.atk);
  const def = readInt(state.def);
  return {
    name: state.name.trim(),
    kind: state.kind,
    rarity: state.rarity,
    status: state.status,
    ...(visible.level && level !== null ? { level } : {}),
    ...(visible.atk && atk !== null ? { atk } : {}),
    ...(visible.def && def !== null ? { def } : {}),
    ...(visible.race && state.race.length > 0 ? { race: state.race } : {}),
    ...(visible.cardClass && state.cardClass.length > 0 ? { class: state.cardClass } : {}),
    ...(state.kind === "monster" ? { tags: formTags(state) } : {}),
    effects: formEffects(state),
    flavor: state.flavor.trim(),
  };
}

/** Carta como o servidor devolve em GET /admin/cards. */
export interface AdminCardRecord {
  readonly id: string;
  readonly name: string;
  readonly rarity: string;
  readonly kind: string;
  readonly atk: number | null;
  readonly def: number | null;
  readonly level: number | null;
  readonly status: string;
  readonly imagePath: string | null;
  readonly cardClass: string | null;
  readonly race?: string | null;
  readonly tags?: string | null;
  readonly keywords?: string | null;
  readonly effects: string | null;
  readonly flavor?: string | null;
}

function parseList(raw: string | null | undefined): unknown[] {
  if (raw === null || raw === undefined || raw.length === 0) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isKind(value: string): value is CardKind {
  return KIND_OPTIONS.some((option) => option.value === value);
}

function isRarity(value: string): value is CardRarity {
  return RARITY_OPTIONS.some((option) => option.value === value);
}

export function formFromCard(card: AdminCardRecord): CardFormState {
  const kind = isKind(card.kind) ? card.kind : "monster";
  const tags = parseList(card.tags).filter((tag): tag is string => typeof tag === "string");
  const race = card.race ?? tags.find((tag) => RACE_OPTIONS.includes(tag)) ?? "";
  const cardClass = card.cardClass ?? tags.find((tag) => CLASS_OPTIONS.includes(tag)) ?? "";
  const effects = parseList(card.effects)
    .map((effect) => (typeof effect === "object" && effect !== null ? (effect as { text?: unknown }).text : undefined))
    .filter((text): text is string => typeof text === "string");
  return {
    id: card.id,
    name: card.name,
    kind,
    rarity: isRarity(card.rarity) ? card.rarity : "comum",
    race: kind === "monster" || kind === "tower" ? race : "",
    cardClass: kind === "monster" ? cardClass : "",
    extraTags: kind === "monster" ? tags.filter((tag) => tag !== race && tag !== cardClass) : [],
    keywords: parseList(card.keywords).filter((keyword): keyword is string => typeof keyword === "string"),
    level: card.level === null ? "" : String(card.level),
    atk: card.atk === null ? "" : String(card.atk),
    def: card.def === null ? "" : String(card.def),
    effects: effects.length > 0 ? effects : [""],
    flavor: card.flavor ?? "",
    status: card.status === "published" ? "published" : "draft",
    imagePath: card.imagePath,
  };
}

/**
 * Carta do domínio pra desenhar o preview com o mesmo `renderCardFace` do jogo.
 * Campo ainda vazio vira 0 só no preview; quem barra é `validateForm`.
 */
export function previewCard(state: CardFormState, artSrc: string | null): Card {
  const base = {
    id: state.id ?? "nova-carta",
    name: state.name.trim().length > 0 ? state.name.trim() : "Nova carta",
    rarity: state.rarity,
    ...(artSrc !== null && artSrc.length > 0 ? { image: { src: artSrc, alt: state.name } } : {}),
    ...(state.flavor.trim().length > 0 ? { flavor: state.flavor.trim() } : {}),
  };
  const num = (raw: string): number => readInt(raw) ?? 0;
  switch (state.kind) {
    case "monster":
      return {
        ...base,
        kind: "monster",
        level: Math.min(8, Math.max(1, num(state.level) || 1)),
        atk: num(state.atk),
        def: num(state.def),
        tags: formTags(state),
        keywords: [],
      };
    case "tower":
      return { ...base, kind: "tower", def: num(state.def) };
    case "spell":
      return { ...base, kind: "spell" };
    case "trap":
      return { ...base, kind: "trap" };
    case "biome":
      return { ...base, kind: "biome" };
    default: {
      const unexpected: never = state.kind;
      throw new Error(`Tipo inválido: ${String(unexpected)}.`);
    }
  }
}

export function previewCopy(state: CardFormState): { readonly effect: string | null; readonly flavor: string | null } {
  const effect = formEffects(state).map((item) => item.text).join(" ");
  const flavor = state.flavor.trim();
  return { effect: effect.length > 0 ? effect : null, flavor: flavor.length > 0 ? flavor : null };
}

export interface CardListFilter {
  readonly query: string;
  readonly kind: CardKind | "";
  readonly rarity: CardRarity | "";
  readonly status: CardStatus | "";
}

export const EMPTY_LIST_FILTER: CardListFilter = { query: "", kind: "", rarity: "", status: "" };

function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function filterCards<T extends { readonly name: string; readonly kind: string; readonly rarity: string; readonly status: string }>(
  cards: readonly T[],
  filter: CardListFilter,
): readonly T[] {
  const query = fold(filter.query.trim());
  return cards.filter((card) =>
    (query.length === 0 || fold(card.name).includes(query)) &&
    (filter.kind === "" || card.kind === filter.kind) &&
    (filter.rarity === "" || card.rarity === filter.rarity) &&
    (filter.status === "" || card.status === filter.status),
  );
}

const SERVER_FIELDS: Readonly<Record<string, FormField>> = {
  name: "name",
  kind: "kind",
  rarity: "rarity",
  race: "race",
  class: "cardClass",
  tags: "race",
  level: "level",
  atk: "atk",
  def: "def",
  effects: "effects",
  flavor: "flavor",
  status: "status",
  image: "image",
};

/** Lê `{ field, issues: [{ field, message }] }` do servidor e põe cada erro embaixo do campo certo. */
export function serverFormErrors(body: unknown): FormErrors {
  const errors: FormErrors = {};
  if (typeof body !== "object" || body === null) {
    return errors;
  }
  const record = body as { field?: unknown; issues?: unknown; error?: unknown };
  const issues = Array.isArray(record.issues) ? record.issues : [];
  for (const issue of issues) {
    if (typeof issue !== "object" || issue === null) {
      continue;
    }
    const { field, message } = issue as { field?: unknown; message?: unknown };
    const target = typeof field === "string" ? SERVER_FIELDS[field] ?? "name" : "name";
    if (errors[target] === undefined && typeof message === "string") {
      errors[target] = message;
    }
  }
  if (Object.keys(errors).length === 0 && typeof record.field === "string" && typeof record.error === "string") {
    errors[SERVER_FIELDS[record.field] ?? "name"] = record.error;
  }
  return errors;
}

/** Só rascunho pode ser apagado. */
export function canDelete(state: CardFormState): boolean {
  return state.id !== null && state.status === "draft";
}
