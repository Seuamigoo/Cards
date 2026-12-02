/**
 * Regra de forma por tipo de carta. Só confere quais campos existem, não redefine regra do motor:
 * quem valida o catálogo inteiro na hora de publicar continua sendo `validateCatalog`.
 */
export type ShapeKind = "monster" | "spell" | "trap" | "tower" | "biome";
export type StatField = "level" | "atk" | "def";

export interface ShapeIssue {
  readonly field: string;
  readonly message: string;
}

export interface ShapeInput {
  readonly kind: ShapeKind;
  readonly level?: number | null | undefined;
  readonly atk?: number | null | undefined;
  readonly def?: number | null | undefined;
}

const LABELS: Record<StatField, string> = { level: "Nível", atk: "ATK", def: "DEF" };

/** Campos de stats que cada tipo exige. O que não está aqui é proibido pro tipo. */
export const REQUIRED_STATS: Record<ShapeKind, readonly StatField[]> = {
  monster: ["level", "atk", "def"],
  tower: ["def"],
  spell: [],
  trap: [],
  biome: [],
};

const KIND_LABELS: Record<ShapeKind, string> = {
  monster: "Monstro",
  tower: "Torre",
  spell: "Magia",
  trap: "Armadilha",
  biome: "Bioma",
};

export function forbiddenStats(kind: ShapeKind): readonly StatField[] {
  return (["level", "atk", "def"] as const).filter((field) => !REQUIRED_STATS[kind].includes(field));
}

export function cardShapeIssues(card: ShapeInput): readonly ShapeIssue[] {
  const issues: ShapeIssue[] = [];
  for (const field of REQUIRED_STATS[card.kind]) {
    const value = card[field];
    if (value === undefined || value === null) {
      issues.push({ field, message: `${KIND_LABELS[card.kind]} exige ${LABELS[field]}.` });
    }
  }
  for (const field of forbiddenStats(card.kind)) {
    const value = card[field];
    if (value !== undefined && value !== null) {
      issues.push({ field, message: `${KIND_LABELS[card.kind]} não tem ${LABELS[field]}.` });
    }
  }
  if (card.kind === "monster" && typeof card.level === "number" && (card.level < 1 || card.level > 8)) {
    issues.push({ field: "level", message: "Nível vai de 1 a 8." });
  }
  return issues;
}
