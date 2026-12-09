// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;
let bia: string;
let caio: string;
let eventoId: string;
let chale: string;
let pousada: string;

const negado = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "42501" });
const marcar = (u: string, alvo: string, disponivel: boolean) =>
  b.como<{ set_accommodation_availability: string }>(u, "select public.set_accommodation_availability($1, $2)", [
    alvo,
    disponivel,
  ]);
const estado = async (id: string) =>
  (
    await b.admin<{ unavailable_since: string | null; available_again_at: string | null }>(
      "select unavailable_since, available_again_at from public.accommodations where id = $1",
      [id],
    )
  )[0];
const curtir = (u: string, alvo: string) =>
  b.como(
    u,
    "insert into public.accommodation_reactions (accommodation_id, person_id, value) values ($1, public.current_person_id(), 1)",
    [alvo],
  );
const avisos = async (u: string) =>
  b.admin<{ kind: string; message: string }>(
    "select kind, message from public.notifications where recipient_person_id = $1 and kind like 'estalagem_%' order by created_at",
    [(await b.pessoaDe(u)).id],
  );

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  bia = await b.criarUsuario("bia@example.com", "Bia");
  caio = await b.criarUsuario("caio@example.com", "Caio");
  for (const u of [bia, caio])
    await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(u)).id]);
  [{ id: eventoId }] = await b.como<{ id: string }>(
    admin,
    "insert into public.events (name, phase) values ('Páscoa', 'estalagens') returning id",
  );
  const criar = async (nome: string) =>
    (
      await b.como<{ id: string }>(
        bia,
        "insert into public.accommodations (event_id, name, total_price_cents, created_by) values ($1, $2, 300000, public.current_person_id()) returning id",
        [eventoId, nome],
      )
    )[0].id;
  chale = await criar("Chalé");
  pousada = await criar("Pousada");
  await curtir(caio, chale);
});

describe("Estalagem indisponível", () => {
  it("ninguém recebe a permissão ao entrar; editar estalagens não basta", async () => {
    const [p] = await b.como<{ editar: boolean }>(
      bia,
      "select editar from public.minhas_permissoes() where area = 'disponibilidade'",
    );
    expect(p.editar).toBe(false);
    await b.como(admin, "select public.set_person_permission($1, 'estalagens', true, true, true)", [
      (await b.pessoaDe(bia)).id,
    ]);
    await negado(marcar(bia, chale, false));
    // Nem pela edição direta da própria estalagem.
    await negado(b.como(bia, "update public.accommodations set unavailable_since = now() where id = $1", [chale]));
    expect((await estado(chale)).unavailable_since).toBeNull();
  });

  it("o Mestre marca: bloqueia curtidas, guarda as antigas e avisa quem curtiu", async () => {
    const [r] = await marcar(admin, chale, false);
    expect(r.set_accommodation_availability).toBe("indisponivel");
    expect((await estado(chale)).unavailable_since).not.toBeNull();
    await negado(curtir(bia, chale));
    await negado(
      b.como(caio, "update public.accommodation_reactions set value = -1 where accommodation_id = $1", [chale]),
    );
    const [{ n }] = await b.admin<{ n: number }>(
      "select count(*)::int as n from public.accommodation_reactions where accommodation_id = $1",
      [chale],
    );
    expect(n).toBe(1);
    expect((await avisos(caio)).map((a) => a.kind)).toEqual(["estalagem_indisponivel"]);
    // Marcar de novo não muda nada nem repete o aviso.
    expect((await marcar(admin, chale, false))[0].set_accommodation_availability).toBe("sem_mudanca");
    expect(await avisos(caio)).toHaveLength(1);
    // Editar outros campos da estalagem continua valendo para quem cadastrou.
    await b.como(bia, "update public.accommodations set notes = 'ok' where id = $1", [chale]);
  });

  it("quem recebe a permissão desmarca: volta a ser opção e as curtidas reabrem", async () => {
    await b.como(admin, "select public.set_person_permission($1, 'disponibilidade', true, true, false)", [
      (await b.pessoaDe(bia)).id,
    ]);
    const [r] = await marcar(bia, chale, true);
    expect(r.set_accommodation_availability).toBe("disponivel");
    const e = await estado(chale);
    expect(e.unavailable_since).toBeNull();
    expect(e.available_again_at).not.toBeNull();
    await curtir(bia, chale);
    expect((await avisos(caio)).map((a) => a.kind)).toEqual(["estalagem_indisponivel", "estalagem_disponivel"]);
  });

  it("a estalagem definida não pode ser marcada; nova estalagem entra sempre disponível", async () => {
    await b.como(admin, "select public.decide_accommodation($1, $2)", [eventoId, pousada]);
    await expect(marcar(admin, pousada, false)).rejects.toMatchObject({ code: "22023" });
    const [{ unavailable_since }] = await b.como<{ unavailable_since: string | null }>(
      bia,
      "insert into public.accommodations (event_id, name, total_price_cents, created_by, unavailable_since) values ($1, 'Nova', 1, public.current_person_id(), now()) returning unavailable_since",
      [eventoId],
    );
    expect(unavailable_since).toBeNull();
  });
});
