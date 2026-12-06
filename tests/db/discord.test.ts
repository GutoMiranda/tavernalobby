// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;
let bia: string;

const negado = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "42501" });

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  bia = await b.criarUsuario("bia@example.com", "Bia");
  await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(bia)).id]);
});

describe("Configuração dos avisos no Discord", () => {
  it("começa com todos os avisos ligados e resumo semanal", async () => {
    const [c] = await b.admin<{ enabled_kinds: string[]; summary_every_days: number }>(
      "select enabled_kinds, summary_every_days from public.discord_config",
    );
    expect(c.enabled_kinds).toContain("deposito");
    expect(c.summary_every_days).toBe(7);
  });

  it("só o Mestre vê e muda", async () => {
    expect(await b.como(bia, "select * from public.discord_config")).toHaveLength(0);
    expect(await b.como(bia, "update public.discord_config set summary_every_days = 1 returning id")).toHaveLength(0);
    const r = await b.como(admin, "update public.discord_config set summary_every_days = 3 returning id");
    expect(r).toHaveLength(1);
    await negado(b.como(admin, "update public.discord_config set summary_last_sent_at = now()"));
    await expect(b.como(admin, "update public.discord_config set summary_every_days = 90")).rejects.toBeTruthy();
  });

  it("registro de envios fica fora do alcance dos usuários", async () => {
    await negado(b.como(admin, "select * from public.discord_sent"));
    await negado(b.anonimo("select * from public.discord_config"));
  });
});
