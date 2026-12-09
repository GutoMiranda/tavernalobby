// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;
let ana: string;
let beto: string;
let caio: string;

const contar = async (sql: string, params: unknown[] = []) =>
  Number((await b.admin<{ n: string }>(sql, params))[0].n);

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  ana = await b.criarUsuario("ana@example.com", "Ana");
  beto = await b.criarUsuario("beto@example.com", "Beto");
  caio = await b.criarUsuario("caio@example.com", "Caio");
  for (const u of [ana, beto, caio])
    await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(u)).id]);
});

describe("Família entre quem já tem cadastro", () => {
  let pedido: string;

  it("Ana chama Beto; Beto não pode chamar Ana de volta nem Ana repetir o pedido", async () => {
    const pBeto = await b.pessoaDe(beto);
    const pAna = await b.pessoaDe(ana);
    [{ id: pedido }] = await b.como<{ id: string }>(
      ana,
      "select public.pedir_vinculo_familia($1, 'cônjuge') as id",
      [pBeto.id],
    );
    await expect(b.como(beto, "select public.pedir_vinculo_familia($1, 'cônjuge')", [pAna.id])).rejects.toThrow(
      /já chamou você/,
    );
    await expect(b.como(ana, "select public.pedir_vinculo_familia($1, null)", [pBeto.id])).rejects.toThrow(
      /Falta a pessoa aceitar/,
    );
    const avisos = await b.como(beto, "select 1 from public.notifications where kind = 'familia_pedido'");
    expect(avisos).toHaveLength(1);
  });

  it("só quem fez ou recebeu vê o pedido; ninguém grava direto", async () => {
    expect(await b.como(caio, "select 1 from public.family_links")).toHaveLength(0);
    expect(await b.como(beto, "select 1 from public.family_links")).toHaveLength(1);
    const pCaio = await b.pessoaDe(caio);
    const pAna = await b.pessoaDe(ana);
    await expect(
      b.como(caio, "insert into public.family_links (from_person_id, to_person_id) values ($1, $2)", [pCaio.id, pAna.id]),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("não dá para chamar um dependente sem cadastro", async () => {
    const pAna = await b.pessoaDe(ana);
    const [{ id: dep }] = await b.admin<{ id: string }>(
      "insert into public.people (household_id, name) values ($1, 'Filha') returning id",
      [(await b.pessoaDe(caio)).household_id],
    );
    await expect(b.como(ana, "select public.pedir_vinculo_familia($1, null)", [dep])).rejects.toThrow(
      /já tenha cadastro/,
    );
    void pAna;
  });

  it("Beto aceita: vai para o núcleo da Ana com o dinheiro dele, sem criar ninguém", async () => {
    const pBeto = await b.pessoaDe(beto);
    const pAna = await b.pessoaDe(ana);
    const [{ id: ev }] = await b.admin<{ id: string }>("insert into public.events (name) values ('X') returning id");
    const [{ id: fundo }] = await b.admin<{ id: string }>(
      "select id from public.funds where event_id = $1 union all select null limit 1",
      [ev],
    );
    let fundoId = fundo;
    if (!fundoId)
      [{ id: fundoId }] = await b.admin<{ id: string }>(
        "insert into public.funds (event_id) values ($1) returning id",
        [ev],
      );
    await b.admin(
      "insert into public.fund_transactions (fund_id, kind, household_id, amount_cents, occurred_on, status) values ($1, 'entrada', $2, 5000, '2026-12-01', 'confirmado')",
      [fundoId, pBeto.household_id],
    );
    const pessoasAntes = await contar("select count(*) as n from public.people");

    await b.como(beto, "select public.responder_vinculo_familia($1, true)", [pedido]);

    const depois = await b.pessoaDe(beto);
    expect(depois.household_id).toBe(pAna.household_id);
    expect(await contar("select count(*) as n from public.people")).toBe(pessoasAntes);
    expect(await contar("select count(*) as n from public.households where id = $1", [pBeto.household_id])).toBe(0);
    expect(
      await contar("select count(*) as n from public.fund_transactions where household_id = $1", [pAna.household_id]),
    ).toBe(1);
    const [{ relationship }] = await b.admin<{ relationship: string }>(
      "select relationship from public.people where id = $1",
      [pBeto.id],
    );
    expect(relationship).toBe("cônjuge");
    // Clã formado para os dois.
    for (const p of [pAna.id, pBeto.id])
      expect(
        await contar(
          "select count(*) as n from public.person_achievements where person_id = $1 and achievement_id = 'cla_formado'",
          [p],
        ),
      ).toBe(1);
  });

  it("depois de aceito, não dá para responder de novo nem chamar quem já é da família", async () => {
    const pBeto = await b.pessoaDe(beto);
    await expect(b.como(beto, "select public.responder_vinculo_familia($1, true)", [pedido])).rejects.toThrow(
      /já respondido/,
    );
    await expect(b.como(ana, "select public.pedir_vinculo_familia($1, null)", [pBeto.id])).rejects.toThrow(
      /já é da sua família/,
    );
  });

  it("recusar e cancelar", async () => {
    const pCaio = await b.pessoaDe(caio);
    const [{ id: p1 }] = await b.como<{ id: string }>(ana, "select public.pedir_vinculo_familia($1, null) as id", [
      pCaio.id,
    ]);
    await b.como(caio, "select public.responder_vinculo_familia($1, false)", [p1]);
    const [{ id: p2 }] = await b.como<{ id: string }>(ana, "select public.pedir_vinculo_familia($1, null) as id", [
      pCaio.id,
    ]);
    await expect(b.como(caio, "select public.cancelar_vinculo_familia($1)", [p2])).rejects.toThrow(/não encontrado/);
    await b.como(ana, "select public.cancelar_vinculo_familia($1)", [p2]);
    const st = await b.admin<{ status: string }>("select status from public.family_links where id in ($1, $2) order by created_at", [p1, p2]);
    expect(st.map((s) => s.status)).toEqual(["recusado", "cancelado"]);
  });
});
