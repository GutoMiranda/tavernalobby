"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { exigirMembro, exigirPermissao } from "@/lib/auth";
import { revalidarAventura } from "@/lib/revalidar";
import { FASES, type Fase } from "@/lib/aventura";
import { lerDatasCandidatas } from "@/lib/datas-candidatas";
import { reaisParaCentavos } from "@/lib/dinheiro";
import { limparLink } from "@/lib/anuncio-link";
import { acharDuplicada, type EstalagemExistente, mensagemDuplicada } from "@/lib/estalagem-duplicada";
import { BUCKET_FOTOS, fotosDoTexto, fotosParaApagar } from "@/lib/fotos-estalagem";
import { BUCKET_FUNDOS, caminhoDeFundoValido } from "@/lib/fundo-aventura";
import { type EstadoAcao, mensagemErro } from "@/lib/erros";
import {
  avisarDataDefinida,
  avisarDisponibilidadeEstalagem,
  avisarEstalagemDefinida,
  avisarNovaAventura,
  avisarNovaEstalagem,
  avisarPrimeiroVoto,
} from "@/lib/discord/avisos";

function txt(d: FormData, campo: string, max = 200) {
  return String(d.get(campo) ?? "")
    .trim()
    .slice(0, max);
}
function dataOuNull(d: FormData, campo: string) {
  const v = txt(d, campo, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
function numeroOuNull(d: FormData, campo: string) {
  const v = txt(d, campo, 30);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
/** Prazo digitado como data (dd/mm) vale até o fim do dia em São Paulo. */
function prazoOuNull(d: FormData, campo: string) {
  const v = dataOuNull(d, campo);
  return v ? `${v}T23:59:59-03:00` : null;
}

function camposAventura(d: FormData) {
  return {
    name: txt(d, "nome", 120),
    description: txt(d, "descricao", 2000) || null,
    region: txt(d, "regiao", 120) || null,
    date_vote_deadline: prazoOuNull(d, "prazo_datas"),
    accommodation_vote_deadline: prazoOuNull(d, "prazo_estalagens"),
  };
}

export async function criarAventura(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirPermissao("aventura", "editar");
  const campos = camposAventura(d);
  if (!campos.name) return { erro: "Dê um nome para a aventura." };
  const lidas = lerDatasCandidatas(d);
  if ("erro" in lidas) return { erro: lidas.erro };
  const { datas } = lidas;

  const { data, error } = await supabase
    .from("events")
    .insert({
      ...campos,
      // Período candidato = da primeira à última data candidata.
      candidate_start: datas.length ? datas.map((x) => x.start_date).sort()[0] : null,
      candidate_end: datas.length
        ? datas
            .map((x) => x.end_date)
            .sort()
            .at(-1)
        : null,
      created_by: pessoa.id,
    })
    .select("id")
    .single<{ id: string }>();
  if (error) return { erro: mensagemErro(error) };
  if (datas.length) {
    const { error: e2 } = await supabase
      .from("date_options")
      .insert(datas.map((x) => ({ ...x, event_id: data.id, created_by: pessoa.id })));
    if (e2) return { erro: `A aventura foi criada, mas as datas não: ${mensagemErro(e2)}` };
  }
  avisarNovaAventura(data.id);
  revalidatePath("/aventuras");
  revalidatePath("/mestre", "layout");
  redirect(`/mestre/aventuras/${data.id}/datas`);
}

export async function editarAventura(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("aventura", "editar");
  const id = txt(d, "id", 40);
  const campos = camposAventura(d);
  if (!campos.name) return { erro: "Dê um nome para a aventura." };
  const fase = txt(d, "fase", 20) as Fase;
  const { error } = await supabase
    .from("events")
    .update({ ...campos, ...(FASES.includes(fase) ? { phase: fase } : {}) })
    .eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  revalidarAventura(id);
  return { ok: "Aventura salva." };
}

/** Grava o fundo próprio da carta (ou volta à cena da fase) e apaga a imagem antiga do Storage. */
export async function salvarFundoAventura(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("aventura", "editar");
  const id = txt(d, "id", 40);
  const { data: atual } = await supabase
    .from("events")
    .select("cover_path")
    .eq("id", id)
    .maybeSingle<{ cover_path: string | null }>();
  if (!atual) return { erro: "Aventura não encontrada." };
  const fundo = caminhoDeFundoValido(txt(d, "fundo", 120), id, atual.cover_path);
  if (fundo === false) return { erro: "Imagem inválida. Envie de novo." };
  const { error } = await supabase.from("events").update({ cover_path: fundo }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  // A imagem antiga não é usada por mais ninguém: apaga para não ocupar espaço (se falhar, só sobra o arquivo).
  if (atual.cover_path && atual.cover_path !== fundo)
    await supabase.storage.from(BUCKET_FUNDOS).remove([atual.cover_path]);
  revalidarAventura(id);
  revalidatePath("/aventuras");
  revalidatePath("/");
  return {
    ok: fundo ? "Fundo salvo. A carta já está com a nova arte." : "Pronto: a carta voltou para a arte da fase.",
  };
}

/** Exclui a aventura inteira (confirmando o nome). Bloqueado se o baú já teve dinheiro. */
export async function excluirAventura(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("aventura", "excluir");
  const { error } = await supabase.rpc("delete_event", {
    p_event: txt(d, "id", 40),
    p_confirm_name: txt(d, "confirmacao", 120),
  });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/aventuras");
  revalidatePath("/", "layout");
  redirect("/mestre");
}

// ---------------------------------------------------------------- datas

export async function adicionarData(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirPermissao("datas", "editar");
  const eventId = txt(d, "evento", 40);
  const inicio = dataOuNull(d, "inicio");
  const fim = dataOuNull(d, "fim") ?? inicio;
  if (!inicio || !fim) return { erro: "Informe a data de início." };
  if (fim < inicio) return { erro: "A data final precisa ser depois da inicial." };
  const { error } = await supabase.from("date_options").insert({
    event_id: eventId,
    start_date: inicio,
    end_date: fim,
    note: txt(d, "nota", 200) || null,
    created_by: pessoa.id,
  });
  if (error) return { erro: mensagemErro(error) };
  revalidarAventura(eventId);
  return { ok: "Data candidata adicionada." };
}

export async function removerData(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("datas", "excluir");
  const { error, count } = await supabase
    .from("date_options")
    .delete({ count: "exact" })
    .eq("id", txt(d, "id", 40));
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Você não tem permissão para fazer isso." };
  revalidarAventura(txt(d, "evento", 40));
  return { ok: "Removida." };
}

export async function editarData(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("datas", "editar");
  const eventId = txt(d, "evento", 40);
  const inicio = dataOuNull(d, "inicio");
  const fim = dataOuNull(d, "fim") ?? inicio;
  if (!inicio || !fim) return { erro: "Informe a data de início." };
  if (fim < inicio) return { erro: "A data final precisa ser depois da inicial." };
  // Se for a data definida, o banco atualiza o período da aventura junto (migração 22).
  const { error, count } = await supabase
    .from("date_options")
    .update({ start_date: inicio, end_date: fim, note: txt(d, "nota", 200) || null }, { count: "exact" })
    .eq("id", txt(d, "id", 40))
    .eq("event_id", eventId);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Você não tem permissão para fazer isso." };
  revalidarAventura(eventId);
  return { ok: "Data atualizada." };
}

/** Desfaz a data definida: a aventura volta para a votação de datas. */
export async function reabrirDatas(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("datas", "editar");
  const eventId = txt(d, "evento", 40);
  const { error, count } = await supabase
    .from("events")
    .update({ chosen_date_option_id: null, start_date: null, end_date: null, phase: "datas" }, { count: "exact" })
    .eq("id", eventId);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Você não tem permissão para fazer isso." };
  revalidarAventura(eventId);
  return { ok: "Votação de datas reaberta." };
}

export async function fecharDatas(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("datas", "editar");
  const eventId = txt(d, "evento", 40);
  const { data: opcao, error: e1 } = await supabase
    .from("date_options")
    .select("id, start_date, end_date")
    .eq("id", txt(d, "id", 40))
    .eq("event_id", eventId)
    .single<{ id: string; start_date: string; end_date: string }>();
  if (e1 || !opcao) return { erro: "Data não encontrada." };
  const { data: atual } = await supabase.from("events").select("phase").eq("id", eventId).single<{ phase: Fase }>();
  // Trocar a data depois de avançar não volta a fase; só a primeira definição leva para as estalagens.
  const avanca = !atual || atual.phase === "datas";
  const { error } = await supabase
    .from("events")
    .update({
      chosen_date_option_id: opcao.id,
      start_date: opcao.start_date,
      end_date: opcao.end_date,
      ...(avanca ? { phase: "estalagens" } : {}),
    })
    .eq("id", eventId);
  if (error) return { erro: mensagemErro(error) };
  avisarDataDefinida(eventId, opcao.id);
  revalidarAventura(eventId);
  return { ok: avanca ? "Data definida! A aventura seguiu para a escolha da estalagem." : "Data trocada." };
}

// ---------------------------------------------------------------- reações

export async function reagir(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirMembro();
  const tipo = txt(d, "tipo", 20);
  const alvo = txt(d, "alvo", 40);
  const valor = Number(d.get("valor")) === -1 ? -1 : 1;
  const atual = Number(d.get("atual") ?? 0);

  const [tabela, coluna] =
    tipo === "data" ? ["date_reactions", "date_option_id"] : ["accommodation_reactions", "accommodation_id"];

  // Uma reação por pessoa em cada card: tocar de novo na mesma desfaz; tocar na outra troca.
  // Sem upsert: o usuário só pode alterar a coluna "value" (o alvo e a pessoa não mudam).
  let error;
  if (atual === valor) {
    ({ error } = await supabase.from(tabela).delete().eq(coluna, alvo).eq("person_id", pessoa.id));
  } else {
    const r = await supabase
      .from(tabela)
      .update({ value: valor }, { count: "exact" })
      .eq(coluna, alvo)
      .eq("person_id", pessoa.id);
    error = r.error;
    if (!error && !r.count) {
      ({ error } = await supabase.from(tabela).insert({ [coluna]: alvo, person_id: pessoa.id, value: valor }));
      if (!error)
        avisarPrimeiroVoto(txt(d, "evento", 40), tipo === "data" ? "datas" : "estalagens", pessoa.id, pessoa.name);
    }
  }
  if (error) return { erro: mensagemErro(error) };
  revalidarAventura(txt(d, "evento", 40));
  return {};
}

// ---------------------------------------------------------------- estalagens

function fotos(d: FormData) {
  return fotosDoTexto(txt(d, "fotos", 6000));
}

/** Apaga do bucket as fotos enviadas que saíram da estalagem (falha aqui não desfaz a alteração). */
async function apagarFotosEnviadas(supabase: Awaited<ReturnType<typeof exigirMembro>>["supabase"], caminhos: string[]) {
  if (caminhos.length)
    await supabase.storage
      .from(BUCKET_FOTOS)
      .remove(caminhos)
      .catch(() => {});
}

function urlOuNull(v: string) {
  return /^https?:\/\/\S+$/i.test(v) ? v : null;
}

function camposEstalagem(d: FormData) {
  const nome = txt(d, "nome", 120);
  const preco = reaisParaCentavos(txt(d, "preco", 30));
  if (!nome) return { erro: "Dê um nome para a estalagem." };
  if (preco === null) return { erro: "Informe o preço total em reais (ex.: 3.000,00)." };
  const capacidade = numeroOuNull(d, "capacidade");
  const linkTexto = txt(d, "link", 500);
  if (linkTexto && !urlOuNull(linkTexto)) return { erro: "O link precisa começar com https://" };
  return {
    campos: {
      name: nome,
      url: urlOuNull(linkTexto) && limparLink(linkTexto),
      address: txt(d, "lugar_texto", 300) || null,
      lat: numeroOuNull(d, "lugar_lat"),
      lng: numeroOuNull(d, "lugar_lng"),
      place_id: txt(d, "lugar_id", 300) || null,
      total_price_cents: preco,
      capacity: capacidade && capacidade > 0 ? Math.floor(capacidade) : null,
      photos: fotos(d),
      notes: txt(d, "notas", 2000) || null,
    },
  };
}

/** Estalagens já cadastradas na aventura, para não repetir. */
async function estalagensDaAventura(
  supabase: Awaited<ReturnType<typeof exigirMembro>>["supabase"],
  eventId: string,
): Promise<EstalagemExistente[]> {
  const { data } = await supabase
    .from("accommodations")
    .select("id, name, url")
    .eq("event_id", eventId)
    .returns<EstalagemExistente[]>();
  return data ?? [];
}

export async function adicionarEstalagem(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirMembro();
  const eventId = txt(d, "evento", 40);
  const r = camposEstalagem(d);
  if ("erro" in r) return { erro: r.erro };
  const repetida = acharDuplicada(r.campos, await estalagensDaAventura(supabase, eventId));
  if (repetida) return { erro: mensagemDuplicada(repetida) };
  const { data: nova, error } = await supabase
    .from("accommodations")
    .insert({ ...r.campos, event_id: eventId, created_by: pessoa.id })
    .select("id")
    .single<{ id: string }>();
  if (error) return { erro: mensagemErro(error) };
  avisarNovaEstalagem(nova.id, eventId, pessoa.name);
  revalidarAventura(eventId);
  return { ok: "Estalagem adicionada. Agora a party pode reagir!" };
}

export async function editarEstalagem(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const eventId = txt(d, "evento", 40);
  const r = camposEstalagem(d);
  if ("erro" in r) return { erro: r.erro };
  const id = txt(d, "id", 40);
  const repetida = acharDuplicada(r.campos, await estalagensDaAventura(supabase, eventId), id);
  if (repetida) return { erro: mensagemDuplicada(repetida) };
  const { data: antes } = await supabase
    .from("accommodations")
    .select("photos")
    .eq("id", id)
    .maybeSingle<{ photos: string[] }>();
  const { error, count } = await supabase
    .from("accommodations")
    .update(r.campos, { count: "exact" })
    .eq("id", id)
    .eq("event_id", eventId);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Só quem cadastrou ou o admin pode editar." };
  await apagarFotosEnviadas(supabase, fotosParaApagar(antes?.photos ?? [], r.campos.photos));
  revalidarAventura(eventId);
  return { ok: "Estalagem atualizada." };
}

export async function removerEstalagem(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const id = txt(d, "id", 40);
  const { data: antes } = await supabase
    .from("accommodations")
    .select("photos")
    .eq("id", id)
    .maybeSingle<{ photos: string[] }>();
  const { error, count } = await supabase.from("accommodations").delete({ count: "exact" }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Só quem cadastrou ou o admin pode remover." };
  await apagarFotosEnviadas(supabase, fotosParaApagar(antes?.photos ?? [], []));
  revalidarAventura(txt(d, "evento", 40));
  return { ok: "Removida." };
}

export async function escolherEstalagem(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("decisao", "editar");
  const eventId = txt(d, "evento", 40);
  const estalagemId = txt(d, "id", 40);
  const { data, error } = await supabase.rpc("decide_accommodation", {
    p_event_id: eventId,
    p_accommodation_id: estalagemId,
  });
  if (error) return { erro: mensagemErro(error) };
  avisarEstalagemDefinida(eventId, estalagemId);
  revalidarAventura(eventId);
  return {
    ok:
      data === "avancou"
        ? "Estalagem definida! As curtidas foram encerradas e agora é confirmar a presença."
        : "Estalagem definida trocada.",
  };
}

/** Marca a estalagem como indisponível nas datas (curtidas deixam de contar) ou como de volta. */
export async function marcarDisponibilidade(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirPermissao("disponibilidade", "editar");
  const eventId = txt(d, "evento", 40);
  const estalagemId = txt(d, "id", 40);
  const disponivel = txt(d, "disponivel", 5) === "sim";
  const { data, error } = await supabase.rpc("set_accommodation_availability", {
    p_accommodation_id: estalagemId,
    p_available: disponivel,
  });
  if (error) return { erro: mensagemErro(error) };
  if (data !== "sem_mudanca") avisarDisponibilidadeEstalagem(eventId, estalagemId, pessoa.name);
  revalidarAventura(eventId);
  return {
    ok: disponivel
      ? "Ela voltou a ser opção! As curtidas dela contam de novo."
      : "Marcada como indisponível. As curtidas dela não contam enquanto isso.",
  };
}

/** Desfaz a estalagem definida: reabre as curtidas (e a votação de estalagens, se ainda estava na presença). */
export async function desfazerEstalagem(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirPermissao("decisao", "editar");
  const eventId = txt(d, "evento", 40);
  const { error } = await supabase.rpc("undo_accommodation_decision", { p_event_id: eventId });
  if (error) return { erro: mensagemErro(error) };
  revalidarAventura(eventId);
  return { ok: "Decisão desfeita. As curtidas das estalagens estão abertas de novo." };
}

// ---------------------------------------------------------------- preencher pelo link

export type DadosPreenchidos = {
  erro?: string;
  aviso?: string;
  nome?: string;
  descricao?: string;
  fotos?: string[];
  preco?: string;
  capacidade?: number;
  endereco?: string;
  lat?: number;
  lng?: number;
  lugarId?: string;
  /** Link sem parâmetros de rastreio, para trocar o que foi colado. */
  link?: string;
};

/** Lê o anúncio (Open Graph/JSON-LD) e, se faltar localização, procura pelo nome no Google. */
export async function lerAnuncio(
  link: string,
  nomeDigitado: string,
  eventoId?: string,
  estalagemId?: string,
): Promise<DadosPreenchidos> {
  const { supabase } = await exigirMembro();
  // Antes de abrir o anúncio: se o link já está na lista, avisa logo.
  if (eventoId && /^https?:\/\/\S+$/i.test(link.trim())) {
    const repetida = acharDuplicada(
      { name: "", url: link.trim() },
      await estalagensDaAventura(supabase, eventoId),
      estalagemId,
    );
    if (repetida) return { erro: mensagemDuplicada(repetida) };
  }
  const { preencherPorAnuncio } = await import("@/lib/buscar-anuncio");
  const { centavosParaCampo } = await import("@/lib/dinheiro");
  if (!/^https?:\/\/\S+$/i.test(link.trim())) return { erro: "Cole um link que comece com https://" };

  const { dataBr } = await import("@/lib/anuncio-link");
  const r = await preencherPorAnuncio(link.trim(), nomeDigitado.trim() || undefined);
  // Sem capacidade no anúncio, os hóspedes da busca do link são uma boa pista.
  const capacidadeDoLink = r.capacidade === undefined && r.doLink.hospedes !== undefined;
  if (capacidadeDoLink) r.capacidade = r.doLink.hospedes;
  const achou = [
    r.nome && (r.paginaLida ? "nome" : "nome (tirado do link)"),
    r.descricao && "descrição",
    r.fotos.length && "fotos",
    r.precoCentavos && "preço",
    r.capacidade && (capacidadeDoLink ? "capacidade (hóspedes da busca)" : "capacidade"),
    r.lat !== undefined && (r.origemLocal === "anuncio" ? "localização do anúncio" : "endereço pelo Google"),
  ].filter(Boolean) as string[];

  const datas =
    r.doLink.checkin && r.doLink.checkout
      ? ` Datas no link: ${dataBr(r.doLink.checkin)} a ${dataBr(r.doLink.checkout)}.`
      : "";

  let aviso: string;
  if (!r.paginaLida && achou.length > 0) {
    aviso =
      `O site não deixa ler a página (o Booking bloqueia robôs), então usei o que está no próprio link: ${achou.join(", ")}.${datas} ` +
      "Fotos e preço ficam à mão. Confira o nome e o endereço antes de salvar.";
  } else if (!r.paginaLida) {
    aviso =
      "O site do anúncio não deixou ler a página (alguns bloqueiam robôs). Preencha à mão ou digite o nome e tente de novo para buscar o endereço.";
  } else if (achou.length === 0) {
    aviso = "Não encontrei dados nesse anúncio. Preencha à mão.";
  } else {
    aviso = `Preenchido: ${achou.join(", ")}. Confira tudo antes de salvar${r.origemLocal === "busca" ? ", principalmente o endereço (achado pelo nome)" : ""}.${datas}`;
  }

  return {
    aviso,
    nome: r.nome,
    descricao: r.descricao,
    fotos: r.fotos,
    preco: r.precoCentavos ? centavosParaCampo(r.precoCentavos) : undefined,
    capacidade: r.capacidade,
    endereco: r.endereco,
    lat: r.lat,
    lng: r.lng,
    lugarId: r.lugarId,
    link: r.linkLimpo,
  };
}

// ---------------------------------------------------------------- ponto de encontro

/** Cria (sem "ponto") ou altera um ponto de encontro. Qualquer membro cria; altera quem criou ou quem edita a Aventura. */
export async function salvarPontoEncontro(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirMembro();
  const eventId = txt(d, "evento", 40);
  const pontoId = txt(d, "ponto", 40);
  const quando = txt(d, "quando", 16); // datetime-local: AAAA-MM-DDTHH:MM (horário de São Paulo)
  const campos = {
    name: txt(d, "nome", 120) || null,
    address: txt(d, "lugar_texto", 300) || null,
    lat: numeroOuNull(d, "lugar_lat"),
    lng: numeroOuNull(d, "lugar_lng"),
    place_id: txt(d, "lugar_id", 300) || null,
    meet_at: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(quando) ? `${quando}:00-03:00` : null,
    notes: txt(d, "notas", 1000) || null,
  };
  if (!campos.name && !campos.address) return { erro: "Informe o nome ou o endereço do ponto de encontro." };
  if (pontoId) {
    const { error, count } = await supabase
      .from("meeting_points")
      .update(campos, { count: "exact" })
      .eq("id", pontoId)
      .eq("event_id", eventId);
    if (error) return { erro: mensagemErro(error) };
    if (!count) return { erro: "Só quem cadastrou o ponto (ou quem edita a Aventura) pode alterar." };
  } else {
    const { error } = await supabase
      .from("meeting_points")
      .insert({ ...campos, event_id: eventId, created_by: pessoa.id });
    if (error) return { erro: mensagemErro(error) };
  }
  revalidarAventura(eventId);
  return { ok: "Ponto de encontro salvo." };
}

export async function excluirPontoEncontro(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const eventId = txt(d, "evento", 40);
  const { error, count } = await supabase
    .from("meeting_points")
    .delete({ count: "exact" })
    .eq("id", txt(d, "ponto", 40))
    .eq("event_id", eventId);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Só quem cadastrou o ponto (ou quem exclui na Aventura) pode remover." };
  revalidarAventura(eventId);
  return { ok: "Ponto de encontro removido." };
}
