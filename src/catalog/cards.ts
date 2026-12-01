import { DESPERTAR_CARDS, DESPERTAR_PENDING } from "./despertar";
import type { CatalogCard } from "./despertar";
import { LOTE2_CARDS } from "./lote2";
import { LOTE3_CARDS } from "./lote3";
import { LOTE4_CARDS } from "./lote4";
import { LOTE5_CARDS } from "./lote5";
import { BIOMAS_CARDS } from "./biomas";

/** Todas as cartas aprovadas: Despertar (78) + lotes 2 a 5 (139) + 7 biomas novos = 224. */
export const CATALOG_CARDS: readonly CatalogCard[] = [
  ...DESPERTAR_CARDS,
  ...LOTE2_CARDS,
  ...LOTE3_CARDS,
  ...LOTE4_CARDS,
  ...LOTE5_CARDS,
  ...BIOMAS_CARDS,
];

export const CATALOG_PENDING: readonly CatalogCard[] = DESPERTAR_PENDING;
