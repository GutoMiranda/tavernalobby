// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;
let bia: string;
let biaId: string;
let caio: string;
let novato: string;
let evento: string;

const arq = (n: number) =>
  `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}.webp`;
const enviar = (quem: string, caminho: string) =>
  b.como(quem, "insert into storage.objects (bucket_id, name) values ('fundos-aventura', $1)", [caminho]);

beforeAll(async () => {
  b = await criarBanco({ semPermissoesPadrao: true });
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  bia = await b.criarUsuario("bia@example.com", "Bia");
  caio = await b.criarUsuario("caio@example.com", "Caio");
  novato = await b.criarUsuario("novato@example.com", "Novato");
  biaId = (await b.pessoaDe(bia)).id;
  await b.como(admin, "select public.approve_member($1, true)", [biaId]);
  await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(caio)).id]);
  await b.como(admin, "select public.set_person_permission($1, 'aventura', true, true, false)", [biaId]);
  [{ id: evento }] = await b.como<{ id: string }>(
    admin,
    "insert into public.events (name) values ('Páscoa') returning id",
  );
});

describe("Fundo da carta da aventura", () => {
  it("quem edita aventuras envia na pasta de uma aventura que existe e grava o caminho", async () => {
    const caminho = `${evento}/${arq(1)}`;
    await enviar(bia, caminho);
    await expect(enviar(bia, `${"9".repeat(8)}-9999-9999-9999-${"9".repeat(12)}/${arq(2)}`)).rejects.toThrow();
    await b.como(bia, "update public.events set cover_path = $2 where id = $1", [evento, caminho]);
    const [e] = await b.como<{ cover_path: string }>(caio, "select cover_path from public.events where id = $1", [
      evento,
    ]);
    expect(e.cover_path).toBe(caminho);
  });

  it("membro sem permissão não envia nem apaga; aprovados veem, pendentes não", async () => {
    await expect(enviar(caio, `${evento}/${arq(3)}`)).rejects.toThrow();
    await b.como(caio, "delete from storage.objects where bucket_id = 'fundos-aventura'");
    expect(await b.como(caio, "select 1 from storage.objects where bucket_id = 'fundos-aventura'")).toHaveLength(1);
    expect(await b.como(novato, "select 1 from storage.objects where bucket_id = 'fundos-aventura'")).toHaveLength(0);
  });

  it("quem edita apaga o fundo antigo; caminho fora do padrão é recusado", async () => {
    await b.como(bia, "delete from storage.objects where bucket_id = 'fundos-aventura'");
    expect(await b.admin("select 1 from storage.objects where bucket_id = 'fundos-aventura'")).toHaveLength(0);
    await expect(
      b.como(admin, "update public.events set cover_path = '../outra/coisa.png' where id = $1", [evento]),
    ).rejects.toThrow();
  });
});
