// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;

const negado = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "42501" });
const nomes = async (user: string) =>
  (
    await b.admin<{ pessoa: string; nucleo: string }>(
      "select p.name as pessoa, h.name as nucleo from public.people p join public.households h on h.id = p.household_id where p.user_id = $1",
      [user],
    )
  )[0];

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
});

describe("Nome no primeiro acesso", () => {
  it("quem ainda aguarda aprovação define o próprio nome e o da família (sem espaços nas pontas)", async () => {
    const u = await b.criarUsuario("xandgamer01@example.com", "");
    expect((await b.pessoaDe(u)).status).toBe("pending");
    await b.como(u, "select public.set_my_names($1, $2)", ["  Alexandre ", " Família do Xand "]);
    expect(await nomes(u)).toEqual({ pessoa: "Alexandre", nucleo: "Família do Xand" });
  });

  it("nome vazio ou longo demais é recusado", async () => {
    const u = await b.criarUsuario("vazio@example.com", "Vazio");
    await expect(b.como(u, "select public.set_my_names($1, $2)", ["   ", "Família"])).rejects.toThrow(/vazio/);
    await expect(b.como(u, "select public.set_my_names($1, $2)", ["a".repeat(81), "Família"])).rejects.toThrow(
      /80 letras/,
    );
  });

  it("banido não muda o próprio nome", async () => {
    const u = await b.criarUsuario("ban@example.com", "Ban");
    const { id } = await b.pessoaDe(u);
    await b.como(admin, "select public.approve_member($1, true)", [id]);
    await b.como(admin, "select public.ban_member($1, true)", [id]);
    await negado(b.como(u, "select public.set_my_names($1, $2)", ["Outro", "Outra"]));
  });
});

describe("Mestre corrige nomes", () => {
  it("o Mestre renomeia o membro e o núcleo dele; quem não tem editar em Membros, não", async () => {
    const u = await b.criarUsuario("priscila-arauj@example.com", "Jomaale");
    const { id } = await b.pessoaDe(u);
    await b.como(admin, "select public.approve_member($1, true)", [id]);
    const outro = await b.criarUsuario("renan@example.com", "Renan");
    const outroId = (await b.pessoaDe(outro)).id;
    await b.como(admin, "select public.approve_member($1, true)", [outroId]);
    await b.como(admin, "select public.set_person_permission($1, 'membros', true, false, false)", [outroId]);

    await negado(b.como(outro, "select public.rename_member($1, $2, $3)", [id, "X", "Y"]));
    await b.como(admin, "select public.rename_member($1, $2, $3)", [id, "Priscila", "Família da Priscila"]);
    expect(await nomes(u)).toEqual({ pessoa: "Priscila", nucleo: "Família da Priscila" });
  });
});
