import { apiUrl } from "../api";
import { ART_IDS } from "../../../src/catalog/artIds";
import type { Card } from "../../../src/domain/index";
import type { NameBand } from "./bands";
import { monsterBand, towerBand } from "./bands";

const PLACEHOLDER_ART = "assets/cards/placeholder.webp";

export function resolveCardArt(src: string | undefined): string {
  if (src === undefined || src.length === 0) {
    return PLACEHOLDER_ART;
  }
  // Catálogo antigo (servidor) ainda manda o placeholder .svg de carta que já tem arte: usa a .webp.
  // Carta sem arte final (fora de ART_IDS) continua no .svg gerado.
  const placeholder = /^assets\/cards\/([^/]+)\.svg$/.exec(src);
  if (placeholder !== null && ART_IDS.has(placeholder[1] ?? "")) {
    return `assets/cards/${placeholder[1]}.webp`;
  }
  // blob: é a arte escolhida no Criador de cartas antes de enviar (URL.createObjectURL).
  if (src.startsWith("https://") || src.startsWith("assets/") || src.startsWith("blob:")) {
    return src;
  }
  return apiUrl(`/${src.replace(/^\//, "")}`);
}

/**
 * Ordem de fallback da arte: a arte final (`<id>.webp`), depois o placeholder
 * gerado (`<id>.svg`) e por fim o placeholder genérico. Assim o build não
 * quebra enquanto as ilustrações dos lotes novos não chegam.
 */
export function cardArtFallbacks(src: string | undefined): readonly string[] {
  const primary = resolveCardArt(src);
  const chain = [primary];
  if (src !== undefined && src.startsWith("assets/cards/") && src.endsWith(".webp") && primary !== PLACEHOLDER_ART) {
    chain.push(resolveCardArt(`${src.slice(0, -".webp".length)}.svg`));
  }
  if (primary !== PLACEHOLDER_ART) {
    chain.push(PLACEHOLDER_ART);
  }
  return chain;
}

/** Arte de uma carta pelo id (capas de caixa e deck), com a mesma cadeia de fallback. */
export function renderArtById(cardId: string): HTMLImageElement {
  const stub = { id: cardId, name: cardId, rarity: "comum", kind: "spell", image: { src: `assets/cards/${cardId}.webp` } } as Card;
  return renderCardImage(stub);
}

/** Imagem da carta com a cadeia de fallback (arte final, placeholder gerado, genérico). */
export function renderCardImage(card: Card): HTMLImageElement {
  const image = document.createElement("img");
  const sources = cardArtFallbacks(card.image?.src);
  let attempt = 0;
  image.addEventListener("error", () => {
    attempt += 1;
    const next = sources[attempt];
    if (next !== undefined) {
      image.src = next;
    }
  });
  image.src = sources[0] ?? PLACEHOLDER_ART;
  image.alt = "";
  image.draggable = false;
  return image;
}

export function renderCardFace(
  card: Card,
  band: NameBand,
  copy: { readonly effect: string | null; readonly flavor: string | null },
  instanceKey: string,
): HTMLElement {
  const frame = document.createElement("div");
  frame.className = "card-frame";
  frame.dataset.instanceKey = instanceKey;
  frame.dataset.rarity = card.rarity;
  frame.dataset.kind = card.kind;
  const full = [copy.effect, copy.flavor].filter((line): line is string => line !== null && line.length > 0).join(" ");
  if (full.length > 0) {
    frame.title = full;
  }

  const gem = document.createElement("span");
  gem.className = "card-gem";
  gem.dataset.rarity = card.rarity;
  gem.setAttribute("aria-hidden", "true");

  const art = document.createElement("div");
  art.className = "card-art";
  art.append(renderCardImage(card));

  const name = document.createElement("div");
  name.className = "card-nameband";
  const title = document.createElement("p");
  title.className = "card-title";
  const titleText = document.createElement("span");
  titleText.textContent = card.name;
  title.append(titleText);
  if (band.kind === "monster") {
    const level = document.createElement("span");
    level.className = "card-level";
    level.textContent = `Nv ${band.level}`;
    title.append(level);
  }
  name.append(title);
  switch (band.kind) {
    case "monster": {
      const stats = document.createElement("p");
      stats.className = "card-stats";
      stats.textContent = monsterBand(band.atk, band.def);
      name.append(stats);
      break;
    }
    case "tower": {
      const stats = document.createElement("p");
      stats.className = "card-stats";
      stats.textContent = towerBand(band.current, band.printed);
      name.append(stats);
      break;
    }
    case "plain":
      break;
    default: {
      const unexpected: never = band;
      name.append(String(unexpected));
    }
  }

  const body = document.createElement("div");
  body.className = "card-body";
  if (copy.effect !== null) {
    const effect = document.createElement("p");
    effect.className = "card-effect";
    effect.textContent = copy.effect;
    body.append(effect);
  }
  if (copy.flavor !== null) {
    const flavor = document.createElement("p");
    flavor.className = "card-flavor";
    flavor.textContent = copy.flavor;
    body.append(flavor);
  }

  frame.append(gem, art, name, body);
  return frame;
}
