// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

let b: BancoDeTeste;
let admin: string;
let bia: string;
let caio: string;
let ev: string;

const minhas = async (userId: string) =>
  (
    await b.admin<{ achievement_id: string }>(
      "select achievement_id from public.person_achievements pa join public.people p on p.id = pa.person_id where p.user_id = $1",
      [userId],
    )
  ).map((r) => r.achievement_id);

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  bia = await b.criarUsuario("bia@example.com", "Bia");
  caio = await b.criarUsuario("caio@example.com", "Caio");
  [{ id: ev }] = await b.admin<{ id: string }>("insert into public.events (name) values ('Serra') returning id");
});

describe("Conquistas", () => {
  it("quem ainda não foi aprovado não ganha nada; ao ser aprovado ganha Bem-vindo e o aviso no sino", async () => {
    expect(await minhas(bia)).toEqual([]);
    await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(bia)).id]);
    await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(caio)).id]);
    expect(await minhas(bia)).toContain("bem_vindo");
    const avisos = await b.como<{ message: string }>(bia, "select message from public.notifications where kind = 'conquista'");
    expect(avisos.map((a) => a.message)).toContain("Conquista desbloqueada: Bem-vindo à Taverna!");
  });

  it("todos leem; ninguém concede direto; cada um só marca as próprias como vistas", async () => {
    expect((await b.como(caio, "select 1 from public.person_achievements")).length).toBeGreaterThan(1);
    const pCaio = await b.pessoaDe(caio);
    await expect(
      b.como(caio, "insert into public.person_achievements (person_id, achievement_id) values ($1, 'zerou')", [pCaio.id]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(b.como(caio, "select public.avaliar_conquistas($1)", [pCaio.id])).rejects.toMatchObject({
      code: "42501",
    });
    await b.como(caio, "update public.person_achievements set seen_at = now()");
    const vistas = await b.admin<{ person_id: string; seen_at: string | null }>(
      "select person_id, seen_at from public.person_achievements",
    );
    expect(vistas.filter((v) => v.person_id === pCaio.id).every((v) => v.seen_at)).toBe(true);
    expect(vistas.filter((v) => v.person_id !== pCaio.id).every((v) => !v.seen_at)).toBe(true);
  });

  it("chat: primeira mensagem, dúvida e menção", async () => {
    const pBia = await b.pessoaDe(bia);
    const pCaio = await b.pessoaDe(caio);
    // O site grava pelo servidor; aqui, direto (as regras valem para qualquer caminho).
    const [{ id }] = await b.admin<{ id: string }>(
      "insert into public.chat_messages (author_person_id, body, is_question) values ($1, 'oi @Caio?', true) returning id",
      [pBia.id],
    );
    await b.admin("insert into public.chat_mentions (message_id, person_id) values ($1, $2)", [id, pCaio.id]);
    expect(await minhas(bia)).toEqual(expect.arrayContaining(["primeiro_brinde", "curioso", "arauto"]));
  });

  it("Vira-casaca vale nos dois sentidos", async () => {
    const pCaio = await b.pessoaDe(caio);
    await b.como(caio, "insert into public.attendances (event_id, person_id, status) values ($1, $2, 'vai')", [ev, pCaio.id]);
    expect(await minhas(caio)).toEqual(expect.arrayContaining(["palavra_dada", "abstemio"]));
    expect(await minhas(caio)).not.toContain("vira_casaca");
    await b.como(caio, "update public.attendances set status = 'nao_vai' where person_id = $1", [pCaio.id]);
    expect(await minhas(caio)).toEqual(expect.arrayContaining(["vira_casaca", "desculpa"]));
  });

  it("Família completa só para família com 2 ou mais pessoas", async () => {
    const pBia = await b.pessoaDe(bia);
    await b.como(bia, "insert into public.attendances (event_id, person_id, status) values ($1, $2, 'vai')", [ev, pBia.id]);
    expect(await minhas(bia)).not.toContain("familia_completa");
    const [{ id: filho }] = await b.como<{ id: string }>(
      bia,
      "insert into public.people (household_id, name, is_child) values ($1, 'Téo', true) returning id",
      [pBia.household_id],
    );
    await b.como(bia, "insert into public.attendances (event_id, person_id, status) values ($1, $2, 'vai')", [ev, filho]);
    expect(await minhas(bia)).toContain("familia_completa");
    // Depois de ganha, não se perde.
    await b.como(bia, "insert into public.people (household_id, name) values ($1, 'Lia')", [pBia.household_id]);
    expect(await minhas(bia)).toContain("familia_completa");
  });

  it("Armazém: 10 itens numa importação de uma vez dá Lista de 10 e Sem freio no carrinho", async () => {
    const pBia = await b.pessoaDe(bia);
    await b.como(
      bia,
      "insert into public.pantry_items (event_id, name, created_by) select $1, 'Item ' || g, $2 from generate_series(1, 10) g",
      [ev, pBia.id],
    );
    expect(await minhas(bia)).toEqual(expect.arrayContaining(["despensa", "lista_10", "sem_freio"]));
  });

  it("Agenda de ferro: com a data definida pelo Mestre, todos ganham", async () => {
    expect(await minhas(caio)).not.toContain("agenda_ferro");
    await b.admin("update public.events set start_date = '2027-03-01', end_date = '2027-03-03' where id = $1", [ev]);
    expect(await minhas(caio)).toContain("agenda_ferro");
    expect(await minhas(bia)).toContain("agenda_ferro");
  });

  it("Coruja da madrugada: mensagem entre 2h e 5h em São Paulo", async () => {
    const pCaio = await b.pessoaDe(caio);
    await b.admin(
      "insert into public.chat_messages (author_person_id, body, created_at) values ($1, 'zzz', '2026-12-10 06:30:00+00')",
      [pCaio.id],
    );
    expect(await minhas(caio)).toContain("coruja");
  });

  it("veteranos e fundador quando a aventura é concluída", async () => {
    await b.admin("update public.attendances set status = 'vai' where event_id = $1", [ev]);
    await b.admin("update public.events set phase = 'concluida' where id = $1", [ev]);
    expect(await minhas(caio)).toEqual(expect.arrayContaining(["primeira_aventura", "fundador"]));
  });

  it("conquistas dadas na migração (retroativas) não enchem o sino", async () => {
    const pCaio = await b.pessoaDe(caio);
    await b.admin("select public.avaliar_conquistas($1, true)", [pCaio.id]);
    await b.admin(
      "insert into public.person_achievements (person_id, achievement_id, retroativa) values ($1, 'mecenas', true)",
      [pCaio.id],
    );
    const avisos = await b.admin(
      "select 1 from public.notifications where recipient_person_id = $1 and message like '%Mecenas%'",
      [pCaio.id],
    );
    expect(avisos).toHaveLength(0);
  });

  it("Zerou a Taverna quando tem todas as outras", async () => {
    const pBia = await b.pessoaDe(bia);
    await b.admin(
      "insert into public.person_achievements (person_id, achievement_id) select $1, id from public.achievements where id <> 'zerou' on conflict do nothing",
      [pBia.id],
    );
    await b.como(bia, "select public.avaliar_minhas_conquistas()");
    expect(await minhas(bia)).toContain("zerou");
  });

  it("o catálogo tem 50 conquistas", async () => {
    const [{ n }] = await b.admin<{ n: string }>("select count(*) as n from public.achievements");
    expect(Number(n)).toBe(50);
  });
});

describe("Progresso das conquistas com meta", () => {
  it("cada um vê só o próprio progresso", async () => {
    const linhas = await b.como<{ chave: string; valor: number }>(bia, "select * from public.progresso_minhas_conquistas()");
    const mapa = Object.fromEntries(linhas.map((l) => [l.chave, l.valor]));
    expect(mapa.itens).toBe(10);
    expect(mapa.mensagens).toBe(1);
    expect(await b.anonimo("select * from public.progresso_minhas_conquistas()").catch(() => [])).toHaveLength(0);
  });

  it("o aviso de conquista lendária no Discord já vem ligado", async () => {
    const [cfg] = await b.admin<{ enabled_kinds: string[] }>("select enabled_kinds from public.discord_config");
    expect(cfg.enabled_kinds).toContain("conquista_lendaria");
  });
});
