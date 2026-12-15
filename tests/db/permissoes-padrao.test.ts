// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;

type Perm = { area: string; ver: boolean; editar: boolean; excluir: boolean };
const permissoes = async (u: string) =>
  Object.fromEntries(
    (await b.como<Perm>(u, "select * from public.minhas_permissoes()")).map((p) => [
      p.area,
      [p.ver, p.editar, p.excluir],
    ]),
  );

/** O que o Gus pediu em 07/12 para todo membro novo. */
const PADRAO = {
  aventura: [true, true, false],
  datas: [true, true, false],
  estalagens: [true, true, false],
  decisao: [false, false, false],
  disponibilidade: [false, false, false],
  presenca: [true, true, false],
  armazem: [true, true, false],
  cardapio: [false, false, false],
  custos: [true, false, false],
  bau: [true, false, false],
  membros: [true, true, false],
  chat: [true, true, false],
  permissoes: [false, false, false],
};
const NADA = Object.fromEntries(Object.keys(PADRAO).map((a) => [a, [false, false, false]]));

const aprovar = async (u: string, sim = true) =>
  b.como(admin, "select public.approve_member($1, $2)", [(await b.pessoaDe(u)).id, sim]);

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
});

describe("Permissões padrão de quem entra", () => {
  it("pendente não tem nada; ao ser aprovado recebe exatamente o padrão", async () => {
    const ana = await b.criarUsuario("ana@example.com", "Ana");
    expect(
      await b.admin("select 1 from public.person_permissions where person_id = $1", [(await b.pessoaDe(ana)).id]),
    ).toHaveLength(0);
    await aprovar(ana);
    expect(await permissoes(ana)).toEqual(PADRAO);
  });

  it("recusado e depois aprovado também recebe o padrão", async () => {
    const rui = await b.criarUsuario("rui@example.com", "Rui");
    await aprovar(rui, false);
    expect(
      await b.admin("select 1 from public.person_permissions where person_id = $1", [(await b.pessoaDe(rui)).id]),
    ).toHaveLength(0);
    await aprovar(rui);
    expect(await permissoes(rui)).toEqual(PADRAO);
  });

  it("aprovar de novo ou desbanir não sobrescreve o que o Mestre ajustou", async () => {
    const lia = await b.criarUsuario("lia@example.com", "Lia");
    await aprovar(lia);
    const liaId = (await b.pessoaDe(lia)).id;
    for (const area of Object.keys(PADRAO))
      await b.como(admin, "select public.set_person_permission($1, $2, false, false, false)", [liaId, area]);
    await aprovar(lia);
    expect(await permissoes(lia)).toEqual(NADA);
    await b.como(admin, "select public.ban_member($1, true)", [liaId]);
    await b.como(admin, "select public.ban_member($1, false)", [liaId]);
    expect(await permissoes(lia)).toEqual(NADA);
  });

  it("membro novo com o padrão não muda permissões de ninguém", async () => {
    const teo = await b.criarUsuario("teo@example.com", "Teo");
    const ivo = await b.criarUsuario("ivo@example.com", "Ivo");
    await aprovar(teo);
    await aprovar(ivo);
    await expect(
      b.como(teo, "select public.set_person_permission($1, 'bau', true, true, true)", [(await b.pessoaDe(ivo)).id]),
    ).rejects.toMatchObject({ code: "42501" });
  });
});
