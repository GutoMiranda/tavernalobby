import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { type Pendencia, pendencias, type Reacao } from "@/lib/aventura";
import type { Evento } from "@/lib/aventura-dados";
import { lembreteDoPlano } from "@/lib/finance/bau";
import { formatarCentavos, hojeEmSaoPaulo } from "@/lib/format";
import { type EntradaMissoes, missoes } from "@/lib/missoes";

export type PendenciaDaTaverna = Pendencia & { aventura: string };

type Reagivel = {
  id: string;
  event_id: string;
  unavailable_since?: string | null;
  reacoes: { person_id: string; value: 1 | -1 }[];
};

type BaseDoEvento = EntradaMissoes["eventos"][number];

/** Carrega, com poucas consultas em paralelo, o que as pendências e as missões precisam. */
async function carregarBase(
  supabase: SupabaseClient,
  pessoa: { id: string; household_id: string },
  eventos: Evento[],
): Promise<{ porEvento: BaseDoEvento[]; nucleoTemOrigem: boolean }> {
  const ativos = eventos.filter((e) => !["concluida", "cancelada"].includes(e.phase));
  if (ativos.length === 0) return { porEvento: [], nucleoTemOrigem: true };
  const ids = ativos.map((e) => e.id);

  const [datasR, estalagensR, pessoasR, presencasR, nucleoR, planosR, lancsR] = await Promise.all([
    supabase
      .from("date_options")
      .select("id, event_id, reacoes:date_reactions(person_id, value)")
      .in("event_id", ids)
      .returns<Reagivel[]>(),
    supabase
      .from("accommodations")
      .select("id, event_id, unavailable_since, reacoes:accommodation_reactions(person_id, value)")
      .in("event_id", ids)
      .returns<Reagivel[]>(),
    supabase
      .from("people")
      .select("id")
      .eq("household_id", pessoa.household_id)
      .eq("status", "approved")
      .returns<{ id: string }[]>(),
    supabase
      .from("attendances")
      .select("event_id, person_id, status")
      .in("event_id", ids)
      .returns<{ event_id: string; person_id: string; status: string }[]>(),
    supabase
      .from("households")
      .select("origin_text")
      .eq("id", pessoa.household_id)
      .maybeSingle<{ origin_text: string | null }>(),
    supabase
      .from("deposit_plans")
      .select("fund_id, amount_cents, day_of_month, funds(event_id)")
      .eq("household_id", pessoa.household_id)
      .returns<{ fund_id: string; amount_cents: number; day_of_month: number; funds: { event_id: string } | null }[]>(),
    supabase
      .from("fund_transactions")
      .select("fund_id, occurred_on, status, kind")
      .eq("household_id", pessoa.household_id)
      .returns<{ fund_id: string; occurred_on: string; status: string; kind: string }[]>(),
  ]);

  const hoje = hojeEmSaoPaulo();
  const doNucleo = (pessoasR.data ?? []).map((p) => p.id);
  const reacoes = (itens: Reagivel[]): Reacao[] =>
    itens.flatMap((i) => (i.reacoes ?? []).map((r) => ({ alvo_id: i.id, person_id: r.person_id, value: r.value })));

  const porEvento = ativos.map((evento) => {
    const datas = (datasR.data ?? []).filter((d) => d.event_id === evento.id);
    const estalagens = (estalagensR.data ?? []).filter((e) => e.event_id === evento.id);
    const respondidas = new Set(
      (presencasR.data ?? [])
        .filter((a) => a.event_id === evento.id && a.status !== "pendente")
        .map((a) => a.person_id),
    );
    const plano = (planosR.data ?? []).find((p) => p.funds?.event_id === evento.id);
    const lembrete = plano
      ? lembreteDoPlano(
          plano,
          (lancsR.data ?? []).filter((l) => l.fund_id === plano.fund_id),
          hoje,
        )
      : null;
    return {
      id: evento.id,
      name: evento.name,
      phase: evento.phase,
      date_vote_deadline: evento.date_vote_deadline,
      accommodation_vote_deadline: evento.accommodation_vote_deadline,
      datas,
      reacoesDatas: reacoes(datas),
      estalagens,
      reacoesEstalagens: reacoes(estalagens),
      pessoasDoNucleo: doNucleo.length,
      presencasPendentes: doNucleo.filter((id) => !respondidas.has(id)).length,
      depositoAtrasado: lembrete?.situacao === "atrasado" ? formatarCentavos(lembrete.valorCentavos) : null,
    };
  });
  return { porEvento, nucleoTemOrigem: !!nucleoR.data?.origin_text };
}

/**
 * "O que falta você fazer" (sino): as pendências de todas as aventuras em andamento.
 */
export async function pendenciasDaTaverna(
  supabase: SupabaseClient,
  pessoa: { id: string; household_id: string },
  eventos: Evento[],
  podeCadastrarDatas: boolean,
): Promise<PendenciaDaTaverna[]> {
  const { porEvento, nucleoTemOrigem } = await carregarBase(supabase, pessoa, eventos);
  return porEvento.flatMap((ev) =>
    pendencias({
      eventoId: ev.id,
      fase: ev.phase,
      minhaPessoaId: pessoa.id,
      podeCadastrarDatas,
      datas: ev.datas,
      reacoesDatas: ev.reacoesDatas,
      estalagens: ev.estalagens,
      reacoesEstalagens: ev.reacoesEstalagens,
      nucleoTemOrigem,
      presencasPendentes: ev.presencasPendentes,
      depositoAtrasado: ev.depositoAtrasado,
    }).map((p) => ({ ...p, aventura: ev.name })),
  );
}

/** Quadro de missões da página inicial (com as feitas, para "x de y"). */
export async function missoesDaTaverna(
  supabase: SupabaseClient,
  pessoa: { id: string; household_id: string },
  eventos: Evento[],
  podeCadastrarDatas: boolean,
) {
  const [{ porEvento, nucleoTemOrigem }, { data: pedidos }] = await Promise.all([
    carregarBase(supabase, pessoa, eventos),
    supabase
      .from("family_links")
      .select("id, de:people!family_links_from_person_id_fkey(name)")
      .eq("status", "pendente")
      .eq("to_person_id", pessoa.id)
      .returns<{ id: string; de: { name: string } | null }[]>(),
  ]);
  return missoes({
    eventos: porEvento,
    minhaPessoaId: pessoa.id,
    podeCadastrarDatas,
    nucleoTemOrigem,
    pedidosDeFamilia: (pedidos ?? []).map((p) => ({ id: p.id, de: p.de?.name ?? "alguém" })),
  });
}

/** Tira repetições: o ponto de saída vale para todas as aventuras, então aparece uma vez só. */
export function semRepetir(lista: PendenciaDaTaverna[]): PendenciaDaTaverna[] {
  const vistas = new Set<string>();
  return lista.filter((p) => {
    const chave = p.href.startsWith("/familia") ? p.href : `${p.href}|${p.texto}`;
    if (vistas.has(chave)) return false;
    vistas.add(chave);
    return true;
  });
}
