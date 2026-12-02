import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { seedAdmin } from "../src/seed";

const prisma = new PrismaClient();
let headers: { authorization: string } = { authorization: "" };

type App = Awaited<ReturnType<typeof buildApp>>;

async function create(app: App, payload: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await app.inject({ method: "POST", url: "/admin/cards", headers, payload });
  return { status: response.statusCode, body: response.json() as Record<string, unknown> };
}

describe("criador de cartas no servidor", () => {
  beforeAll(async () => {
    const email = process.env.ADMIN_EMAIL ?? "";
    const password = process.env.ADMIN_PASSWORD ?? "";
    await seedAdmin(prisma, email, password);
    const app = await buildApp({ prisma });
    const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
    await app.close();
    headers = { authorization: `Bearer ${(login.json() as { accessToken: string }).accessToken}` };
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("cria monstro, Torre e magia válidos", async () => {
    const app = await buildApp({ prisma });
    const monster = await create(app, {
      name: "Guardiã de Teste",
      rarity: "rara",
      kind: "monster",
      level: 4,
      atk: 1600,
      def: 1200,
      race: "ELF",
      class: "ARCHER",
      tags: ["ELF", "ARCHER"],
      effects: [{ text: "Ao ser invocada, compre 1 carta." }],
      flavor: "Nunca erra duas vezes.",
    });
    expect(monster.status).toBe(201);
    expect(monster.body).toMatchObject({ kind: "monster", level: 4, atk: 1600, def: 1200, race: "ELF", cardClass: "ARCHER", flavor: "Nunca erra duas vezes." });

    const tower = await create(app, { name: "Bastião de Teste", rarity: "incomum", kind: "tower", def: 1800, race: "DRAGON" });
    expect(tower.status).toBe(201);
    expect(tower.body).toMatchObject({ kind: "tower", def: 1800, atk: null, level: null, race: "DRAGON" });

    const spell = await create(app, { name: "Faísca de Teste", rarity: "comum", kind: "spell", effects: [{ text: "Cause 300 de dano." }] });
    expect(spell.status).toBe(201);
    expect(spell.body).toMatchObject({ kind: "spell", atk: null, def: null, level: null });
    await app.close();
  });

  it("rejeita Torre com ATK e magia com nível, dizendo o campo", async () => {
    const app = await buildApp({ prisma });
    const tower = await create(app, { name: "Torre Errada", rarity: "comum", kind: "tower", def: 1000, atk: 500 });
    expect(tower.status).toBe(400);
    expect(tower.body).toMatchObject({ field: "atk" });
    const spell = await create(app, { name: "Magia Errada", rarity: "comum", kind: "spell", level: 3 });
    expect(spell.status).toBe(400);
    expect(spell.body).toMatchObject({ field: "level" });
    const monster = await create(app, { name: "Monstro Errado", rarity: "comum", kind: "monster", level: 9, atk: 1, def: 1 });
    expect(monster.status).toBe(400);
    expect(monster.body).toMatchObject({ field: "level" });
    const longFlavor = await create(app, { name: "Flavor Longo", rarity: "comum", kind: "spell", flavor: "x".repeat(201) });
    expect(longFlavor.status).toBe(400);
    expect(longFlavor.body).toMatchObject({ field: "flavor" });

    const created = await create(app, { name: "Vira Magia", rarity: "comum", kind: "tower", def: 900 });
    const id = String(created.body.id);
    const badPatch = await app.inject({ method: "PATCH", url: `/admin/cards/${id}`, headers, payload: { atk: 100 } });
    expect(badPatch.statusCode).toBe(400);
    expect(badPatch.json()).toMatchObject({ field: "atk" });
    const toSpell = await app.inject({ method: "PATCH", url: `/admin/cards/${id}`, headers, payload: { kind: "spell" } });
    expect(toSpell.statusCode).toBe(200);
    expect(toSpell.json()).toMatchObject({ kind: "spell", def: null });
    await app.close();
  });

  it("ao editar, não marca efeito novo como implementado e não apaga a marca que o motor já deu", async () => {
    const app = await buildApp({ prisma });
    const engine = await prisma.cardRecord.create({
      data: {
        name: "Carta do Motor",
        rarity: "comum",
        kind: "spell",
        status: "draft",
        effects: JSON.stringify([{ text: "Compre 1 carta.", implemented: true }]),
      },
    });
    const patched = await app.inject({
      method: "PATCH",
      url: `/admin/cards/${engine.id}`,
      headers,
      payload: { effects: [{ text: "Compre 1 carta." }, { text: "Efeito novo.", implemented: true }] },
    });
    expect(patched.statusCode).toBe(200);
    expect(JSON.parse(String((patched.json() as { effects: string }).effects))).toEqual([
      { text: "Compre 1 carta.", implemented: true },
      { text: "Efeito novo.", implemented: false },
    ]);
    await app.close();
  });

  it("grava efeito com implemented false e publica race, flavor e tags no catálogo", async () => {
    const app = await buildApp({ prisma });
    const monster = await create(app, {
      name: "Arauto Publicado",
      rarity: "epica",
      kind: "monster",
      level: 5,
      atk: 2000,
      def: 1500,
      race: "HUMAN",
      class: "WARRIOR",
      tags: ["HUMAN", "WARRIOR", "HUMAN"],
      effects: [{ text: "Provoca o oponente.", implemented: true }],
      flavor: "A linha de frente não recua.",
      status: "published",
    });
    expect(monster.status).toBe(201);
    expect(JSON.parse(String(monster.body.effects))).toEqual([{ text: "Provoca o oponente.", implemented: false }]);
    const tower = await create(app, { name: "Ninho Publicado", rarity: "rara", kind: "tower", def: 2000, race: "DRAGON", flavor: "Quente ao toque.", status: "published" });
    expect(tower.status).toBe(201);
    const published = await app.inject({ method: "POST", url: "/admin/catalog/publish", headers });
    expect(published.statusCode).toBe(200);
    const version = (published.json() as { version: number }).version;
    const document = await app.inject({ method: "GET", url: `/catalog/${version}` });
    const cards = (document.json() as { cards: Record<string, unknown>[] }).cards;
    const arauto = cards.find((card) => card.name === "Arauto Publicado");
    expect(arauto).toMatchObject({
      race: "HUMAN",
      class: "WARRIOR",
      flavor: "A linha de frente não recua.",
      tags: ["HUMAN", "WARRIOR"],
      effects: [{ text: "Provoca o oponente.", implemented: false }],
    });
    const ninho = cards.find((card) => card.name === "Ninho Publicado");
    expect(ninho).toMatchObject({ kind: "tower", def: 2000, race: "DRAGON", flavor: "Quente ao toque." });
    expect(ninho).not.toHaveProperty("atk");
    await app.close();
  });
});
