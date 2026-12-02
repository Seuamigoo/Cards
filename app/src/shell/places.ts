import type { CardRegistry } from "../../../src/catalog/index";
import type { Card, GameMode } from "../../../src/domain/index";
import { MODE_CONFIGS } from "../../../src/domain/index";
import { bandFromCard } from "../board/bands";
import { faceCopy } from "../board/catalogText";
import { renderArtById, renderCardFace } from "../board/face";
import { installCardGrid, renderCardTile, tabStop } from "./cardPick";
import {
  CLASSES,
  RACES,
  asClassFilter,
  asKindFilter,
  asLevelFilter,
  asRaceFilter,
  asRarityFilter,
  filterCards,
  tagsIn,
} from "./cardFilters";
import type { CardFilter } from "./cardFilters";
import { ADD_DISABLED_NO_COPIES, copiesInDeck, deckEditOffer, deckSizeStatus } from "./deckRules";
import { RARITY_ORDER, chancesByRarity, forgeCost, marketSplit } from "./economy";
import { formatNumber, formatPercent, kindLabel, rarityLabel, tagLabel } from "./labels";
import type { Movimento, PlayerRecord } from "./playerData";
import { EXAMPLE_NOTICE, exampleShowcase } from "./shopSource";
import type { MarketListing, ReadyDeckOffer, ShopBox, VendorOffer } from "./shopSource";

export function renderDeckPlace(options: {
  readonly record: PlayerRecord;
  readonly cards: CardRegistry;
  readonly texts: ReadonlyMap<string, string>;
  readonly mode: GameMode;
  readonly selectedId: string | null;
  readonly filter: CardFilter;
  readonly onMode: (mode: GameMode) => void;
  readonly onSelect: (cardId: string) => void;
  readonly onFilter: (filter: CardFilter) => void;
  readonly onAdd: () => void;
  readonly onRemove: () => void;
}): HTMLElement {
  const page = document.createElement("div");
  page.className = "deck-layout";
  const deck = options.record.decks.find((item) => item.mode === options.mode);
  const ids = deck?.cardIds ?? [];
  page.append(collectionStrip(options), deckPanel(options, ids), stagePanel(options, ids));
  return page;
}

function deckPanel(options: Parameters<typeof renderDeckPlace>[0], ids: readonly string[]): HTMLElement {
  const panel = document.createElement("section");
  panel.className = "deck-panel";
  const title = document.createElement("h2");
  title.textContent = options.mode === "classic" ? "Deck Clássico" : "Deck Blitz";
  const toggle = document.createElement("div");
  toggle.className = "segment";
  toggle.append(
    modeButton("Clássico", options.mode === "classic", () => options.onMode("classic")),
    modeButton("Blitz", options.mode === "blitz", () => options.onMode("blitz")),
  );
  const limits = MODE_CONFIGS[options.mode];
  const status = deckSizeStatus(options.mode, ids.length);
  const count = document.createElement("p");
  count.className = status.valid ? "deck-count is-valid" : "deck-count";
  count.textContent = `${ids.length} / ${limits.mainDeckMin}–${limits.mainDeckMax}`;
  if (status.reason !== null) {
    count.title = status.reason;
  }
  const list = document.createElement("ul");
  list.className = "deck-list";
  for (const cardId of new Set(ids)) {
    const card = options.cards.get(cardId);
    if (card === undefined) {
      continue;
    }
    const item = document.createElement("li");
    const row = action(card.name, false, () => options.onSelect(card.id));
    row.className = "deck-row";
    row.dataset.kind = card.kind;
    row.setAttribute("aria-pressed", card.id === options.selectedId ? "true" : "false");
    const copies = document.createElement("b");
    copies.textContent = `x${copiesInDeck(ids, card.id)}`;
    row.append(copies);
    item.append(row);
    list.append(item);
  }
  panel.append(title, toggle, count, list, lineageNote(options.mode));
  return panel;
}
function stagePanel(options: Parameters<typeof renderDeckPlace>[0], ids: readonly string[]): HTMLElement {
  const panel = document.createElement("section");
  panel.className = "stage-panel";
  const title = document.createElement("h2");
  title.textContent = "Carta selecionada";
  panel.append(title);
  const card = options.selectedId === null ? undefined : options.cards.get(options.selectedId);
  if (card === undefined) {
    const empty = document.createElement("p");
    empty.textContent = "Selecione uma carta.";
    panel.append(empty);
    return panel;
  }
  const owned = options.record.collection.find((item) => item.carta === card.id)?.quantidade ?? 0;
  const inDeck = copiesInDeck(ids, card.id);
  const listed = options.record.marketLocked.includes(card.id);
  const offer = deckEditOffer({ owned, inDeck, rarity: card.rarity, listed });
  panel.append(renderCardFace(card, bandFromCard(card), faceCopy(card, options.texts), `stage:${card.id}`));
  const meta = document.createElement("p");
  meta.textContent = `${card.name}. ${rarityLabel(card.rarity)}. Na coleção: ${owned}. No deck: ${inDeck}.`;
  const row = document.createElement("div");
  row.className = "stage-actions";
  if (offer.add.state === "enabled") {
    row.append(action("Adicionar ao deck", false, options.onAdd));
  } else if (offer.add.state === "disabled") {
    row.append(action("Adicionar ao deck", true, options.onAdd));
    row.append(reason(offer.add.reason));
  } else {
    row.append(reason(ADD_DISABLED_NO_COPIES));
  }
  if (offer.remove) {
    row.append(action("Remover do deck", listed, options.onRemove));
  }
  panel.append(meta, row);
  return panel;
}

function lineageNote(mode: GameMode): HTMLElement {
  const section = document.createElement("section");
  section.className = "lineage-soon";
  const title = document.createElement("h2");
  title.textContent = "Deck de Linhagem";
  const text = document.createElement("p");
  const max = MODE_CONFIGS[mode].lineageDeckMax;
  text.textContent = `Até ${max} cartas no ${mode === "classic" ? "Clássico" : "Blitz"}. em breve`;
  const button = action("Abrir Linhagem", true, () => undefined);
  button.setAttribute("aria-describedby", "lineage-soon");
  text.id = "lineage-soon";
  section.append(title, text, button);
  return section;
}

function collectionStrip(options: Parameters<typeof renderDeckPlace>[0]): HTMLElement {
  const section = document.createElement("section");
  section.className = "collection-panel";
  const title = document.createElement("h2");
  title.textContent = "Coleção";
  section.append(title, renderCollectionGrid({
    record: options.record,
    cards: options.cards,
    texts: options.texts,
    filter: options.filter,
    selectedId: options.selectedId,
    onFilter: options.onFilter,
    onSelect: options.onSelect,
  }));
  return section;
}

export function renderCollectionGrid(options: {
  readonly record: PlayerRecord;
  readonly cards: CardRegistry;
  readonly texts: ReadonlyMap<string, string>;
  readonly filter: CardFilter;
  readonly selectedId: string | null;
  readonly onFilter: (filter: CardFilter) => void;
  readonly onSelect: (cardId: string) => void;
  /** Mostra o catálogo inteiro (com 0 cópias nas que o jogador não tem). */
  readonly showAll?: boolean;
  readonly onShowAll?: (value: boolean) => void;
}): HTMLElement {
  const ownedEntries = options.record.collection
    .map((entry) => ({ card: options.cards.get(entry.carta), count: entry.quantidade }))
    .filter((entry): entry is { card: Card; count: number } => entry.card !== undefined);
  const owned = options.showAll === true
    ? options.cards.all().map((card) => ({ card, count: ownedEntries.find((entry) => entry.card.id === card.id)?.count ?? 0 }))
    : ownedEntries;
  const visible = filterCards(owned.map((entry) => entry.card), options.filter);
  const root = document.createElement("div");
  if (options.onShowAll !== undefined) {
    const onShowAll = options.onShowAll;
    const label = document.createElement("label");
    label.className = "choice";
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = options.showAll === true;
    toggle.addEventListener("change", () => onShowAll(toggle.checked));
    const text = document.createElement("span");
    text.textContent = `Ver o catálogo completo (${options.cards.all().length} cartas)`;
    label.append(toggle, text);
    root.append(label);
  }
  root.append(filterBar(owned.map((entry) => entry.card), options.filter, options.onFilter));
  const grid = document.createElement("div");
  grid.className = "collection-grid";
  if (visible.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "Nenhuma carta com esses filtros.";
    grid.append(empty);
  }
  visible.forEach((card, index) => {
    const count = owned.find((entry) => entry.card.id === card.id)?.count ?? 0;
    grid.append(renderCardTile({
      card,
      texts: options.texts,
      instanceKey: `collection:${card.id}`,
      focusKey: `collection-${card.id}`,
      pressed: card.id === options.selectedId,
      tabIndex: tabStop(index, visible.findIndex((item) => item.id === options.selectedId)),
      copies: count,
      onSelect: () => options.onSelect(card.id),
    }));
  });
  installCardGrid(grid);
  root.append(grid);
  return root;
}

function filterBar(cards: readonly Card[], filter: CardFilter, onFilter: (filter: CardFilter) => void): HTMLElement {
  const bar = document.createElement("div");
  bar.className = "filter-bar";
  const search = document.createElement("input");
  search.type = "search";
  search.value = filter.query;
  search.setAttribute("aria-label", "Buscar por nome");
  search.addEventListener("input", () => onFilter({ ...filter, query: search.value }));
  bar.append(labeled("Buscar por nome", search));
  bar.append(selectBox("Tipo", filter.kind, [["all", "Todos"], ...(["monster", "spell", "trap", "tower", "biome"] as const).map((kind) => [kind, kindLabel(kind)] as const)], (value) => onFilter({ ...filter, kind: asKindFilter(value) })));
  bar.append(selectBox("Raridade", filter.rarity, [["all", "Todas"], ...RARITY_ORDER.map((rarity) => [rarity, rarityLabel(rarity)] as const)], (value) => onFilter({ ...filter, rarity: asRarityFilter(value) })));
  bar.append(selectBox("Tag", filter.tag, [["all", "Todas"], ...tagsIn(cards).map((tag) => [tag, tagLabel(tag)] as const)], (value) => onFilter({ ...filter, tag: value })));
  bar.append(selectBox("Raça", filter.race, [["all", "Todas"], ...RACES.map((race) => [race, tagLabel(race)] as const)], (value) => onFilter({ ...filter, race: asRaceFilter(value) })));
  bar.append(selectBox("Classe", filter.cardClass, [["all", "Todas"], ...CLASSES.map((cardClass) => [cardClass, tagLabel(cardClass)] as const)], (value) => onFilter({ ...filter, cardClass: asClassFilter(value) })));
  bar.append(selectBox("Nível", String(filter.level), [["all", "Todos"], ...[1, 2, 3, 4, 5, 6, 7, 8].map((level) => [String(level), `Nv ${level}`] as const)], (value) => onFilter({ ...filter, level: asLevelFilter(value) })));
  return bar;
}

export type ShopTab = "caixas" | "decks" | "vendedor" | "mercado" | "forja";

export interface ForgeView {
  readonly essence: number;
  readonly enabled: boolean;
  readonly cardId: string | null;
  readonly note: string | null;
  readonly onPick: (cardId: string) => void;
  readonly onForge: (cardId: string) => void;
}

export function renderShopPlace(options: {
  readonly cards: CardRegistry;
  readonly texts: ReadonlyMap<string, string>;
  readonly tab: ShopTab;
  readonly onTab: (tab: ShopTab) => void;
  readonly forge: ForgeView;
  readonly openBoxId: string | null;
  readonly onOpenBox: (id: string) => void;
  readonly reveal: readonly string[];
  readonly onReveal: (ids: readonly string[]) => void;
}): HTMLElement {
  const page = document.createElement("div");
  page.className = "shop-page";
  const hero = document.createElement("header");
  hero.className = "shop-hero";
  const heading = document.createElement("h2");
  heading.textContent = "Loja do Reino";
  const tagline = document.createElement("p");
  tagline.className = "shop-tagline";
  tagline.textContent = "Caixas seladas, decks prontos e raridades do vendedor. Pague com Cristais ou Essência.";
  hero.append(heading, tagline);
  const banner = document.createElement("p");
  banner.className = "example-banner";
  banner.textContent = EXAMPLE_NOTICE;
  const tabs = document.createElement("div");
  tabs.className = "segment shop-tabs";
  tabs.setAttribute("role", "tablist");
  for (const tab of [["caixas", "Caixas"], ["decks", "Decks prontos"], ["vendedor", "Vendedor especial"], ["mercado", "Mercado"], ["forja", "Forja de Essência"]] as const) {
    const button = modeButton(tab[1], options.tab === tab[0], () => options.onTab(tab[0]));
    button.setAttribute("role", "tab");
    tabs.append(button);
  }
  page.append(hero, banner, tabs);
  const shop = exampleShowcase(options.cards.all().map((card) => card.id));
  const grid = document.createElement("div");
  grid.className = "shop-grid";
  switch (options.tab) {
    case "caixas":
      for (const box of shop.boxes) {
        grid.append(boxArticle(box, options));
      }
      page.append(grid);
      if (options.reveal.length > 0) {
        page.append(revealRow(options.reveal, options));
      }
      const open = shop.boxes.find((box) => box.id === options.openBoxId);
      if (open !== undefined) {
        page.append(ratesModal(open, options));
      }
      break;
    case "decks":
      for (const deck of shop.readyDecks) {
        grid.append(deckArticle(deck, options.cards));
      }
      page.append(grid);
      break;
    case "vendedor": {
      const note = document.createElement("p");
      note.className = "shop-note";
      note.textContent = "Só Essência. Estoque da semana, de exemplo.";
      page.append(note);
      for (const offer of shop.vendor) {
        grid.append(vendorArticle(offer, options.cards));
      }
      page.append(grid);
      break;
    }
    case "mercado": {
      const note = document.createElement("p");
      note.className = "shop-note";
      note.textContent = "Taxa de 10%. Piso e teto por raridade, em Cristais.";
      page.append(note);
      for (const listing of shop.listings) {
        const card = options.cards.get(listing.cardId);
        if (card === undefined) {
          continue;
        }
        grid.append(listingArticle(listing, card));
      }
      page.append(grid);
      break;
    }
    case "forja":
      page.append(forgePanel(options.forge, options.cards, options.texts));
      break;
    default: {
      const unexpected: never = options.tab;
      page.append(String(unexpected));
    }
  }
  return page;
}

/** Selo de preço dourado: número grande e a moeda embaixo. */
function priceSeal(price: number, currency: "Cristais" | "Essência"): HTMLElement {
  const seal = document.createElement("div");
  seal.className = currency === "Cristais" ? "price-seal is-crystal" : "price-seal is-essence";
  seal.setAttribute("role", "img");
  seal.setAttribute("aria-label", `${formatNumber(price)} ${currency}`);
  const icon = document.createElement("span");
  icon.className = currency === "Cristais" ? "balance-icon crystal" : "balance-icon essence";
  icon.setAttribute("aria-hidden", "true");
  const value = document.createElement("strong");
  value.setAttribute("aria-hidden", "true");
  value.textContent = formatNumber(price);
  const unit = document.createElement("small");
  unit.setAttribute("aria-hidden", "true");
  unit.textContent = currency;
  seal.append(icon, value, unit);
  return seal;
}

/** Cartas de maior raridade primeiro: viram a capa da caixa. */
function coverIds(cardIds: readonly string[], cards: CardRegistry, count: number): readonly string[] {
  const unique = Array.from(new Set(cardIds));
  const rank = (id: string): number => RARITY_ORDER.indexOf(cards.get(id)?.rarity ?? "comum");
  return unique
    .map((id, index) => ({ id, index }))
    .sort((a, b) => rank(b.id) - rank(a.id) || a.index - b.index)
    .slice(0, count)
    .map((item) => item.id);
}

function coverFan(ids: readonly string[], label: string): HTMLElement {
  const cover = document.createElement("div");
  cover.className = "box-cover";
  cover.setAttribute("role", "img");
  cover.setAttribute("aria-label", label);
  const glow = document.createElement("span");
  glow.className = "cover-glow";
  glow.setAttribute("aria-hidden", "true");
  cover.append(glow);
  // A carta mais rara fica no meio e na frente; as outras abrem em leque.
  const order = ids.length >= 3 ? [ids[1], ids[0], ids[2]] : [...ids];
  order.forEach((id, index) => {
    if (id === undefined) {
      return;
    }
    const slot = document.createElement("span");
    slot.className = `cover-card pos-${order.length === 3 ? index : 1}`;
    slot.setAttribute("aria-hidden", "true");
    slot.append(renderArtById(id));
    cover.append(slot);
  });
  return cover;
}

function boxArticle(box: ShopBox, options: Parameters<typeof renderShopPlace>[0]): HTMLElement {
  const article = document.createElement("article");
  article.className = "shop-card box-card";
  const cover = coverFan(coverIds(box.cardIds, options.cards, 3), `Capa da ${box.name}`);
  cover.append(priceSeal(box.crystalPrice, "Cristais"));
  const info = action("i", false, () => options.onOpenBox(box.id));
  info.className = "box-info";
  info.setAttribute("aria-label", `Taxas de raridade da ${box.name}`);
  const title = document.createElement("h2");
  title.textContent = box.name;
  const sub = document.createElement("p");
  sub.className = "shop-sub";
  sub.textContent = `${box.draws} cartas por caixa · ${box.cardIds.length} possíveis`;
  const buy = action("Abrir caixa (exemplo)", false, () => {
    options.onReveal(box.cardIds.slice(0, box.draws));
  });
  buy.classList.add("is-primary");
  const buttons = document.createElement("div");
  buttons.className = "shop-actions";
  buttons.append(buy);
  article.append(cover, info, title, sub, buttons);
  return article;
}

/** Modal das taxas: a chance de cada raridade vem da composição real da caixa. */
function ratesModal(box: ShopBox, options: Parameters<typeof renderShopPlace>[0]): HTMLElement {
  const overlay = document.createElement("div");
  overlay.className = "shop-modal";
  const dialog = document.createElement("div");
  dialog.className = "shop-modal-card";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", `Taxas de raridade da ${box.name}`);
  const title = document.createElement("h2");
  title.textContent = `Taxas · ${box.name}`;
  const chances = document.createElement("ul");
  chances.className = "shop-chances";
  for (const share of chancesByRarity(box.cardIds, (cardId) => options.cards.get(cardId)?.rarity ?? "comum")) {
    const item = document.createElement("li");
    item.dataset.rarity = share.rarity;
    item.textContent = `${rarityLabel(share.rarity)}: ${formatPercent(share.count, share.total)} (${share.count} de ${share.total})`;
    chances.append(item);
  }
  const names = document.createElement("p");
  names.className = "shop-names";
  names.textContent = box.cardIds.map((cardId) => options.cards.get(cardId)?.name ?? cardId).join(" · ");
  const close = action("Fechar", false, () => options.onOpenBox(box.id));
  close.classList.add("is-primary");
  const actions = document.createElement("div");
  actions.className = "shop-actions";
  actions.append(close);
  dialog.append(title, chances, names, actions);
  overlay.append(dialog);
  return overlay;
}

function revealRow(ids: readonly string[], options: Parameters<typeof renderShopPlace>[0]): HTMLElement {
  const reveal = document.createElement("div");
  reveal.className = "box-reveal";
  for (const cardId of ids) {
    const card = options.cards.get(cardId);
    if (card !== undefined) {
      reveal.append(renderCardFace(card, bandFromCard(card), faceCopy(card, options.texts), `reveal:${card.id}`));
    }
  }
  return reveal;
}

function forgePanel(forge: ForgeView, cards: CardRegistry, texts: ReadonlyMap<string, string>): HTMLElement {
  const panel = document.createElement("section");
  panel.className = "forge-panel";
  const title = document.createElement("h2");
  title.textContent = "Forja de Essência";
  const note = document.createElement("p");
  note.className = "shop-note";
  note.textContent = `Crie uma cópia de qualquer carta com Essência. Saldo: ${formatNumber(forge.essence)} Essência.`;
  const pick = document.createElement("select");
  const sorted = [...cards.all()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  for (const card of sorted) {
    const option = document.createElement("option");
    option.value = card.id;
    option.textContent = `${card.name} · ${rarityLabel(card.rarity)} · ${formatNumber(forgeCost(card.rarity))}`;
    pick.append(option);
  }
  const card = cards.get(forge.cardId ?? "") ?? sorted[0];
  pick.value = card?.id ?? "";
  pick.addEventListener("change", () => forge.onPick(pick.value));
  panel.append(title, note, labeled("Carta", pick));
  if (card !== undefined) {
    const cost = forgeCost(card.rarity);
    const button = action(`Forjar por ${formatNumber(cost)} Essência`, !forge.enabled || forge.essence < cost, () => forge.onForge(card.id));
    button.classList.add("is-primary");
    const actions = document.createElement("div");
    actions.className = "shop-actions";
    actions.append(button);
    const row = document.createElement("div");
    row.className = "forge-row";
    row.append(renderCardFace(card, bandFromCard(card), faceCopy(card, texts), `forge:${card.id}`), actions);
    panel.append(row);
  }
  if (!forge.enabled) {
    panel.append(reason("A Forja precisa de um perfil local com carteira."));
  }
  if (forge.note !== null) {
    const done = document.createElement("p");
    done.setAttribute("role", "status");
    done.textContent = forge.note;
    panel.append(done);
  }
  return panel;
}
function deckArticle(deck: ReadyDeckOffer, cards: CardRegistry): HTMLElement {
  const article = document.createElement("article");
  article.className = "shop-card box-card deck-offer";
  const ids = coverIds(deck.cards.map((entry) => entry.cardId), cards, 3);
  const cover = coverFan([deck.coverCardId, ...ids.filter((id) => id !== deck.coverCardId)].slice(0, 3), `Capa do deck ${deck.name}`);
  cover.append(priceSeal(deck.crystalPrice, "Cristais"));
  const title = document.createElement("h2");
  title.textContent = deck.name;
  const sub = document.createElement("p");
  sub.className = "shop-sub";
  sub.textContent = deck.description;
  const details = document.createElement("details");
  details.className = "shop-details";
  const summary = document.createElement("summary");
  summary.textContent = "Ver cartas do deck";
  const list = document.createElement("ul");
  for (const entry of deck.cards) {
    const item = document.createElement("li");
    item.textContent = `${cards.get(entry.cardId)?.name ?? entry.cardId} ×${entry.count}`;
    list.append(item);
  }
  details.append(summary, list);
  const buttons = document.createElement("div");
  buttons.className = "shop-actions";
  const buy = action("Comprar (exemplo)", true, () => undefined);
  buy.classList.add("is-primary");
  buttons.append(buy);
  article.append(cover, title, sub, details, buttons);
  return article;
}

function vendorArticle(offer: VendorOffer, cards: CardRegistry): HTMLElement {
  const article = document.createElement("article");
  article.className = "shop-card offer-card";
  const card = offer.cardId === null ? undefined : cards.get(offer.cardId);
  const name = offer.cardId === null ? "Sem carta Mítica no catálogo" : card?.name ?? offer.cardId;
  const cover = document.createElement("div");
  cover.className = "offer-art";
  cover.dataset.rarity = offer.rarity;
  if (offer.cardId !== null) {
    cover.append(renderArtById(offer.cardId));
  } else {
    const empty = document.createElement("span");
    empty.className = "offer-empty";
    empty.textContent = "?";
    empty.setAttribute("aria-hidden", "true");
    cover.append(empty);
  }
  cover.append(priceSeal(offer.priceEssence, "Essência"));
  const title = document.createElement("h2");
  title.textContent = name;
  const sub = document.createElement("p");
  sub.className = "shop-sub";
  sub.textContent = `${rarityLabel(offer.rarity)}. ${formatNumber(offer.priceEssence)} Essência. Estoque ${offer.stock}.`;
  article.append(cover, title, sub);
  return article;
}

function listingArticle(listing: MarketListing, card: Card): HTMLElement {
  const article = document.createElement("article");
  article.className = "shop-card offer-card market-card";
  const cover = document.createElement("div");
  cover.className = "offer-art";
  cover.dataset.rarity = card.rarity;
  cover.append(renderArtById(card.id));
  cover.append(priceSeal(listing.priceCrystals, "Cristais"));
  const split = marketSplit(listing.priceCrystals);
  const title = document.createElement("h2");
  title.textContent = card.name;
  const sub = document.createElement("p");
  sub.className = "shop-sub";
  sub.textContent = `${listing.sellerLabel}: ${formatNumber(listing.priceCrystals)} Cristais. Taxa ${formatNumber(split.fee)}.`;
  article.append(cover, title, sub);
  return article;
}



export function renderProfile(record: PlayerRecord): HTMLElement {
  const page = document.createElement("div");
  const title = document.createElement("h2");
  title.textContent = "Extrato";
  const note = document.createElement("p");
  note.className = "example-banner";
  note.textContent = "Histórico de exemplo. Nenhuma compra foi feita de verdade.";
  page.append(title, note, ledgerList(record.ledger));
  return page;
}

export function renderStarterPick(onPick: (starterId: string) => void): HTMLElement {
  const page = document.createElement("main");
  page.className = "starter-screen";
  const form = document.createElement("form");
  form.className = "starter-pick";
  form.setAttribute("aria-labelledby", "starter-title");
  const title = document.createElement("h1");
  title.id = "starter-title";
  title.textContent = "Escolha seu deck";
  const intro = document.createElement("p");
  intro.className = "starter-intro";
  intro.textContent = "O primeiro deck é grátis. Escolha um dos dois iniciais.";
  const group = document.createElement("fieldset");
  group.className = "starter-boxes";
  const legend = document.createElement("legend");
  legend.className = "sr-only";
  legend.textContent = "Decks iniciais";
  group.append(legend);
  const confirm = document.createElement("button");
  confirm.type = "submit";
  confirm.className = "starter-confirm";
  confirm.textContent = "Confirmar deck";
  confirm.disabled = true;
  let chosen: string | null = null;
  for (const starter of exampleShowcase().readyDecks) {
    const box = document.createElement("label");
    box.className = "starter-box";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "starter";
    input.value = starter.deckId;
    input.className = "sr-only";
    input.addEventListener("change", () => {
      chosen = starter.deckId;
      confirm.disabled = false;
      confirm.textContent = `Confirmar ${starter.name}`;
    });
    const cover = document.createElement("span");
    cover.className = "starter-cover";
    cover.append(renderArtById(starter.coverCardId));
    const ribbon = document.createElement("span");
    ribbon.className = "starter-ribbon";
    ribbon.textContent = "Deck inicial";
    const name = document.createElement("span");
    name.className = "starter-name";
    name.textContent = starter.name;
    const description = document.createElement("span");
    description.className = "starter-desc";
    description.textContent = starter.description;
    const mark = document.createElement("span");
    mark.className = "starter-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "Selecionado";
    box.append(input, cover, ribbon, name, description, mark);
    group.append(box);
  }
  form.append(title, intro, group, confirm);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (chosen !== null) {
      onPick(chosen);
    }
  });
  page.append(form);
  return page;
}

function ledgerList(lines: readonly Movimento[]): HTMLElement {
  const list = document.createElement("ul");
  list.setAttribute("aria-label", "Histórico");
  for (const line of lines) {
    const item = document.createElement("li");
    const crystals = line.crystals === 0 ? "" : ` ${line.crystals > 0 ? "+" : ""}${formatNumber(line.crystals)} Cristais`;
    const essence = line.essence === 0 ? "" : ` ${line.essence > 0 ? "+" : ""}${formatNumber(line.essence)} Essência`;
    item.textContent = `${kindName(line.kind)}: ${line.text}.${crystals}${essence}`;
    list.append(item);
  }
  return list;
}

function kindName(kind: Movimento["kind"]): string {
  switch (kind) {
    case "compra":
      return "Compra";
    case "abertura":
      return "Abertura";
    case "recompensa":
      return "Recompensa";
    case "forja":
      return "Forja";
    case "venda":
      return "Venda";
    default: {
      const unexpected: never = kind;
      return String(unexpected);
    }
  }
}

function selectBox(
  label: string,
  value: string,
  choices: readonly (readonly [string, string])[],
  onChange: (value: string) => void,
): HTMLLabelElement {
  const wrapper = document.createElement("label");
  wrapper.textContent = label;
  const select = document.createElement("select");
  select.setAttribute("aria-label", label);
  for (const [choiceValue, choiceLabel] of choices) {
    const option = document.createElement("option");
    option.value = choiceValue;
    option.textContent = choiceLabel;
    option.selected = choiceValue === value;
    select.append(option);
  }
  select.addEventListener("change", () => onChange(select.value));
  wrapper.append(select);
  return wrapper;
}

function labeled(text: string, control: HTMLElement): HTMLLabelElement {
  const wrapper = document.createElement("label");
  wrapper.textContent = text;
  wrapper.append(control);
  return wrapper;
}

export function modeButton(label: string, pressed: boolean, onClick: () => void): HTMLButtonElement {
  const button = action(label, false, onClick);
  button.setAttribute("aria-pressed", pressed ? "true" : "false");
  return button;
}

function action(label: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener("click", onClick);
  return button;
}

function reason(text: string): HTMLParagraphElement {
  const line = document.createElement("p");
  line.className = "soon";
  line.textContent = text;
  return line;
}
