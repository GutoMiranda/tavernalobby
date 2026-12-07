// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;
let bia: string;
let caio: string;
let novato: string;
let evento: string;

const arq = (n: number) =>
  `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}.webp`;
// O Storage do Supabase grava em "owner" quem enviou; aqui informamos à mão.
const enviar = (quem: string, caminho: string) =>
  b.como(quem, "insert into storage.objects (bucket_id, name, owner) values ('fotos-estalagem', $1, $2)", [
    caminho,
    quem,
  ]);
const contar = async () =>
  (await b.admin("select 1 from storage.objects where bucket_id = 'fotos-estalagem'")).length;

beforeAll(async () => {
  b = await criarBanco({ semPermissoesPadrao: true });
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  bia = await b.criarUsuario("bia@example.com", "Bia");
  caio = await b.criarUsuario("caio@example.com", "Caio");
  novato = await b.criarUsuario("novato@example.com", "Novato");
  await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(bia)).id]);
  await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(caio)).id]);
  [{ id: evento }] = await b.como<{ id: string }>(
    admin,
    "insert into public.events (name) values ('Feriado') returning id",
  );
});

describe("Fotos enviadas para a estalagem", () => {
  it("o bucket é público, só aceita WebP de até 2 MB", async () => {
    const [bucket] = await b.admin<{ public: boolean; file_size_limit: number; allowed_mime_types: string[] }>(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'fotos-estalagem'",
    );
    expect(bucket).toEqual({ public: true, file_size_limit: 2097152, allowed_mime_types: ["image/webp"] });
  });

  it("qualquer aprovado envia na pasta de uma aventura que existe; pendente não envia", async () => {
    await enviar(bia, `${evento}/${arq(1)}`);
    await enviar(caio, `${evento}/${arq(2)}`);
    await expect(enviar(bia, `${"9".repeat(8)}-9999-9999-9999-${"9".repeat(12)}/${arq(3)}`)).rejects.toThrow();
    await expect(enviar(bia, `${evento}/foto.png`)).rejects.toThrow();
    await expect(enviar(novato, `${evento}/${arq(4)}`)).rejects.toThrow();
    expect(await contar()).toBe(2);
  });

  it("cada um apaga só o que enviou; quem edita estalagens apaga qualquer uma", async () => {
    await b.como(caio, "delete from storage.objects where bucket_id = 'fotos-estalagem'");
    expect(await contar()).toBe(1);
    await b.como(novato, "delete from storage.objects where bucket_id = 'fotos-estalagem'");
    expect(await contar()).toBe(1);
    await enviar(bia, `${evento}/${arq(5)}`);
    await b.como(admin, "delete from storage.objects where bucket_id = 'fotos-estalagem'");
    expect(await contar()).toBe(0);
  });
});
