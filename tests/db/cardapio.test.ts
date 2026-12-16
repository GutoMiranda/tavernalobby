// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;
let bia: string;
let caio: string;
let eventoId: string;
let receitaGus: string;

const negado = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "42501" });
const novaReceita = async (u: string, nome: string) =>
  (
    await b.como<{ id: string }>(
      u,
      "insert into public.recipes (name, category, servings, created_by) values ($1, 'Acompanhamento', 4, public.current_person_id()) returning id",
      [nome],
    )
  )[0].id;
const dar = async (u: string, ver: boolean, editar: boolean, excluir: boolean) =>
  b.como(admin, "select public.set_person_permission($1, 'cardapio', $2, $3, $4)", [
    (await b.pessoaDe(u)).id,
    ver,
    editar,
    excluir,
  ]);

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  bia = await b.criarUsuario("bia@example.com", "Bia");
  caio = await b.criarUsuario("caio@example.com", "Caio");
  for (const u of [bia, caio])
    await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(u)).id]);
  [{ id: eventoId }] = await b.como<{ id: string }>(
    admin,
    "insert into public.events (name, phase) values ('Carnaval', 'presenca') returning id",
  );
  receitaGus = await novaReceita(admin, "Farofa");
  await b.como(
    admin,
    "insert into public.recipe_ingredients (recipe_id, name, quantity, unit) values ($1, 'Farinha de mandioca', 0.5, 'kg')",
    [receitaGus],
  );
});

describe("Cardápio e receitas (permissão nova, só o Mestre por padrão)", () => {
  it("membro aprovado não vê nem cria nada", async () => {
    const [p] = await b.como<{ ver: boolean }>(
      bia,
      "select ver from public.minhas_permissoes() where area = 'cardapio'",
    );
    expect(p.ver).toBe(false);
    expect(await b.como(bia, "select id from public.recipes")).toHaveLength(0);
    expect(await b.como(bia, "select id from public.recipe_ingredients")).toHaveLength(0);
    await negado(novaReceita(bia, "Vinagrete"));
    await negado(
      b.como(bia, "insert into public.menu_meals (event_id, day_number, meal, people) values ($1, 1, 'jantar', 10)", [
        eventoId,
      ]),
    );
  });

  it("o Mestre monta o cardápio do dia", async () => {
    const [{ id: refeicao }] = await b.como<{ id: string }>(
      admin,
      "insert into public.menu_meals (event_id, day_number, meal, people, cooks) values ($1, 1, 'jantar', 12, 'Gus e Bia') returning id",
      [eventoId],
    );
    await b.como(admin, "insert into public.menu_meal_recipes (meal_id, recipe_id) values ($1, $2)", [
      refeicao,
      receitaGus,
    ]);
    // Uma refeição de cada tipo por dia.
    await expect(
      b.como(admin, "insert into public.menu_meals (event_id, day_number, meal, people) values ($1, 1, 'jantar', 5)", [
        eventoId,
      ]),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("só ver: lê o caderno e o cardápio, mas não muda", async () => {
    await dar(bia, true, false, false);
    expect(await b.como(bia, "select id from public.recipes")).toHaveLength(17); // 16 do caderno inicial + Farofa
    expect(await b.como(bia, "select id from public.menu_meals")).toHaveLength(1);
    await negado(novaReceita(bia, "Vinagrete"));
    expect(await b.como(bia, "update public.recipes set servings = 99 returning id")).toHaveLength(0);
  });

  it("editar: cria receitas, apaga só as suas; excluir apaga as dos outros", async () => {
    await dar(bia, true, true, false);
    const vinagrete = await novaReceita(bia, "Vinagrete");
    expect(
      await b.como(bia, "update public.recipes set servings = 8 where id = $1 returning id", [receitaGus]),
    ).toHaveLength(1);
    expect(await b.como(bia, "delete from public.recipes where id = $1 returning id", [receitaGus])).toHaveLength(0);
    expect(await b.como(bia, "delete from public.recipes where id = $1 returning id", [vinagrete])).toHaveLength(1);
    await dar(caio, true, true, true);
    const outra = await novaReceita(bia, "Maionese");
    expect(await b.como(caio, "delete from public.recipes where id = $1 returning id", [outra])).toHaveLength(1);
  });

  it("item da lista de compras que veio do cardápio: quem edita o cardápio pode tirar", async () => {
    const [{ id: item }] = await b.como<{ id: string }>(
      admin,
      "insert into public.pantry_items (event_id, name, unit, quantity, menu_key, created_by) values ($1, 'Farinha de mandioca', 'kg', 1.5, 'farinha de mandioca|kg', public.current_person_id()) returning id",
      [eventoId],
    );
    // Caio perdeu o excluir do Armazém? Por padrão não tem; com editar no cardápio, tira o item do cardápio.
    await dar(caio, true, true, false);
    expect(await b.como(caio, "delete from public.pantry_items where id = $1 returning id", [item])).toHaveLength(1);
    const [{ id: manual }] = await b.como<{ id: string }>(
      admin,
      "insert into public.pantry_items (event_id, name, unit, quantity, created_by) values ($1, 'Carvão', 'kg', 5, public.current_person_id()) returning id",
      [eventoId],
    );
    expect(await b.como(caio, "delete from public.pantry_items where id = $1 returning id", [manual])).toHaveLength(0);
  });

  it("anônimo não lê nada", async () => {
    await expect(b.anonimo("select id from public.recipes")).rejects.toBeTruthy();
  });
});
