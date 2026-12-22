// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { type BancoDeTeste, criarBanco } from "./helpers";

type Pedido = {
  id: string;
  titulo: string;
  status: string;
  faltas: number;
  timido: boolean;
  veredito_restante: number | null;
  nota: { robo: number | null; gostei: number; nao_gostei: number; ajuste: number; final: number | null } | null;
  problema: boolean;
  cantores: { nome: string; pessoa_id: string | null }[];
};
type Noite = {
  id: string;
  anfitriao_id: string;
  aberta: boolean;
  pausada: boolean;
  zoeiras: boolean;
  ouvido: string | null;
  meu_voto?: boolean | null;
  tv_ligada: boolean;
  atual: Pedido | null;
  fila: Pedido[];
  cantadas: Pedido[];
};
type EstadoTv = { fase: string; codigo?: string; noite?: Noite };

let b: BancoDeTeste;
let admin: string;
let bia: string;
let caio: string;
let novato: string;
let biaId: string;
let caioId: string;

const HASH = "a".repeat(64);
const HASH2 = "b".repeat(64);
const VIDEO = "dQw4w9WgXcQ";
const negado = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "42501" });

async function servidor<T>(sql: string, params: unknown[] = []): Promise<T> {
  await b.db.exec("set role service_role");
  try {
    return (await b.db.query<{ r: T }>(sql, params)).rows[0]?.r;
  } finally {
    await b.db.exec("reset role");
  }
}
const criarTv = (codigo: string, hash: string) => servidor("select public.karaoke_tv_criar($1, $2) as r", [codigo, hash]);
const tv = (hash = HASH) => servidor<EstadoTv>("select public.karaoke_tv_estado($1) as r", [hash]);
const evento = (nome: string, id: string, hash = HASH) =>
  servidor<EstadoTv>("select public.karaoke_tv_evento($1, $2, $3) as r", [hash, nome, id]);
/** Fim do vídeo e do veredito: o palco segue para a próxima. */
const acabar = async (id: string) => {
  await evento("terminou", id);
  await b.admin("update public.karaoke_entries set verdict_until = now() where status = 'veredito'");
  return tv();
};
const suspense = (segundos: number) =>
  b.admin(`update public.karaoke_entries set verdict_until = now() + interval '${segundos} seconds' where status = 'veredito'`);
const votar = (u: string, id: string, g: boolean) => b.como(u, "select public.karaoke_votar($1, $2)", [id, g]);
const ouvir = async (u: string, id: string | null = null, nota: number | null = null) =>
  (await b.como<{ r: boolean }>(u, "select public.karaoke_ouvir($1, $2) as r", [id, nota]))[0].r;
const liberar = (u: string, codigo: string) => b.como(u, "select public.karaoke_liberar_tv($1)", [codigo]);
const estado = async (u: string) =>
  (await b.como<{ r: Noite | null }>(u, "select public.karaoke_estado() as r"))[0].r;
const pedir = async (u: string, titulo: string, cantores: object[] = [{ nome: titulo }]) =>
  (
    await b.como<{ id: string }>(u, "select public.karaoke_pedir($1, $2, 'Canal', 200, $3) as id", [
      VIDEO,
      titulo,
      JSON.stringify(cantores),
    ])
  )[0].id;
const responder = (u: string, id: string, r: string) => b.como(u, "select public.karaoke_responder($1, $2)", [id, r]);
const titulos = (l: Pedido[]) => l.map((p) => p.titulo);
/** Adianta o relógio da convocação de quem está no palco. */
const vencer = (coluna: "call_until" | "starts_at") =>
  b.admin(`update public.karaoke_entries set ${coluna} = now() - interval '1 second' where status = 'chamando'`);

beforeAll(async () => {
  b = await criarBanco();
  admin = await b.criarUsuario("guto.miranda90@gmail.com", "Gus");
  bia = await b.criarUsuario("bia@example.com", "Bia");
  caio = await b.criarUsuario("caio@example.com", "Caio");
  novato = await b.criarUsuario("novato@example.com", "Novato");
  for (const u of [bia, caio]) await b.como(admin, "select public.approve_member($1, true)", [(await b.pessoaDe(u)).id]);
  biaId = (await b.pessoaDe(bia)).id;
  caioId = (await b.pessoaDe(caio)).id;
});

beforeEach(async () => {
  await b.admin("delete from public.karaoke_nights");
  await b.admin("delete from public.karaoke_tvs");
  await criarTv("ABCDEF", HASH);
});

describe("Karaokê: acesso", () => {
  it("ninguém lê nem escreve direto nas tabelas", async () => {
    for (const t of ["karaoke_nights", "karaoke_tvs", "karaoke_entries", "karaoke_searches", "karaoke_votes"]) {
      await negado(b.como(admin, `select * from public.${t}`));
      await negado(b.anonimo(`select * from public.${t}`));
      await negado(b.como(bia, `delete from public.${t}`));
    }
  });

  it("visitante e membro não chamam as funções da TV nem as internas", async () => {
    await negado(b.anonimo("select public.karaoke_tv_estado($1)", [HASH]));
    await negado(b.como(admin, "select public.karaoke_tv_criar('GHJKLM', $1)", [HASH2]));
    await liberar(bia, "ABCDEF");
    const n = await estado(bia);
    await negado(b.como(admin, "select public.karaoke_fechar_noite($1)", [n!.id]));
    await negado(b.como(bia, "select public.karaoke_noite_json($1)", [n!.id]));
    await negado(b.anonimo("select public.karaoke_estado()"));
  });

  it("quem não foi aprovado não vê o palco, não libera TV e não pede música", async () => {
    await negado(estado(novato));
    await negado(liberar(novato, "ABCDEF"));
    await liberar(bia, "ABCDEF");
    await negado(pedir(novato, "Intruso"));
  });
});

describe("Karaokê: TV sem login", () => {
  it("espera com o código, e quem libera vira anfitrião", async () => {
    expect(await tv()).toMatchObject({ fase: "aguardando", codigo: "ABCDEF" });
    await liberar(bia, " abcdef ");
    const e = await tv();
    expect(e.fase).toBe("palco");
    expect(e.noite).toMatchObject({ anfitriao_id: biaId, tv_ligada: true, atual: null, fila: [] });
  });

  it("código vencido, inventado ou já usado não serve", async () => {
    await expect(liberar(bia, "ZZZZZZ")).rejects.toThrow(/venceu ou não existe/);
    await liberar(bia, "ABCDEF");
    await expect(liberar(bia, "ABCDEF")).rejects.toThrow(/venceu ou não existe/);
    await criarTv("GHJKLM", HASH2);
    await b.admin("update public.karaoke_tvs set code_expires_at = now() - interval '1 second' where code = 'GHJKLM'");
    await expect(liberar(bia, "GHJKLM")).rejects.toThrow(/venceu ou não existe/);
    expect(await tv(HASH2)).toEqual({ fase: "sem_passe" });
    expect(await tv("c".repeat(64))).toEqual({ fase: "sem_passe" });
  });

  it("só o anfitrião ou o Mestre trocam a TV ligada, e a antiga perde o passe", async () => {
    await liberar(bia, "ABCDEF");
    await criarTv("GHJKLM", HASH2);
    await negado(liberar(caio, "GHJKLM"));
    await liberar(admin, "GHJKLM");
    expect((await tv()).fase).toBe("sem_passe");
    expect((await tv(HASH2)).noite?.anfitriao_id).toBe(biaId);
  });

  it("desconectar corta na hora e devolve a música do palco para o começo da fila", async () => {
    await liberar(bia, "ABCDEF");
    await pedir(bia, "A");
    await pedir(bia, "B");
    expect((await tv()).noite?.atual?.titulo).toBe("A");
    await negado(b.como(caio, "select public.karaoke_desconectar_tv()"));
    await b.como(bia, "select public.karaoke_desconectar_tv()");
    expect((await tv()).fase).toBe("sem_passe");
    expect(titulos((await estado(bia))!.fila)).toEqual(["A", "B"]);
  });

  it("fecha sozinho após 3 horas parado ou 12 horas no total", async () => {
    await liberar(bia, "ABCDEF");
    await b.admin("update public.karaoke_nights set last_activity_at = now() - interval '181 minutes'");
    expect((await tv()).fase).toBe("encerrada");
    expect(await estado(bia)).toBeNull();
    await criarTv("GHJKLM", HASH2);
    await liberar(bia, "GHJKLM");
    await b.admin(
      "update public.karaoke_nights set created_at = now() - interval '721 minutes' where status = 'aberta'",
    );
    expect((await tv(HASH2)).fase).toBe("encerrada");
  });

  it("encerrar é do anfitrião ou do Mestre; a TV mostra a despedida e a fila some", async () => {
    await liberar(bia, "ABCDEF");
    await pedir(caio, "A");
    await negado(b.como(caio, "select public.karaoke_encerrar()"));
    await b.como(bia, "select public.karaoke_encerrar()");
    const e = await tv();
    expect(e.fase).toBe("encerrada");
    expect(e.noite?.fila).toEqual([]);
    await expect(pedir(bia, "B")).rejects.toThrow(/palco está fechado/);
  });
});

describe("Karaokê: fila", () => {
  beforeEach(() => liberar(bia, "ABCDEF"));

  it("aceita membro, convidado e dueto; recusa cantor inválido", async () => {
    await pedir(caio, "Dueto", [{ pessoa_id: caioId }, { nome: "  Tia   Lu " }]);
    const [p] = (await estado(caio))!.fila;
    expect(p.cantores.map((c) => c.nome)).toEqual(["Caio", "Tia Lu"]);
    await expect(pedir(caio, "x", [])).rejects.toThrow(/Escolha um cantor/);
    await expect(pedir(caio, "x", [{ nome: " " }])).rejects.toThrow(/1 a 40/);
    await expect(pedir(caio, "x", [{ pessoa_id: caioId }, { pessoa_id: caioId }])).rejects.toThrow(/diferentes/);
  });

  it("limita a 5 músicas por pessoa, menos para o anfitrião", async () => {
    for (let i = 0; i < 5; i++) await pedir(caio, `C${i}`);
    await expect(pedir(caio, "C6")).rejects.toThrow(/já tem 5/);
    for (let i = 0; i < 6; i++) await pedir(bia, `B${i}`);
  });

  it("cada um muda só o que pediu; o anfitrião e o Mestre mudam tudo", async () => {
    const deCaio = await pedir(caio, "C");
    const deBia = await pedir(bia, "B");
    await negado(b.como(caio, "select public.karaoke_cancelar($1)", [deBia]));
    await negado(b.como(caio, "select public.karaoke_trocar_cantores($1, $2)", [deBia, '[{"nome":"X"}]']));
    await b.como(caio, "select public.karaoke_trocar_musica($1, 'aaaaaaaaaaa', 'Nova', null, null)", [deCaio]);
    await b.como(bia, "select public.karaoke_trocar_cantores($1, $2)", [deCaio, '[{"nome":"Zé"}]']);
    const [p] = (await estado(caio))!.fila;
    expect(p).toMatchObject({ titulo: "Nova", cantores: [{ nome: "Zé" }] });
    await b.como(admin, "select public.karaoke_cancelar($1)", [deCaio]);
    expect(titulos((await estado(caio))!.fila)).toEqual(["B"]);
  });

  it("quem pediu só cede a vez; o anfitrião sobe e desce", async () => {
    const mover = (u: string, id: string, p: number) => b.como(u, "select public.karaoke_mover($1, $2)", [id, p]);
    const a = await pedir(caio, "A");
    await pedir(bia, "B");
    const c = await pedir(caio, "C");
    await mover(caio, a, 2);
    expect(titulos((await estado(bia))!.fila)).toEqual(["B", "A", "C"]);
    await negado(mover(caio, c, 1));
    await mover(bia, c, 1);
    expect(titulos((await estado(bia))!.fila)).toEqual(["C", "B", "A"]);
    await mover(bia, c, 99);
    expect(titulos((await estado(bia))!.fila)).toEqual(["B", "A", "C"]);
  });
});

describe("Karaokê: palco", () => {
  beforeEach(() => liberar(bia, "ABCDEF"));

  it("chama, espera a confirmação, toca e passa para o próximo", async () => {
    const a = await pedir(caio, "A");
    await pedir(bia, "B");
    expect((await tv()).noite?.atual).toMatchObject({ id: a, status: "chamando", chamada_restante: 60, inicio_restante: null });
    await responder(caio, a, "indo");
    expect((await tv()).noite?.atual).toMatchObject({ status: "chamando", inicio_restante: 5 });
    await vencer("starts_at");
    expect((await tv()).noite?.atual?.status).toBe("cantando");
    expect((await evento("terminou", a)).noite?.atual?.status).toBe("veredito");
    const e = await acabar(a);
    expect(titulos(e.noite!.cantadas)).toEqual(["A"]);
    expect(e.noite?.atual).toMatchObject({ titulo: "B", status: "chamando" });
    // Aviso repetido (TV recarregada) não derruba a música seguinte.
    expect((await evento("terminou", a)).noite?.atual?.titulo).toBe("B");
  });

  it("quem foi escolhido para cantar responde, mesmo sem ter pedido; outro membro não", async () => {
    const a = await pedir(bia, "A", [{ pessoa_id: caioId }]);
    const c = await pedir(admin, "Do Mestre", [{ nome: "Zé" }]);
    await tv();
    await responder(caio, a, "indo");
    await vencer("starts_at");
    await tv();
    await acabar(a);
    await negado(responder(caio, c, "indo"));
  });

  it("sem resposta desce uma posição; na segunda falta sai da fila", async () => {
    await pedir(caio, "A");
    await pedir(bia, "B");
    await tv();
    await vencer("call_until");
    let e = await tv();
    expect(e.noite?.atual?.titulo).toBe("B");
    expect(e.noite?.fila[0]).toMatchObject({ titulo: "A", faltas: 1 });
    await evento("comecar", e.noite!.atual!.id);
    await vencer("starts_at");
    await tv();
    e = await acabar(e.noite!.atual!.id);
    expect(e.noite?.atual?.titulo).toBe("A");
    await vencer("call_until");
    e = await tv();
    expect(e.noite).toMatchObject({ atual: null, fila: [] });
  });

  it("passar a vez chama o seguinte; mais tempo aumenta a espera", async () => {
    const a = await pedir(caio, "A");
    await expect(tv().then(() => responder(caio, a, "passar"))).rejects.toThrow(/Não há ninguém/);
    await pedir(bia, "B");
    await responder(caio, a, "mais_tempo");
    expect((await tv()).noite?.atual).toMatchObject({ titulo: "A", chamada_restante: 90 });
    await responder(caio, a, "passar");
    const e = await tv();
    expect(e.noite?.atual?.titulo).toBe("B");
    expect(titulos(e.noite!.fila)).toEqual(["A"]);
  });

  it("vídeo que não toca fica no lugar, à espera de outra versão, e a fila anda", async () => {
    const a = await pedir(caio, "A");
    await pedir(bia, "B");
    await tv();
    await evento("comecar", a);
    await vencer("starts_at");
    await tv();
    const e = await evento("problema", a);
    expect(e.noite?.atual?.titulo).toBe("B");
    expect(e.noite?.fila[0]).toMatchObject({ titulo: "A", problema: true });
    await b.como(caio, "select public.karaoke_trocar_musica($1, 'aaaaaaaaaaa', 'A2', null, null)", [a]);
    expect((await estado(caio))!.fila[0]).toMatchObject({ titulo: "A2", problema: false });
  });

  it("rodízio não deixa a mesma pessoa cantar duas seguidas, se houver outra", async () => {
    await b.como(bia, "select public.karaoke_configurar_rodizio(true)");
    await negado(b.como(caio, "select public.karaoke_configurar_rodizio(true)"));
    const a = await pedir(caio, "A1", [{ pessoa_id: caioId }]);
    await pedir(caio, "A2", [{ pessoa_id: caioId }]);
    await pedir(bia, "B", [{ pessoa_id: biaId }]);
    await tv();
    await evento("comecar", a);
    await vencer("starts_at");
    await tv();
    expect((await acabar(a)).noite?.atual?.titulo).toBe("B");
  });

  it("pausar e pular valem para quem pediu e para o anfitrião", async () => {
    const a = await pedir(admin, "A");
    await tv();
    await evento("comecar", a);
    await vencer("starts_at");
    await tv();
    await negado(b.como(caio, "select public.karaoke_pausar(true)"));
    await b.como(bia, "select public.karaoke_pausar(true)");
    expect((await tv()).noite?.pausada).toBe(true);
    await b.como(admin, "select public.karaoke_cancelar($1)", [a]);
    expect((await tv()).noite).toMatchObject({ pausada: false, atual: null, cantadas: [] });
  });
});

describe("Karaokê: nota do bardo e plateia", () => {
  let musica: string;
  /** Caio no palco, cantando. */
  beforeEach(async () => {
    await liberar(bia, "ABCDEF");
    musica = await pedir(caio, "A", [{ pessoa_id: caioId }]);
    await tv();
    await evento("comecar", musica);
    await vencer("starts_at");
    await tv();
  });

  it("bardo dá a nota, a galera ajusta e o resultado só aparece depois do suspense", async () => {
    expect(await ouvir(caio, musica, 72)).toBe(true);
    await votar(bia, musica, true);
    await votar(admin, musica, false);
    expect((await estado(bia))!).toMatchObject({ meu_voto: true, ouvido: "Caio", atual: { nota: null } });
    let e = await evento("terminou", musica);
    expect(e.noite?.atual).toMatchObject({ status: "veredito", veredito_restante: 21, nota: null });
    // Ainda dá para mudar o voto enquanto rufam os tambores.
    await votar(admin, musica, true);
    await suspense(14);
    e = await tv();
    expect(e.noite?.atual?.nota).toEqual({ robo: 72, gostei: 2, nao_gostei: 0, ajuste: 15, final: 87 });
    await expect(votar(admin, musica, false)).rejects.toThrow(/já fechou/);
    await evento("seguir", musica);
    e = await tv();
    expect(e.noite).toMatchObject({ atual: null, cantadas: [{ titulo: "A", nota: { final: 87 } }] });
  });

  it("o ajuste segue a proporção: bardo 72 com 6 gostei e 2 não gostei dá 80; nunca passa de 0 a 100", async () => {
    await ouvir(caio, musica, 72);
    await b.admin(
      `insert into public.karaoke_votes (entry_id, person_id, liked)
       select '${musica}', p.id, p.n > 2 from (
         select id, row_number() over () as n from public.people where id <> '${caioId}'
       ) p`,
    );
    const extras = 8 - Number((await b.admin("select count(*)::int as n from public.karaoke_votes") as { n: number }[])[0].n);
    for (let i = 0; i < extras; i++) {
      await b.admin(
        `with p as (insert into public.people (name, status, household_id)
           select 'Extra ${i}', 'approved', household_id from public.people where id = '${biaId}' returning id)
         insert into public.karaoke_votes select '${musica}', id, true from p`,
      );
    }
    await evento("terminou", musica);
    await suspense(5);
    expect((await tv()).noite?.atual?.nota).toMatchObject({ gostei: 6, nao_gostei: 2, ajuste: 8, final: 80 });
    await b.admin("update public.karaoke_entries set robot_score = 99");
    expect((await tv()).noite?.atual?.nota?.final).toBe(100);
    await b.admin("update public.karaoke_votes set liked = false");
    await b.admin("update public.karaoke_entries set robot_score = 3");
    expect((await tv()).noite?.atual?.nota?.final).toBe(0);
    await b.admin("delete from public.people where name like 'Extra %'");
  });

  it("sem ouvido não há nota, e a música não some", async () => {
    await votar(bia, musica, true);
    await evento("terminou", musica);
    await suspense(5);
    expect((await tv()).noite?.atual?.nota).toMatchObject({ robo: null, final: null, gostei: 1 });
  });

  it("quem canta não vota em si; quem não foi aprovado não vota nem ouve", async () => {
    await negado(votar(caio, musica, true));
    await negado(votar(novato, musica, true));
    await negado(ouvir(novato, musica, 100));
    await negado(b.anonimo("select public.karaoke_votar($1, true)", [musica]));
    await negado(b.como(bia, "select public.karaoke_nota_json(null)"));
  });

  it("um ouvido por vez; o lugar vaga ao parar ou após 25 segundos sem sinal", async () => {
    expect(await ouvir(bia)).toBe(true);
    expect(await ouvir(caio, musica, 50)).toBe(false);
    await b.admin("update public.karaoke_nights set ear_seen_at = now() - interval '26 seconds'");
    expect((await tv()).noite?.ouvido).toBeNull();
    expect(await ouvir(caio, musica, 50)).toBe(true);
    await b.como(bia, "select public.karaoke_parar_de_ouvir()");
    expect((await tv()).noite?.ouvido).toBe("Caio");
    await b.como(caio, "select public.karaoke_parar_de_ouvir()");
    expect(await ouvir(bia)).toBe(true);
    // Depois que a música acaba, a nota não muda mais.
    await evento("terminou", musica);
    await ouvir(bia, musica, 99);
    await suspense(5);
    expect((await tv()).noite?.atual?.nota?.robo).toBe(50);
  });

  it("modo tímido é de quem canta ou pediu; as zoeiras são do anfitrião", async () => {
    await b.como(caio, "select public.karaoke_timido($1, true)", [musica]);
    expect((await tv()).noite?.atual?.timido).toBe(true);
    const deBia = await pedir(bia, "B");
    await negado(b.como(caio, "select public.karaoke_timido($1, true)", [deBia]));
    await negado(b.como(caio, "select public.karaoke_configurar_zoeiras(false)"));
    await b.como(bia, "select public.karaoke_configurar_zoeiras(false)");
    expect((await tv()).noite?.zoeiras).toBe(false);
  });

  it("fechar ou desconectar no meio do veredito guarda a música com a nota", async () => {
    await ouvir(caio, musica, 60);
    await evento("terminou", musica);
    await b.como(bia, "select public.karaoke_desconectar_tv()");
    expect((await estado(bia))!).toMatchObject({ atual: null, fila: [], cantadas: [{ titulo: "A", nota: { final: 60 } }] });
    await b.como(bia, "select public.karaoke_encerrar()");
  });
});
