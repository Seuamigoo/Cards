import { adminCards, deleteCard, publishCatalog, saveCard, uploadCardImage } from "../api";
import type { AdminFailure } from "../api";
import { bandFromCard } from "../board/bands";
import { renderCardFace } from "../board/face";
import "../board/board.css";
import { tagLabel } from "../shell/labels";
import {
  CLASS_OPTIONS,
  EFFECT_MAX,
  EMPTY_LIST_FILTER,
  FLAVOR_MAX,
  KIND_OPTIONS,
  RACE_OPTIONS,
  RARITY_OPTIONS,
  canDelete,
  changeKind,
  emptyForm,
  filterCards,
  formFromCard,
  formToBody,
  imageProblem,
  previewCard,
  previewCopy,
  serverFormErrors,
  validateForm,
  visibleFields,
} from "./cardForm";
import type { AdminCardRecord, CardFormState, CardListFilter, FormErrors, FormField } from "./cardForm";

export interface CardEditorDeps {
  /** Token da sessão ADMIN, ou `null` se a sessão acabou. */
  readonly token: () => string | null;
  /** O servidor respondeu 401/403: a sessão deixou de ser admin. */
  readonly onDenied: (status: number) => void;
  readonly onBack: () => void;
}

interface EditorMemory {
  cards: AdminCardRecord[];
  loaded: boolean;
  filter: CardListFilter;
  form: CardFormState;
  errors: FormErrors;
  pendingFile: File | null;
  pendingUrl: string | null;
  status: string;
  publish: { readonly ok: boolean; readonly lines: readonly string[] } | null;
  busy: boolean;
}

/** Fica entre um desenho e outro do app, pra não perder o que o admin digitou. */
const memory: EditorMemory = {
  cards: [],
  loaded: false,
  filter: EMPTY_LIST_FILTER,
  form: emptyForm(),
  errors: {},
  pendingFile: null,
  pendingUrl: null,
  status: "",
  publish: null,
  busy: false,
};

let uid = 0;
function nextId(prefix: string): string {
  uid += 1;
  return `${prefix}-${uid}`;
}

export function renderCardEditor(deps: CardEditorDeps): HTMLElement {
  const main = document.createElement("main");
  main.className = "card-editor";
  const header = document.createElement("header");
  header.className = "card-editor-head";
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = "Área Admin";
  const title = document.createElement("h1");
  title.textContent = "Criador de cartas";
  const back = button("Voltar ao menu", deps.onBack);
  header.append(eyebrow, title, back);

  const status = document.createElement("p");
  status.className = "card-editor-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const layout = document.createElement("div");
  layout.className = "card-editor-layout";
  const listPane = document.createElement("section");
  listPane.className = "card-editor-list";
  listPane.setAttribute("aria-label", "Cartas");
  const formPane = document.createElement("section");
  formPane.className = "card-editor-form";
  formPane.setAttribute("aria-label", "Formulário da carta");
  const previewPane = document.createElement("section");
  previewPane.className = "card-editor-preview";
  previewPane.setAttribute("aria-label", "Preview da face");
  layout.append(listPane, formPane, previewPane);
  main.append(header, status, layout);

  const showStatus = (): void => {
    status.textContent = memory.status;
  };

  const drawPreview = (): void => {
    previewPane.replaceChildren();
    const heading = document.createElement("h2");
    heading.textContent = "Preview";
    // renderCardFace resolve o caminho com resolveCardArt (uploads/ do servidor, assets/ do app ou blob: local).
    const art = memory.pendingUrl ?? memory.form.imagePath;
    const card = previewCard(memory.form, art);
    const face = renderCardFace(card, bandFromCard(card), previewCopy(memory.form), `preview:${memory.form.id ?? "nova"}`);
    const holder = document.createElement("div");
    holder.className = "card-editor-face";
    holder.append(face);
    const note = document.createElement("p");
    note.className = "soon";
    note.textContent = "Mesma face do jogo. Efeitos do criador entram como não implementados até o motor tratar.";
    previewPane.append(heading, holder, note);
    if (memory.publish !== null) {
      const result = document.createElement("div");
      result.className = memory.publish.ok ? "publish-result ok" : "publish-result fail";
      result.setAttribute("role", memory.publish.ok ? "status" : "alert");
      const resultTitle = document.createElement("h2");
      resultTitle.textContent = "Publicar catálogo";
      const items = document.createElement("ul");
      for (const line of memory.publish.lines) {
        const item = document.createElement("li");
        item.textContent = line;
        items.append(item);
      }
      result.append(resultTitle, items);
      previewPane.append(result);
    }
  };

  const drawList = (): void => {
    listPane.replaceChildren();
    const tools = document.createElement("div");
    tools.className = "card-editor-tools";
    tools.append(
      button("Nova carta", () => {
        selectForm(emptyForm());
      }, "primary"),
      button("Publicar catálogo", () => {
        void runPublish();
      }),
    );
    const search = labeled("Buscar por nome", inputEl("search", memory.filter.query, (value) => {
      memory.filter = { ...memory.filter, query: value };
      drawItems();
    }));
    const kind = labeled("Tipo", selectEl([["", "Todos"], ...KIND_OPTIONS.map((o) => [o.value, o.label] as const)], memory.filter.kind, (value) => {
      memory.filter = { ...memory.filter, kind: value as CardListFilter["kind"] };
      drawItems();
    }));
    const rarity = labeled("Raridade", selectEl([["", "Todas"], ...RARITY_OPTIONS.map((o) => [o.value, o.label] as const)], memory.filter.rarity, (value) => {
      memory.filter = { ...memory.filter, rarity: value as CardListFilter["rarity"] };
      drawItems();
    }));
    const state = labeled("Status", selectEl([["", "Todos"], ["draft", "Rascunho"], ["published", "Publicada"]], memory.filter.status, (value) => {
      memory.filter = { ...memory.filter, status: value as CardListFilter["status"] };
      drawItems();
    }));
    const filters = document.createElement("div");
    filters.className = "card-editor-filters";
    filters.append(search, kind, rarity, state);
    const items = document.createElement("ul");
    items.className = "card-editor-items";
    listPane.append(tools, filters, items);
    function drawItems(): void {
      items.replaceChildren();
      if (!memory.loaded) {
        const loading = document.createElement("li");
        loading.textContent = "Carregando cartas…";
        items.append(loading);
        return;
      }
      const visible = filterCards(memory.cards, memory.filter);
      if (visible.length === 0) {
        const none = document.createElement("li");
        none.textContent = "Nenhuma carta com esses filtros.";
        items.append(none);
        return;
      }
      for (const card of visible) {
        const item = document.createElement("li");
        const pick = button(card.name, () => selectForm(formFromCard(card)));
        pick.className = "card-editor-item";
        pick.setAttribute("aria-current", card.id === memory.form.id ? "true" : "false");
        const meta = document.createElement("span");
        meta.className = "card-editor-meta";
        meta.textContent = `${KIND_OPTIONS.find((o) => o.value === card.kind)?.label ?? card.kind} · ${RARITY_OPTIONS.find((o) => o.value === card.rarity)?.label ?? card.rarity} · ${card.status === "published" ? "Publicada" : "Rascunho"}`;
        pick.append(meta);
        item.append(pick);
        items.append(item);
      }
    }
    drawItems();
  };

  const fieldErrors = new Map<FormField, HTMLElement>();
  const fieldControls = new Map<FormField, HTMLElement[]>();

  const showErrors = (): void => {
    for (const [field, node] of fieldErrors) {
      const message = memory.errors[field];
      node.textContent = message ?? "";
      node.hidden = message === undefined;
      for (const control of fieldControls.get(field) ?? []) {
        if (message === undefined) {
          control.removeAttribute("aria-invalid");
        } else {
          control.setAttribute("aria-invalid", "true");
        }
      }
    }
  };

  const update = (patch: Partial<CardFormState>): void => {
    memory.form = { ...memory.form, ...patch };
    // Só limpa o erro dos campos mexidos; o resto fica até salvar de novo.
    for (const key of Object.keys(patch)) {
      delete memory.errors[key as FormField];
    }
    if (Object.keys(memory.errors).length === 0 && memory.status === "Confira os campos marcados.") {
      memory.status = "";
      showStatus();
    }
    showErrors();
    drawPreview();
  };

  const drawForm = (): void => {
    formPane.replaceChildren();
    fieldErrors.clear();
    fieldControls.clear();
    const form = document.createElement("form");
    form.noValidate = true;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void runSave();
    });
    const heading = document.createElement("h2");
    heading.textContent = memory.form.id === null ? "Nova carta" : `Editar: ${memory.form.name}`;
    form.append(heading);

    const field = (key: FormField, label: string, control: HTMLElement, extra?: HTMLElement): HTMLElement => {
      const wrapper = document.createElement("div");
      wrapper.className = "editor-field";
      wrapper.dataset.field = key;
      const id = nextId(`f-${key}`);
      const errorId = `${id}-erro`;
      const text = document.createElement("label");
      text.htmlFor = id;
      text.textContent = label;
      control.id = id;
      control.setAttribute("aria-describedby", extra?.id !== undefined && extra.id.length > 0 ? `${errorId} ${extra.id}` : errorId);
      const error = document.createElement("p");
      error.className = "field-error";
      error.id = errorId;
      error.hidden = true;
      fieldErrors.set(key, error);
      fieldControls.set(key, [...(fieldControls.get(key) ?? []), control]);
      wrapper.append(text, control);
      if (extra !== undefined) {
        wrapper.append(extra);
      }
      wrapper.append(error);
      return wrapper;
    };

    const f = memory.form;
    const name = field("name", "Nome", inputEl("text", f.name, (value) => update({ name: value })));
    const kind = field("kind", "Tipo", selectEl(KIND_OPTIONS.map((o) => [o.value, o.label] as const), f.kind, (value) => {
      const picked = KIND_OPTIONS.find((o) => o.value === value);
      if (picked !== undefined) {
        memory.form = changeKind(memory.form, picked.value);
        memory.errors = {};
        drawForm();
        drawPreview();
      }
    }));
    const rarity = field("rarity", "Raridade", selectEl(RARITY_OPTIONS.map((o) => [o.value, o.label] as const), f.rarity, (value) => {
      const picked = RARITY_OPTIONS.find((o) => o.value === value);
      if (picked !== undefined) {
        update({ rarity: picked.value });
      }
    }));
    const visible = visibleFields(f.kind);
    const row = document.createElement("div");
    row.className = "editor-row";
    row.append(name, kind, rarity);
    form.append(row);

    if (visible.race || visible.cardClass) {
      const tagsRow = document.createElement("div");
      tagsRow.className = "editor-row";
      if (visible.race) {
        tagsRow.append(field("race", "Raça", selectEl([["", f.kind === "tower" ? "Sem raça" : "Escolha…"], ...RACE_OPTIONS.map((tag) => [tag, tagLabel(tag)] as const)], f.race, (value) => update({ race: value }))));
      }
      if (visible.cardClass) {
        tagsRow.append(field("cardClass", "Classe", selectEl([["", "Escolha…"], ...CLASS_OPTIONS.map((tag) => [tag, tagLabel(tag)] as const)], f.cardClass, (value) => update({ cardClass: value }))));
      }
      form.append(tagsRow);
      if (f.extraTags.length > 0) {
        const extra = document.createElement("p");
        extra.className = "soon";
        extra.textContent = `Tags mantidas: ${f.extraTags.map(tagLabel).join(", ")}.`;
        form.append(extra);
      }
    }

    if (visible.level || visible.atk || visible.def) {
      const stats = document.createElement("div");
      stats.className = "editor-row stats";
      if (visible.level) {
        const level = numberEl(f.level, (value) => update({ level: value }));
        level.min = "1";
        level.max = "8";
        stats.append(field("level", "Nível (1 a 8)", level));
      }
      if (visible.atk) {
        stats.append(field("atk", "ATK", numberEl(f.atk, (value) => update({ atk: value }))));
      }
      if (visible.def) {
        stats.append(field("def", "DEF", numberEl(f.def, (value) => update({ def: value }))));
      }
      form.append(stats);
    }

    const effects = document.createElement("fieldset");
    effects.className = "editor-effects";
    const legend = document.createElement("legend");
    legend.textContent = "Efeito";
    effects.append(legend);
    const effectsError = document.createElement("p");
    effectsError.className = "field-error";
    effectsError.id = nextId("f-effects-erro");
    effectsError.hidden = true;
    fieldErrors.set("effects", effectsError);
    f.effects.forEach((text, index) => {
      const wrapper = document.createElement("div");
      wrapper.className = "editor-field";
      const id = nextId("f-effect");
      const label = document.createElement("label");
      label.htmlFor = id;
      label.textContent = f.effects.length > 1 ? `Efeito ${index + 1}` : "Texto do efeito";
      const area = textareaEl(text, EFFECT_MAX, (value) => {
        const next = [...memory.form.effects];
        next[index] = value;
        update({ effects: next });
      });
      area.id = id;
      area.rows = 3;
      area.setAttribute("aria-describedby", effectsError.id);
      fieldControls.set("effects", [...(fieldControls.get("effects") ?? []), area]);
      wrapper.append(label, area);
      if (f.effects.length > 1) {
        wrapper.append(button(`Remover efeito ${index + 1}`, () => {
          memory.form = { ...memory.form, effects: memory.form.effects.filter((_, at) => at !== index) };
          drawForm();
          drawPreview();
        }, "small"));
      }
      effects.append(wrapper);
    });
    effects.append(effectsError, button("+ efeito", () => {
      memory.form = { ...memory.form, effects: [...memory.form.effects, ""] };
      drawForm();
      drawPreview();
      const areas = formPane.querySelectorAll<HTMLTextAreaElement>(".editor-effects textarea");
      areas[areas.length - 1]?.focus();
    }, "small"));
    form.append(effects);

    const counter = document.createElement("p");
    counter.className = "counter";
    counter.id = nextId("f-flavor-contador");
    counter.textContent = `${f.flavor.length}/${FLAVOR_MAX}`;
    const flavor = textareaEl(f.flavor, FLAVOR_MAX, (value) => {
      counter.textContent = `${value.length}/${FLAVOR_MAX}`;
      update({ flavor: value });
    });
    flavor.rows = 2;
    form.append(field("flavor", "Flavor", flavor, counter));

    const file = document.createElement("input");
    file.type = "file";
    file.accept = "image/png,image/jpeg,image/webp";
    const fileHint = document.createElement("p");
    fileHint.className = "soon";
    fileHint.id = nextId("f-image-dica");
    fileHint.textContent = memory.pendingFile !== null
      ? `Nova arte: ${memory.pendingFile.name} (envia ao salvar).`
      : f.imagePath !== null ? "Arte atual mantida. Escolha outra pra trocar." : "png, jpg ou webp, até 2 MB. Envia ao salvar.";
    file.addEventListener("change", () => {
      const picked = file.files?.[0];
      if (picked === undefined) {
        return;
      }
      const problem = imageProblem(picked);
      if (problem !== null) {
        file.value = "";
        memory.errors = { ...memory.errors, image: problem };
        showErrors();
        return;
      }
      setPending(picked);
      delete memory.errors.image;
      fileHint.textContent = `Nova arte: ${picked.name} (envia ao salvar).`;
      showErrors();
      drawPreview();
    });
    form.append(field("image", "Arte", file, fileHint));

    form.append(field("status", "Status", selectEl([["draft", "Rascunho"], ["published", "Publicada (entra no próximo catálogo)"]], f.status, (value) => {
      update({ status: value === "published" ? "published" : "draft" });
    })));

    const actions = document.createElement("div");
    actions.className = "card-editor-tools";
    const save = document.createElement("button");
    save.type = "submit";
    save.className = "primary";
    save.textContent = memory.form.id === null ? "Salvar carta" : "Salvar alterações";
    save.disabled = memory.busy;
    actions.append(save);
    if (canDelete(memory.form)) {
      actions.append(button("Apagar rascunho", () => {
        void runDelete();
      }, "danger"));
    } else if (memory.form.id !== null) {
      const locked = document.createElement("p");
      locked.className = "soon";
      locked.textContent = "Carta publicada não pode ser apagada.";
      actions.append(locked);
    }
    form.append(actions);
    formPane.append(form);
    showErrors();
  };

  const setPending = (file: File | null): void => {
    if (memory.pendingUrl !== null) {
      URL.revokeObjectURL(memory.pendingUrl);
    }
    memory.pendingFile = file;
    memory.pendingUrl = file === null ? null : URL.createObjectURL(file);
  };

  const selectForm = (form: CardFormState): void => {
    if (memory.busy) {
      memory.status = "Aguarde o envio terminar.";
      showStatus();
      return;
    }
    setPending(null);
    memory.form = form;
    memory.errors = {};
    memory.publish = null;
    drawList();
    drawForm();
    drawPreview();
    formPane.querySelector<HTMLInputElement>("input")?.focus();
  };

  const failed = (result: AdminFailure, fallback: string): boolean => {
    if (result.status === 401 || result.status === 403) {
      memory.status = "Sua sessão de admin acabou. Entre de novo.";
      deps.onDenied(result.status);
      return true;
    }
    const message = typeof result.body === "object" && result.body !== null && typeof (result.body as { error?: unknown }).error === "string"
      ? (result.body as { error: string }).error
      : fallback;
    memory.status = message;
    return false;
  };

  const load = async (selectId: string | null): Promise<void> => {
    const token = deps.token();
    if (token === null) {
      return;
    }
    const result = await adminCards(token);
    if (!result.ok) {
      if (failed(result, "Não foi possível carregar as cartas.")) {
        return;
      }
    } else {
      memory.cards = result.cards;
      memory.loaded = true;
      // Só reabre a carta salva se o admin ainda estiver nela (não trocou pra "Nova carta" no meio do envio).
      const picked = selectId === null || memory.form.id !== selectId ? undefined : result.cards.find((card) => card.id === selectId);
      if (picked !== undefined) {
        memory.form = formFromCard(picked);
      }
    }
    showStatus();
    drawList();
    drawForm();
    drawPreview();
  };

  const runSave = async (): Promise<void> => {
    const token = deps.token();
    if (token === null || memory.busy) {
      return;
    }
    const local = validateForm(memory.form);
    if (Object.keys(local).length > 0) {
      memory.errors = local;
      memory.status = "Confira os campos marcados.";
      showStatus();
      showErrors();
      focusFirstError();
      return;
    }
    memory.busy = true;
    memory.status = "Salvando…";
    showStatus();
    const saved = await saveCard(token, formToBody(memory.form), memory.form.id);
    if (!saved.ok) {
      memory.busy = false;
      if (failed(saved, "Não foi possível salvar.")) {
        return;
      }
      memory.errors = serverFormErrors(saved.body);
      showStatus();
      drawForm();
      focusFirstError();
      return;
    }
    let id = saved.card.id;
    memory.form = { ...memory.form, id };
    memory.status = saved.card.status === "published" ? "Carta salva como publicada." : "Rascunho salvo.";
    if (memory.pendingFile !== null) {
      const uploaded = await uploadCardImage(token, id, memory.pendingFile);
      if (uploaded.ok) {
        id = uploaded.card.id;
        setPending(null);
        memory.status = `${memory.status} Arte enviada.`;
      } else {
        memory.busy = false;
        if (failed(uploaded, "Imagem rejeitada.")) {
          return;
        }
        memory.errors = { image: memory.status };
        memory.status = "Carta salva, mas a arte foi rejeitada.";
      }
    }
    memory.busy = false;
    await load(id);
  };

  const runDelete = async (): Promise<void> => {
    const token = deps.token();
    const id = memory.form.id;
    if (token === null || id === null || !canDelete(memory.form)) {
      return;
    }
    if (!window.confirm(`Apagar o rascunho "${memory.form.name}"? Isso não tem volta.`)) {
      return;
    }
    const result = await deleteCard(token, id);
    if (!result.ok) {
      failed(result, "Não foi possível apagar.");
      showStatus();
      return;
    }
    memory.status = "Rascunho apagado.";
    setPending(null);
    memory.form = emptyForm();
    await load(null);
  };

  const runPublish = async (): Promise<void> => {
    const token = deps.token();
    if (token === null) {
      return;
    }
    memory.status = "Publicando…";
    showStatus();
    const result = await publishCatalog(token);
    if (result.ok) {
      const when = new Date(result.publishedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
      const count = memory.cards.filter((card) => card.status === "published").length;
      memory.publish = { ok: true, lines: [`Catálogo versão ${result.version} publicado.`, `${count} cartas publicadas.`, `Em ${when} (horário de Brasília).`] };
      memory.status = `Catálogo ${result.version} publicado.`;
    } else {
      if (failed(result, "Publicação rejeitada.")) {
        return;
      }
      const names = new Map(memory.cards.map((card) => [card.id, card.name]));
      const lines = result.errors.length > 0
        ? result.errors.map((error) => `${error.cardId !== null ? names.get(error.cardId) ?? error.cardId : `Carta ${error.index + 1}`}: ${error.message}`)
        : [memory.status];
      memory.publish = { ok: false, lines: ["O catálogo não passou na validação. Nada foi publicado.", ...lines] };
    }
    showStatus();
    drawPreview();
  };

  const focusFirstError = (): void => {
    for (const [field, node] of fieldErrors) {
      if (memory.errors[field] !== undefined) {
        fieldControls.get(field)?.[0]?.focus();
        return;
      }
      void node;
    }
  };

  showStatus();
  drawList();
  drawForm();
  drawPreview();
  if (!memory.loaded) {
    void load(memory.form.id);
  }
  return main;
}

/** Ao sair da área Admin (logout, sessão vencida), esquece o que estava aberto. */
export function resetCardEditor(): void {
  if (memory.pendingUrl !== null) {
    URL.revokeObjectURL(memory.pendingUrl);
  }
  memory.cards = [];
  memory.loaded = false;
  memory.filter = EMPTY_LIST_FILTER;
  memory.form = emptyForm();
  memory.errors = {};
  memory.pendingFile = null;
  memory.pendingUrl = null;
  memory.status = "";
  memory.publish = null;
  memory.busy = false;
}

function button(label: string, onClick: () => void, variant?: string): HTMLButtonElement {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = label;
  if (variant !== undefined) {
    node.className = variant;
  }
  node.addEventListener("click", onClick);
  return node;
}

function labeled(text: string, control: HTMLElement): HTMLElement {
  const label = document.createElement("label");
  label.className = "editor-field";
  const span = document.createElement("span");
  span.textContent = text;
  label.append(span, control);
  return label;
}

function inputEl(type: string, value: string, onInput: (value: string) => void): HTMLInputElement {
  const input = document.createElement("input");
  input.type = type;
  input.value = value;
  input.autocomplete = "off";
  input.addEventListener("input", () => onInput(input.value));
  return input;
}

function numberEl(value: string, onInput: (value: string) => void): HTMLInputElement {
  const input = inputEl("number", value, onInput);
  input.min = "0";
  input.step = "1";
  input.inputMode = "numeric";
  return input;
}

function textareaEl(value: string, max: number, onInput: (value: string) => void): HTMLTextAreaElement {
  const area = document.createElement("textarea");
  area.value = value;
  area.maxLength = max;
  area.addEventListener("input", () => onInput(area.value));
  return area;
}

function selectEl(options: readonly (readonly [string, string])[], value: string, onChange: (value: string) => void): HTMLSelectElement {
  const select = document.createElement("select");
  for (const [optionValue, label] of options) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = label;
    option.selected = optionValue === value;
    select.append(option);
  }
  select.addEventListener("change", () => onChange(select.value));
  return select;
}
