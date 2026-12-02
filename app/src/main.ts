import catalogFile from "../../catalog/cards.json";
import { chooseAction } from "../../src/ai/bot";
import type { BotBrain, BotLevel } from "../../src/ai/bot";
import { isLadderUnlocked, ladderBot, ladderDeckIds, ladderSkill, nextLadderLevel } from "../../src/ai/ladder";
import { buildDeck, starterCardIds } from "../../src/catalog/index";
import { GameMatch, createSeededRng } from "../../src/domain/index";
import type { GameMode } from "../../src/domain/index";
import { renderCardEditor, resetCardEditor } from "./admin/cardEditor";
import { apiUrl, loginAccount, registerAccount } from "./api";
import { probeServer, rememberServer, serverFieldValue, readStoredServer } from "./serverUrl";
import type { Session } from "./api";
import { CardRegistry, CatalogCache } from "../../src/catalog/index";
import type { CardRegistryResult } from "../../src/catalog/index";
import { MemoryStorageAdapter } from "../../src/persistence/index";
import { catalogEffectText } from "./board/catalogText";
import { applyDuelInput, initialDuelView } from "./board/duel";
import type { DuelInput, DuelViewState } from "./board/duel";
import { resetDrawTracking } from "./board/draw";
import { resetFieldTracking } from "./board/fieldDiff";
import { watchDuel } from "./board/fx";
import type { BoardFx } from "./board/fx";
import { brasaShowcase } from "./board/showcase";
import { renderDuel } from "./board/view";
import { ADMIN_SECTION_LABEL, DEFAULT_TEST_DUEL, INITIAL_SCREEN, TEST_DUEL_DECKS, accessTokenExpired, aiDuelRequest, menuFor, pvpHint, showDragonTable, testDuelRequest } from "./home";
import type { MenuAccess, MenuEntry, MenuEntryId, TestDuelRequest, TestDuelSetup } from "./home";
import { EMPTY_CARD_FILTER } from "./shell/cardFilters";
import type { CardFilter } from "./shell/cardFilters";
import { deckSizeStatus } from "./shell/deckRules";
import { modeButton, renderCollectionGrid, renderDeckPlace, renderProfile, renderShopPlace, renderStarterPick } from "./shell/places";
import { renderArtById } from "./board/face";
import { renderLadderPlace, renderLadderResult } from "./shell/ladderPlace";
import { applyLadderWin, applyStarter, forgeCard, createExamplePlayerData, editDeck, freshAccount, guestRecord } from "./shell/playerData";
import type { LadderOutcome } from "./shell/playerData";
import type { ShopTab } from "./shell/places";
import { loadLocalProfile, localProfileStorage, newLocalProfile, saveLocalProfile, usernameProblem } from "./shell/localProfile";
import type { LocalProfile } from "./shell/localProfile";
import type { PlayerDataService, PlayerRecord } from "./shell/playerData";
import { renderUpdateScreen, stubUpdateView } from "./updateScreen";
import type { UpdateView } from "./updateScreen";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "./theme.css";
import "./shell/shell.css";
import "./style.css";

type Screen = "update" | "gate" | "starter" | "menu" | "battle" | "deck" | "collection" | "shop" | "profile" | "login" | "register" | "local-register" | "server" | "admin" | "test-duel" | "online" | "bot" | "ladder";

/** Telas da área Admin. Somem assim que a sessão deixa de ser ADMIN. */
const ADMIN_SCREENS: readonly Screen[] = ["admin", "test-duel"];

let loaded: CardRegistryResult = CardRegistry.fromJSON(JSON.stringify(catalogFile));
let session: Session | null = null;

const root = document.querySelector("#app");
if (root === null) {
  throw new Error("Elemento #app ausente.");
}
const app = root;

const updateView: UpdateView = stubUpdateView({
  dev: import.meta.env.DEV,
  online: navigator.onLine,
  preview: new URLSearchParams(window.location.search).get("atualizacao"),
});
let screen: Screen = updateView.phase === "current" ? INITIAL_SCREEN : "update";
/** Perfil local em uso (criado neste aparelho, sem servidor). `null` com convidado ou conta do servidor. */
let localProfile: LocalProfile | null = null;
/** Perfil local salvo no aparelho, oferecido na tela de entrada. */
let savedProfile: LocalProfile | null = null;
const profileStorage = localProfileStorage();
let guest = false;
let offlinePlay = updateView.phase === "offline";
let battleMode: GameMode = "classic";
let battleLevel: BotLevel = "easy";
let battleNote: string | null = null;
let guestStarter = "vanguarda-do-reino";
let player: PlayerRecord = guestRecord();
let playerService: PlayerDataService = createExamplePlayerData(player);
let cardFilter: CardFilter = EMPTY_CARD_FILTER;
/** Coleção: mostra o catálogo inteiro em vez de só as cartas do jogador. */
let collectionShowAll = false;
/** Motivo da última recusa ao adicionar ou remover carta do deck. */
let deckNote: string | null = null;
let selectedCardId: string | null = null;
let shopTab: ShopTab = "caixas";
let openBoxId: string | null = null;
let reveal: readonly string[] = [];
let forgeCardId: string | null = null;
let forgeNote: string | null = null;
let testSetup: TestDuelSetup = DEFAULT_TEST_DUEL;
/** Pedido da partida de teste em curso. `null` no duelo normal. */
let testDuel: TestDuelRequest | null = null;
void refreshCatalog().catch(() => undefined).finally(draw);
void loadLocalProfile(profileStorage).then((found) => {
  savedProfile = found;
  if (screen === "gate") {
    draw();
  }
});

/** Grava o perfil local (se houver um em uso) depois de qualquer mudança em `player`. */
function persistLocal(): void {
  if (localProfile === null) {
    return;
  }
  localProfile = { ...localProfile, record: player };
  savedProfile = localProfile;
  void saveLocalProfile(profileStorage, localProfile);
}

function enterLocalProfile(profile: LocalProfile): void {
  localProfile = profile;
  savedProfile = profile;
  guest = false;
  session = null;
  offlinePlay = false;
  player = profile.record;
  playerService = createExamplePlayerData(player);
  screen = profile.record.starterChosen ? "menu" : "starter";
  draw();
}

function draw(): void {
  app.replaceChildren();
  enforceAdminAccess();
  if (isAdmin()) {
    app.append(adminBadge());
  }
  switch (screen) {
    case "update":
      app.append(renderUpdateScreen(updateView, {
        enter: () => {
          offlinePlay = false;
          screen = "gate";
          draw();
        },
        guest: () => {
          offlinePlay = true;
          guest = true;
          session = null;
          localProfile = null;
          player = guestRecord();
          playerService = createExamplePlayerData(player);
          screen = "menu";
          draw();
        },
      }));
      return;
    case "gate":
      app.append(renderGate());
      return;
    case "starter":
      app.append(renderStarterPick((starterId) => {
        void playerService.chooseStarter(starterId).then((record) => {
          player = record;
          persistLocal();
          screen = "menu";
          draw();
        });
      }));
      return;
    case "deck": {
      const deckPage = renderDeckPlace({
        record: player,
        cards: catalogRegistry(),
        texts: effectText,
        mode: battleMode,
        selectedId: selectedCardId,
        filter: cardFilter,
        onMode: (mode) => {
          battleMode = mode;
          draw();
        },
        onSelect: (cardId) => {
          selectedCardId = cardId;
          draw();
        },
        onFilter: (filter) => {
          cardFilter = filter;
          draw();
        },
        onAdd: () => changeDeck(1),
        onRemove: () => changeDeck(-1),
      });
      if (deckNote !== null) {
        const note = document.createElement("p");
        note.className = "deck-note";
        note.setAttribute("role", "alert");
        note.textContent = deckNote;
        deckPage.prepend(note);
      }
      app.append(pageWithWallet(deckPage));
      return;
    }
    case "collection":
      app.append(pageWithWallet(renderCollectionGrid({
        record: player,
        cards: catalogRegistry(),
        texts: effectText,
        filter: cardFilter,
        selectedId: selectedCardId,
        showAll: collectionShowAll,
        onShowAll: (value) => {
          collectionShowAll = value;
          draw();
        },
        onFilter: (filter) => {
          cardFilter = filter;
          draw();
        },
        onSelect: (cardId) => {
          selectedCardId = cardId;
          draw();
        },
      })));
      return;
    case "shop":
      app.append(pageWithWallet(renderShopPlace({
        cards: catalogRegistry(),
        texts: effectText,
        tab: shopTab,
        onTab: (tab) => {
          shopTab = tab;
          reveal = [];
          forgeNote = null;
          draw();
        },
        forge: {
          essence: player.essence,
          enabled: player.economy,
          cardId: forgeCardId,
          note: forgeNote,
          onPick: (cardId) => {
            forgeCardId = cardId;
            forgeNote = null;
            draw();
          },
          onForge: forgeSelected,
        },
        openBoxId,
        onOpenBox: (id) => {
          openBoxId = openBoxId === id ? null : id;
          draw();
        },
        reveal,
        onReveal: (ids) => {
          reveal = ids;
          openBoxId = shopTab === "caixas" ? openBoxId : null;
          draw();
        },
      })));
      return;
    case "profile":
      app.append(pageWithWallet(renderProfile(player), localProfile?.username ?? null));
      return;
    case "menu":
      app.append(renderMenu());
      return;
    case "battle":
      app.append(renderBattle());
      return;
    case "ladder":
      app.append(renderLadder());
      return;
    case "login":
      app.append(renderAuth("login"));
      return;
    case "register":
      app.append(renderAuth("register"));
      return;
    case "local-register":
      app.append(renderLocalRegister());
      return;
    case "server":
      app.append(renderServerGate());
      return;
    case "admin":
      app.append(renderAdmin());
      return;
    case "test-duel":
      app.append(renderTestDuel());
      return;
    case "online":
      app.append(renderOnline());
      return;
    case "bot":
      app.append(renderBot());
      return;
    default: {
      const unexpected: never = screen;
      throw new Error(`Tela inválida: ${String(unexpected)}.`);
    }
  }
}

function renderGate(): HTMLElement {
  const main = document.createElement("main");
  main.className = "gate";
  const title = document.createElement("h1");
  title.textContent = "Convergência";
  const intro = document.createElement("p");
  intro.textContent = offlinePlay
    ? "Sem conexão. Seu perfil local e o convidado funcionam sem internet."
    : "Escolha como entrar. Perfil e convidado não precisam de servidor.";
  const nav = document.createElement("div");
  nav.className = "gate-nav";
  nav.setAttribute("aria-label", "Entrada");
  if (savedProfile !== null) {
    const profile = savedProfile;
    nav.append(actionButton(`Continuar como ${profile.username}`, () => {
      enterLocalProfile(profile);
    }));
  }
  nav.append(
    actionButton(savedProfile === null ? "Criar perfil" : "Criar outro perfil", () => {
      screen = "local-register";
      draw();
    }),
    actionButton("Entrar como convidado", () => {
      guest = true;
      session = null;
      localProfile = null;
      player = guestRecord();
      playerService = createExamplePlayerData(player);
      screen = "menu";
      draw();
    }),
    offlinePlay ? disabledButton("Servidor (online e admin)") : actionButton("Servidor (online e admin)", () => {
      screen = "server";
      draw();
    }),
  );
  main.append(title, intro, nav);
  return main;
}

/** Criar perfil neste aparelho: só o nome. Nada de servidor, email ou senha. */
function renderLocalRegister(): HTMLElement {
  const main = document.createElement("main");
  const title = document.createElement("h1");
  title.textContent = "Criar perfil";
  const intro = document.createElement("p");
  intro.textContent = "O perfil fica salvo neste aparelho e não precisa de servidor nem de internet.";
  const form = document.createElement("form");
  form.className = "toolbar";
  const name = field("text", "Nome do perfil");
  name.input.autocomplete = "off";
  name.input.maxLength = 20;
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  const create = (): void => {
    const problem = usernameProblem(name.input.value);
    if (problem !== null) {
      message.textContent = problem;
      return;
    }
    const profile = newLocalProfile(name.input.value, new Date().toISOString());
    void saveLocalProfile(profileStorage, profile);
    enterLocalProfile(profile);
  };
  form.append(
    name.label,
    actionButton("Criar perfil", create),
    actionButton("Voltar", () => {
      screen = "gate";
      draw();
    }),
    message,
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    create();
  });
  main.append(title, intro, form);
  return main;
}

/** Só aqui aparece o servidor: jogar online e o login de admin. */
function renderServerGate(): HTMLElement {
  const main = document.createElement("main");
  main.className = "gate";
  const title = document.createElement("h1");
  title.textContent = "Servidor";
  const intro = document.createElement("p");
  intro.textContent = "Só para jogar online e para o admin. Quem joga offline não precisa disto.";
  const nav = document.createElement("div");
  nav.className = "gate-nav";
  nav.setAttribute("aria-label", "Servidor");
  nav.append(
    actionButton("Entrar no servidor", () => {
      screen = "login";
      draw();
    }),
    actionButton("Criar conta online", () => {
      screen = "register";
      draw();
    }),
    renderServerSettings(),
    actionButton("Voltar", () => {
      screen = "gate";
      draw();
    }),
  );
  main.append(title, intro, nav);
  return main;
}

function renderServerSettings(): HTMLElement {
  const details = document.createElement("details");
  details.className = "server-settings";
  const summary = document.createElement("summary");
  summary.textContent = "Configurações de servidor";
  const label = document.createElement("label");
  label.textContent = "Servidor";
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "192.168.0.10:3001";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Servidor");
  input.value = serverFieldValue(import.meta.env.VITE_API_URL ?? "", readStoredServer(localStorage));
  input.addEventListener("change", () => {
    rememberServer(localStorage, input.value);
  });
  label.append(input);
  const hint = document.createElement("p");
  hint.className = "soon";
  hint.textContent = "IP da rede local. Vazio usa o endereço do aplicativo.";
  details.append(summary, label, hint);
  return details;
}

function forgeSelected(cardId: string): void {
  const card = catalogRegistry().get(cardId);
  if (card === undefined) {
    return;
  }
  const result = forgeCard(player, card.id, card.name, card.rarity);
  if (result.ok) {
    player = result.record;
    playerService = createExamplePlayerData(player);
    persistLocal();
    forgeNote = `${card.name} forjada e adicionada à coleção.`;
  } else {
    forgeNote = result.motivo;
  }
  forgeCardId = cardId;
  draw();
}

function renderMenu(): HTMLElement {
  const main = document.createElement("main");
  main.className = "menu-split";
  const art = document.createElement("div");
  art.className = "menu-art";
  const title = document.createElement("h1");
  title.textContent = "Convergência";
  art.append(renderArtById("rei-aldren"), title);
  const panel = document.createElement("div");
  panel.className = "menu-panel";
  const intro = document.createElement("p");
  intro.textContent = guest ? "Convidado. Seus dados não são salvos." : localProfile !== null ? `Perfil ${localProfile.username}. Salvo neste aparelho.` : "Escolha uma entrada.";
  if (menuAccess() === "account") {
    panel.append(walletBar());
  }
  const entries = menuFor(currentAccess());
  const battle = entries.find((item) => item.id === "battle");
  const play = actionButton("BATALHAR", () => openHome("battle"));
  play.className = "menu-play";
  play.disabled = battle?.ready !== true;
  const modes = document.createElement("div");
  modes.className = "segment";
  modes.setAttribute("aria-label", "Modo do duelo");
  modes.append(
    modeButton("Clássico", battleMode === "classic", () => {
      battleMode = "classic";
      draw();
    }),
    modeButton("Blitz", battleMode === "blitz", () => {
      battleMode = "blitz";
      draw();
    }),
  );
  const nav = document.createElement("nav");
  nav.className = "menu-nav";
  nav.setAttribute("aria-label", "Menu principal");
  for (const entry of entries.filter((item) => item.section === "player" && item.id !== "battle")) {
    nav.append(menuButton(entry));
  }
  nav.append(actionButton("Sair", () => {
    guest = false;
    session = null;
    localProfile = null;
    botMatch = null;
    testDuel = null;
    screen = "gate";
    draw();
  }));
  panel.append(intro, play, modes, nav);
  const adminEntries = entries.filter((item) => item.section === "admin");
  if (adminEntries.length > 0) {
    const area = document.createElement("section");
    area.className = "admin-area";
    area.setAttribute("aria-labelledby", "admin-area-title");
    const heading = document.createElement("h2");
    heading.id = "admin-area-title";
    heading.textContent = ADMIN_SECTION_LABEL;
    const adminNav = document.createElement("nav");
    adminNav.className = "menu-nav";
    adminNav.setAttribute("aria-label", ADMIN_SECTION_LABEL);
    for (const entry of adminEntries) {
      adminNav.append(menuButton(entry));
    }
    area.append(heading, adminNav);
    panel.append(area);
  }
  main.append(art, panel);
  return main;
}

function menuButton(entry: MenuEntry): HTMLElement {
  if (entry.ready) {
    return actionButton(entry.label, () => openHome(entry.id));
  }
  const block = document.createElement("div");
  const button = disabledButton(entry.label);
  const hintId = `soon-${entry.id}`;
  button.setAttribute("aria-describedby", hintId);
  const hint = document.createElement("p");
  hint.id = hintId;
  hint.className = "soon";
  hint.textContent = entry.hint ?? "em breve";
  block.append(button, hint);
  return block;
}

function openHome(id: MenuEntryId): void {
  switch (id) {
    case "test-duel":
      battleNote = null;
      screen = "test-duel";
      draw();
      return;
    case "card-creator":
      screen = "admin";
      draw();
      return;
    case "battle":
      battleNote = null;
      screen = "battle";
      draw();
      return;
    case "deck":
    case "collection":
    case "shop":
    case "profile":
      screen = id;
      draw();
      return;
    default: {
      const unexpected: never = id;
      throw new Error(`Entrada inválida: ${String(unexpected)}.`);
    }
  }
}

function renderBattle(): HTMLElement {
  const main = document.createElement("main");
  const title = document.createElement("h1");
  title.textContent = "Batalhar";
  const mode = document.createElement("fieldset");
  mode.className = "choice-set";
  const modeLegend = document.createElement("legend");
  modeLegend.textContent = "Modo";
  mode.append(
    modeLegend,
    choice("battle-mode", "classic", "Clássico", battleMode === "classic", () => {
      battleMode = "classic";
    }),
    choice("battle-mode", "blitz", "Blitz (3 slots)", battleMode === "blitz", () => {
      battleMode = "blitz";
    }),
  );
  const level = document.createElement("fieldset");
  level.className = "choice-set";
  const levelLegend = document.createElement("legend");
  levelLegend.textContent = "Dificuldade";
  level.append(
    levelLegend,
    choice("battle-level", "easy", "Fácil", battleLevel === "easy", () => {
      battleLevel = "easy";
    }),
    choice("battle-level", "normal", "Normal", battleLevel === "normal", () => {
      battleLevel = "normal";
    }),
  );
  const ladderCta = document.createElement("section");
  ladderCta.className = "ladder-cta";
  const ladderTitle = document.createElement("h2");
  ladderTitle.textContent = "Escada de Oponentes";
  const ladderInfo = document.createElement("p");
  const nextBot = ladderBot(nextLadderLevel(player.ladderCleared ?? 0) ?? 10)?.name ?? "";
  ladderInfo.textContent = (player.ladderCleared ?? 0) >= 10
    ? "Escada completa: 10 de 10 oponentes vencidos."
    : `Vencidos: ${player.ladderCleared ?? 0} de 10. Próximo: ${nextBot}.`;
  ladderCta.append(ladderTitle, ladderInfo, actionButton("Subir a escada", () => {
    screen = "ladder";
    ladderNote = null;
    draw();
  }));
  const ai = document.createElement("section");
  const aiTitle = document.createElement("h2");
  aiTitle.textContent = "J x IA";
  const deckIds = activeDeckIds();
  const size = deckSizeStatus(battleMode, deckIds.length);
  const start = actionButton("Batalhar contra a IA", () => {
    startAiDuel(aiDuelRequest(battleMode, battleLevel));
  });
  start.disabled = !size.valid;
  if (!size.valid && size.reason !== null) {
    start.setAttribute("aria-describedby", "deck-size");
  }
  ai.append(aiTitle, start);
  if (!size.valid && size.reason !== null) {
    const why = document.createElement("p");
    why.id = "deck-size";
    why.className = "soon";
    why.textContent = size.reason;
    ai.append(why);
  }
  if (guest || offlinePlay) {
    const pick = document.createElement("fieldset");
    pick.className = "choice-set";
    const legend = document.createElement("legend");
    legend.textContent = "Deck inicial";
    pick.append(legend);
    for (const starter of [["vanguarda-do-reino", "Vanguarda do Reino"], ["marcha-da-necropole", "Marcha da Necrópole"]] as const) {
      pick.append(choice("guest-starter", starter[0], starter[1], guestStarter === starter[0], () => {
        guestStarter = starter[0];
        draw();
      }));
    }
    ai.append(pick);
  }
  if (showDragonTable(import.meta.env.DEV)) {
    ai.append(actionButton("Mesa com Dragão Brasa", () => {
      startBrasa();
    }));
  }
  const pvp = document.createElement("section");
  const pvpTitle = document.createElement("h2");
  pvpTitle.textContent = "J x J";
  const hint = document.createElement("p");
  hint.className = "soon";
  hint.id = "pvp-soon";
  hint.textContent = pvpHint(guest || session === null);
  const pvpButton = disabledButton("J x J");
  pvpButton.setAttribute("aria-describedby", "pvp-soon");
  pvp.append(pvpTitle, pvpButton, hint);
  if (battleNote !== null) {
    const note = document.createElement("p");
    note.setAttribute("role", "alert");
    note.textContent = battleNote;
    main.append(title, ladderCta, mode, level, ai, pvp, note);
  } else {
    main.append(title, ladderCta, mode, level, ai, pvp);
  }
  main.append(actionButton("Voltar", () => {
    screen = "menu";
    draw();
  }));
  return main;
}

function renderLadder(): HTMLElement {
  const ids = activeDeckIds();
  const size = deckSizeStatus(battleMode, ids.length);
  return pageWithWallet(renderLadderPlace({
    cleared: player.ladderCleared ?? 0,
    mode: battleMode,
    onMode: (mode) => {
      battleMode = mode;
      draw();
    },
    onChallenge: startLadderDuel,
    blocked: size.valid ? null : size.reason,
    note: ladderNote,
  }), null, "battle");
}

function startLadderDuel(level: number): void {
  testDuel = null;
  const cleared = player.ladderCleared ?? 0;
  if (!isLadderUnlocked(cleared, level)) {
    ladderNote = "Esse oponente ainda está bloqueado: vença o anterior primeiro.";
    draw();
    return;
  }
  const size = deckSizeStatus(battleMode, activeDeckIds().length);
  if (!size.valid) {
    ladderNote = size.reason;
    draw();
    return;
  }
  if (!startBot(battleMode, ladderSkill(level), undefined, undefined, { level, botCardIds: ladderDeckIds(level, battleMode) })) {
    ladderNote = duelError;
    screen = "ladder";
    draw();
    return;
  }
  screen = "bot";
  draw();
}

function choice(name: string, value: string, label: string, checked: boolean, onPick: () => void): HTMLLabelElement {
  const wrapper = document.createElement("label");
  wrapper.className = "choice";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = name;
  input.value = value;
  input.checked = checked;
  input.addEventListener("change", () => {
    if (input.checked) {
      onPick();
    }
  });
  const text = document.createElement("span");
  text.textContent = label;
  wrapper.append(input, text);
  return wrapper;
}

function disabledButton(label: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.disabled = true;
  button.textContent = label;
  return button;
}

async function refreshCatalog(): Promise<void> {
  const adapter = new MemoryStorageAdapter();
  await adapter.set("catalog:current", JSON.stringify(catalogFile));
  const cache = new CatalogCache(adapter, async () => {
    const latest = await fetch(apiUrl("/catalog/latest"));
    if (!latest.ok) {
      throw new Error("sem catálogo");
    }
    const meta = (await latest.json()) as { version: number };
    const document = await fetch(apiUrl(`/catalog/${meta.version}`));
    if (!document.ok) {
      throw new Error("sem versão");
    }
    return document.text();
  }, apiUrl("/catalog/latest"));
  const synced = await cache.sync();
  if (synced.ok) {
    loaded = synced;
  }
}

function renderAuth(mode: "login" | "register"): HTMLElement {
  const main = document.createElement("main");
  const title = document.createElement("h1");
  title.textContent = mode === "login" ? "Entrar no servidor" : "Criar conta online";
  const form = document.createElement("form");
  form.className = "toolbar";
  const server = field("text", "Servidor");
  server.input.placeholder = "192.168.0.10:3001";
  server.input.spellcheck = false;
  server.input.value = serverFieldValue(import.meta.env.VITE_API_URL ?? "", readStoredServer(localStorage));
  const email = field("email", "Email");
  const password = field("password", "Senha");
  const username = field("text", "Usuário");
  const message = document.createElement("p");
  form.append(server.label, email.label, password.label);
  if (mode === "register") {
    form.insertBefore(username.label, email.label);
  }
  form.append(
    actionButton(mode === "login" ? "Entrar" : "Criar conta", () => {
      void submitAuth(mode, server.input.value, email.input.value, password.input.value, username.input.value, message);
    }),
    actionButton("Voltar", () => {
      screen = "server";
      draw();
    }),
    message,
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
  });
  main.append(title, form);
  return main;
}

async function submitAuth(
  mode: "login" | "register",
  serverInput: string,
  email: string,
  password: string,
  username: string,
  message: HTMLElement,
): Promise<void> {
  rememberServer(localStorage, serverInput);
  const health = await probeServer(apiUrl(""), fetch);
  if (health !== null) {
    message.textContent = health;
    return;
  }
  if (mode === "register") {
    const created = await registerAccount(email, username, password);
    if (created !== null) {
      message.textContent = created;
      return;
    }
    guest = false;
    offlinePlay = false;
    localProfile = null;
    player = freshAccount();
    playerService = createExamplePlayerData(player);
    screen = "starter";
    draw();
    return;
  }
  const result = await loginAccount(email, password);
  if (typeof result === "string") {
    message.textContent = result;
    return;
  }
  session = result;
  guest = false;
  offlinePlay = false;
  localProfile = null;
  player = applyStarter(freshAccount(), "vanguarda-do-reino");
  playerService = createExamplePlayerData(player);
  screen = "menu";
  draw();
}

/** Criador de cartas: o editor mora em admin/cardEditor.ts e a lógica pura em admin/cardForm.ts. */
function renderAdmin(): HTMLElement {
  return renderCardEditor({
    token: () => (isAdmin() && session !== null ? session.accessToken : null),
    onDenied: adminDenied,
    onBack: () => {
      screen = "menu";
      draw();
    },
  });
}

let botMatch: GameMatch | null = null;
let botBrain: BotBrain = "easy";
/** Nível da escada em disputa. `null` fora da escada (duelo livre, teste do admin, mesa do Dragão). */
let ladderLevel: number | null = null;
/** Resultado do duelo da escada, preenchido uma única vez quando a partida acaba. */
let ladderEnd: { readonly won: boolean; readonly outcome: LadderOutcome | null } | null = null;
let ladderNote: string | null = null;
let duelView: DuelViewState = initialDuelView();
let duelError: string | null = null;
let boardFx: BoardFx[] = [];
let stopWatch: (() => void) | null = null;
const botRng = createSeededRng(9);
const effectText = catalogEffectText(catalogFile);

function renderBot(): HTMLElement {
  const main = document.createElement("main");
  main.className = botMatch === null ? "" : "duel-screen";
  if (botMatch === null) {
    const title = document.createElement("h1");
    title.textContent = "Jogar contra bot";
    const note = document.createElement("p");
    note.textContent = duelError ?? "O catálogo ainda não carregou.";
    main.append(title, note);
    return main;
  }
  main.append(renderDuel({
    state: botMatch.getState(),
    viewer: 0,
    view: duelView,
    texts: effectText,
    error: duelError,
    fx: boardFx,
    ...(ladderLevel === null ? {} : { opponentName: ladderBot(ladderLevel)?.name ?? "Oponente" }),
    onBack: () => {
      botMatch = null;
      screen = testDuel !== null ? "test-duel" : ladderLevel !== null ? "ladder" : "battle";
      testDuel = null;
      ladderLevel = null;
      ladderEnd = null;
      draw();
    },
    onInput: onDuelInput,
  }));
  if (ladderLevel !== null && ladderEnd !== null) {
    const level = ladderLevel;
    main.append(renderLadderResult({
      level,
      won: ladderEnd.won,
      outcome: ladderEnd.outcome,
      botName: ladderBot(level)?.name ?? "Oponente",
      onRetry: () => startLadderDuel(level),
      onNext: ladderEnd.won && level < 10 ? () => startLadderDuel(level + 1) : null,
      onLadder: () => {
        botMatch = null;
        ladderLevel = null;
        ladderEnd = null;
        screen = "ladder";
        draw();
      },
    }));
  }
  return main;
}

function startAiDuel(request: { readonly mode: GameMode; readonly level: BotLevel }): void {
  testDuel = null;
  const ids = activeDeckIds();
  const size = deckSizeStatus(request.mode, ids.length);
  if (!size.valid) {
    battleNote = size.reason;
    screen = "battle";
    draw();
    return;
  }
  if (!startBot(request.mode, request.level, ids)) {
    battleNote = duelError ?? "O catálogo ainda não carregou.";
    screen = "battle";
    draw();
  }
}

function activeDeckIds(): readonly string[] {
  if (guest || offlinePlay) {
    return player.decks.find((deck) => deck.mode === battleMode && deck.id.startsWith(guestStarter))?.cardIds ?? [];
  }
  return player.decks.find((deck) => deck.mode === battleMode)?.cardIds ?? [];
}

function currentAccess(): { readonly guest: boolean; readonly role: "USER" | "ADMIN" | null; readonly offline: boolean; readonly local: boolean } {
  return { guest, role: session?.role ?? null, offline: offlinePlay, local: localProfile !== null };
}

function isAdmin(): boolean {
  return currentAccess().role === "ADMIN" && !guest && !offlinePlay;
}

/** Sessão vencida ou papel diferente de ADMIN: a área Admin some e o app volta pro menu de jogador. */
function enforceAdminAccess(): void {
  if (session?.role === "ADMIN" && accessTokenExpired(session.accessToken, Date.now())) {
    session = { ...session, role: "USER" };
  }
  if (isAdmin()) {
    return;
  }
  resetCardEditor();
  if (ADMIN_SCREENS.includes(screen) || (screen === "bot" && testDuel !== null)) {
    botMatch = screen === "bot" ? null : botMatch;
    testDuel = null;
    screen = "menu";
  }
}

/** O servidor respondeu 401/403 numa rota de admin: some a área Admin e volta pro menu de jogador. */
function adminDenied(status: number): void {
  if (session !== null && (status === 401 || status === 403)) {
    session = { ...session, role: "USER" };
  }
  draw();
}

function adminBadge(): HTMLElement {
  const badge = document.createElement("p");
  badge.className = "admin-badge";
  badge.textContent = "Admin";
  badge.setAttribute("aria-label", "Sessão de admin");
  return badge;
}

function menuAccess(): MenuAccess {
  if (offlinePlay) {
    return "offline";
  }
  if (localProfile !== null) {
    return "account";
  }
  if (guest || session === null) {
    return "guest";
  }
  return "account";
}

function changeDeck(direction: 1 | -1): void {
  if (!loaded.ok || selectedCardId === null) {
    return;
  }
  const registry = loaded.registry;
  const rarityOf = (cardId: string) => registry.get(cardId)?.rarity ?? null;
  const edit = editDeck(player, battleMode, selectedCardId, direction, rarityOf);
  if (!edit.ok) {
    deckNote = edit.reason;
    draw();
    return;
  }
  void playerService.saveDecks(edit.decks, rarityOf).then((saved) => {
    if (saved.ok) {
      player = saved.record;
      deckNote = null;
      persistLocal();
    } else {
      deckNote = saved.motivo;
    }
    draw();
  });
}
function pageWithWallet(body: HTMLElement, profileName: string | null = null, backTo: Screen = "menu"): HTMLElement {
  const main = document.createElement("main");
  main.className = "hub";
  if (profileName !== null) {
    const who = document.createElement("p");
    who.className = "profile-name";
    who.textContent = `Perfil: ${profileName} (salvo neste aparelho)`;
    main.append(who);
  }
  if (player.economy) {
    main.append(walletBar());
  }
  main.append(body, actionButton("Voltar", () => {
    screen = backTo;
    draw();
  }));
  return main;
}

function walletBar(): HTMLElement {
  const header = document.createElement("header");
  header.className = "wallet";
  header.setAttribute("aria-label", "Saldos");
  header.append(balanceMark("Cristais", player.crystals, "crystal"), balanceMark("Essência", player.essence, "essence"));
  if (player.example) {
    const flag = document.createElement("p");
    flag.className = "example-flag";
    flag.textContent = "exemplo";
    header.append(flag);
  }
  return header;
}

function balanceMark(label: string, value: number, kind: "crystal" | "essence"): HTMLElement {
  const item = document.createElement("p");
  item.className = "wallet-balance";
  const icon = document.createElement("span");
  icon.className = kind === "crystal" ? "balance-icon crystal" : "balance-icon essence";
  icon.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.className = "wallet-label";
  text.textContent = label;
  const amount = document.createElement("span");
  amount.className = "wallet-value";
  amount.textContent = new Intl.NumberFormat("pt-BR").format(value);
  item.setAttribute("aria-label", `Saldo de ${label}: ${value}`);
  item.append(icon, text, amount);
  return item;
}

function onDuelInput(input: DuelInput): void {
  if (botMatch === null) {
    return;
  }
  boardFx = [];
  const result = applyDuelInput(botMatch.getState(), 0, duelView, input);
  duelView = result.view;
  if (result.action !== null) {
    const applied = botMatch.dispatch(result.action);
    if (!applied.ok) {
      duelError = applied.error;
    } else {
      duelError = null;
      runBot();
      settleLadder();
    }
  }
  draw();
}

/** Fecha o duelo da escada na primeira vez que a partida tem vencedor: grava o nível e a recompensa. */
function settleLadder(): void {
  if (ladderLevel === null || ladderEnd !== null || botMatch === null) {
    return;
  }
  const winner = botMatch.getState().winner;
  if (winner === null) {
    return;
  }
  if (winner !== 0) {
    ladderEnd = { won: false, outcome: null };
    return;
  }
  const outcome = applyLadderWin(player, ladderLevel);
  player = outcome.record;
  playerService = createExamplePlayerData(player);
  persistLocal();
  ladderEnd = { won: true, outcome };
}

function attachWatch(match: GameMatch): void {
  stopWatch?.();
  boardFx = [];
  stopWatch = watchDuel(match, (cue) => {
    boardFx = [...boardFx, cue].slice(-8);
  });
}

function catalogRegistry(): CardRegistry {
  if (!loaded.ok) {
    throw new Error("Catálogo indisponível.");
  }
  return loaded.registry;
}

function startBot(
  mode: GameMode,
  level: BotBrain,
  cardIds?: readonly string[],
  botDeckId = "marcha-da-necropole",
  ladder?: { readonly level: number; readonly botCardIds: readonly string[] },
): boolean {
  if (!loaded.ok) {
    duelError = "O catálogo ainda não carregou.";
    return false;
  }
  const humanIds = cardIds ?? [...starterCardIds("vanguarda-do-reino", mode)];
  const human = buildDeck(loaded.registry, [...humanIds]);
  const bot = buildDeck(loaded.registry, [...(ladder?.botCardIds ?? starterCardIds(botDeckId, mode))]);
  if (!human.ok || !bot.ok) {
    duelError = "Não foi possível montar os decks iniciais.";
    return false;
  }
  botBrain = level;
  ladderLevel = ladder?.level ?? null;
  ladderEnd = null;
  ladderNote = null;
  duelView = initialDuelView();
  resetDrawTracking();
  resetFieldTracking();
  duelError = null;
  battleNote = null;
  botMatch = new GameMatch(mode, ["voce", "bot"], undefined, {
    decks: [human.cards, bot.cards],
    seed: Math.floor(Math.random() * 0x7fffffff),
  });
  attachWatch(botMatch);
  screen = "bot";
  runBot();
  draw();
  return true;
}

/**
 * Duelo de teste do admin: o mesmo caminho do startAiDuel (startBot, GameMatch e IA),
 * mas com os decks iniciais do catálogo, sem validateDeck da coleção e sem economia.
 * Não grava histórico, extrato nem recompensa.
 */
function startTestDuel(request: TestDuelRequest): void {
  if (!isAdmin()) {
    screen = "menu";
    draw();
    return;
  }
  testDuel = request;
  if (!startBot(request.mode, request.level, starterCardIds(request.playerDeck, request.mode), request.aiDeck)) {
    testDuel = null;
    battleNote = duelError ?? "O catálogo ainda não carregou.";
    screen = "test-duel";
    draw();
  }
}

function renderTestDuel(): HTMLElement {
  const main = document.createElement("main");
  main.className = "test-duel";
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = `Área ${ADMIN_SECTION_LABEL}`;
  const title = document.createElement("h1");
  title.textContent = "Duelo de teste";
  const intro = document.createElement("p");
  intro.textContent = "Campo liberado com os decks iniciais. Mesmas regras do duelo normal, sem recompensa, extrato nem histórico.";
  const mode = document.createElement("fieldset");
  mode.className = "choice-set";
  const modeLegend = document.createElement("legend");
  modeLegend.textContent = "Modo";
  mode.append(
    modeLegend,
    choice("test-mode", "classic", "Clássico", testSetup.mode === "classic", () => {
      testSetup = { ...testSetup, mode: "classic" };
    }),
    choice("test-mode", "blitz", "Blitz (3 slots)", testSetup.mode === "blitz", () => {
      testSetup = { ...testSetup, mode: "blitz" };
    }),
  );
  const level = document.createElement("fieldset");
  level.className = "choice-set";
  const levelLegend = document.createElement("legend");
  levelLegend.textContent = "Dificuldade da IA";
  level.append(
    levelLegend,
    choice("test-level", "easy", "Fácil", testSetup.level === "easy", () => {
      testSetup = { ...testSetup, level: "easy" };
    }),
    choice("test-level", "normal", "Normal", testSetup.level === "normal", () => {
      testSetup = { ...testSetup, level: "normal" };
    }),
  );
  const decks = document.createElement("div");
  decks.className = "test-decks";
  decks.append(
    deckSelect("test-player-deck", "Seu deck", testSetup.playerDeck, (deck) => {
      testSetup = { ...testSetup, playerDeck: deck };
    }),
    deckSelect("test-ai-deck", "Deck da IA", testSetup.aiDeck, (deck) => {
      testSetup = { ...testSetup, aiDeck: deck };
    }),
  );
  const start = actionButton("Começar agora", () => {
    startTestDuel(testDuelRequest(testSetup));
  });
  start.classList.add("primary");
  main.append(eyebrow, title, intro, mode, level, decks, start);
  if (battleNote !== null) {
    const note = document.createElement("p");
    note.setAttribute("role", "alert");
    note.textContent = battleNote;
    main.append(note);
  }
  main.append(
    actionButton("Criador de cartas", () => openHome("card-creator")),
    actionButton("Voltar ao menu", () => {
      screen = "menu";
      draw();
    }),
  );
  return main;
}

function deckSelect(
  id: string,
  label: string,
  value: TestDuelSetup["playerDeck"],
  onPick: (deck: TestDuelSetup["playerDeck"]) => void,
): HTMLElement {
  const wrapper = document.createElement("label");
  wrapper.htmlFor = id;
  wrapper.textContent = label;
  const select = document.createElement("select");
  select.id = id;
  for (const deck of TEST_DUEL_DECKS) {
    const option = document.createElement("option");
    option.value = deck.id;
    option.textContent = deck.label;
    option.selected = deck.id === value;
    select.append(option);
  }
  select.addEventListener("change", () => {
    const picked = TEST_DUEL_DECKS.find((deck) => deck.id === select.value);
    if (picked !== undefined) {
      onPick(picked.id);
    }
  });
  wrapper.append(select);
  return wrapper;
}

function startBrasa(): void {
  if (!loaded.ok) {
    return;
  }
  const showcase = brasaShowcase(loaded.registry);
  if (!showcase.ok) {
    battleNote = showcase.error;
    botMatch = null;
    screen = "battle";
    draw();
    return;
  }
  botBrain = "easy";
  ladderLevel = null;
  ladderEnd = null;
  duelView = initialDuelView();
  duelError = null;
  botMatch = showcase.match;
  attachWatch(botMatch);
  screen = "bot";
  draw();
}

function runBot(): void {
  if (botMatch === null) {
    return;
  }
  for (let step = 0; step < 40 && botMatch.getState().winner === null && botMatch.getState().activePlayerIndex === 1; step += 1) {
    const action = chooseAction(botMatch.getState(), 1, botRng, botBrain);
    if (action === null) {
      return;
    }
    const result = botMatch.dispatch(action);
    if (!result.ok) {
      return;
    }
  }
}

function renderOnline(): HTMLElement {
  const main = document.createElement("main");
  const title = document.createElement("h1");
  title.textContent = "Online";
  const log = document.createElement("p");
  log.textContent = "Crie uma sala ou entre com um código.";
  const code = field("text", "Código");
  main.append(
    title,
    log,
    actionButton("Criar sala", () => {
      void openRoom(null, log);
    }),
    code.label,
    actionButton("Entrar na sala", () => {
      void openRoom(code.input.value, log);
    }),
    actionButton("Voltar", () => {
      screen = "menu";
      draw();
    }),
  );
  return main;
}

async function openRoom(code: string | null, log: HTMLElement): Promise<void> {
  if (session === null) {
    return;
  }
  const socket = new WebSocket(`${apiUrl("/ws").replace(/^http/, "ws")}?token=${session.accessToken}`);
  socket.addEventListener("message", (event) => {
    log.textContent = String(event.data);
  });
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify(code === null ? { type: "create" } : { type: "join", code }));
  });
}

function field(type: string, label: string): { readonly label: HTMLLabelElement; readonly input: HTMLInputElement } {
  const wrapper = document.createElement("label");
  wrapper.textContent = label;
  const input = document.createElement("input");
  input.type = type;
  wrapper.append(input);
  return { label: wrapper, input };
}

function actionButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}
