import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { custoPorAdulto, periodoEfetivo, ranking } from "../aventura";
import { carregarAventura } from "../aventura-dados";
import { carregarCustos } from "../custos-dados";
import { saldoDoBau } from "../finance/bau";
import type { Lancamento } from "../finance/economia";
import { diasEntre, hojeEmSaoPaulo } from "../format";
import type { Bau } from "./mensagens";
import { faltamVotar, type ResumoAventura } from "./resumo";

/** Baú da aventura com as mesmas contas da tela do Baú (meta vazia = soma dos custos do rateio). */
export async function bauDaAventura(
  admin: SupabaseClient,
  eventoId: string,
): Promise<(Bau & { fundoId: string }) | null> {
  const { data: fundo } = await admin
    .from("funds")
    .select("id, goal_cents")
    .eq("event_id", eventoId)
    .maybeSingle<{ id: string; goal_cents: number | null }>();
  if (!fundo) return null;
  const { data: lancs } = await admin
    .from("fund_transactions")
    .select("id, kind, household_id, amount_cents, status, reverses_id")
    .eq("fund_id", fundo.id)
    .returns<Lancamento[]>();
  const { saldoCentavos, entradasCentavos } = saldoDoBau(lancs ?? []);
  let meta = fundo.goal_cents;
  if (meta == null) {
    const dados = await carregarAventura(admin, eventoId);
    meta = (await carregarCustos(admin, dados)).rateio.totalCentavos;
  }
  return {
    fundoId: fundo.id,
    arrecadadoCentavos: entradasCentavos,
    saldoCentavos,
    metaCentavos: meta,
    metaPelaSomaDosCustos: fundo.goal_cents == null,
  };
}

/** Tudo o que o resumo mostra de uma aventura. */
export async function resumoDaAventura(
  admin: SupabaseClient,
  eventoId: string,
  hoje = hojeEmSaoPaulo(),
): Promise<ResumoAventura> {
  const dados = await carregarAventura(admin, eventoId);
  const { evento } = dados;
  const [pessoasR, presencasR, bau] = await Promise.all([
    admin
      .from("people")
      .select("id, name, is_child")
      .eq("status", "approved")
      .order("name")
      .returns<{ id: string; name: string; is_child: boolean }[]>(),
    admin
      .from("attendances")
      .select("person_id, status")
      .eq("event_id", eventoId)
      .returns<{ person_id: string; status: string }[]>(),
    bauDaAventura(admin, eventoId),
  ]);
  const pessoas = pessoasR.data ?? [];
  const status = new Map((presencasR.data ?? []).map((p) => [p.person_id, p.status]));
  const vao = pessoas.filter((p) => status.get(p.id) === "vai");
  const periodo = periodoEfetivo(evento, dados.datas, dados.reacoesDatas);
  const escolhida = dados.estalagens.find((e) => e.id === evento.chosen_accommodation_id);
  const maisVotada = escolhida ? null : ranking(dados.estalagens, dados.reacoesEstalagens)[0];
  const estalagemBase = escolhida ?? (maisVotada && maisVotada.placar.saldo > 0 ? maisVotada : null);
  const adultosConfirmados = vao.filter((p) => !p.is_child).length;
  const votacao =
    evento.phase === "datas"
      ? {
          tipo: "datas" as const,
          opcoes: dados.datas.length,
          faltam: faltamVotar(dados.usuarios, dados.datas, dados.reacoesDatas),
        }
      : evento.phase === "estalagens"
        ? {
            tipo: "estalagens" as const,
            opcoes: dados.estalagens.length,
            faltam: faltamVotar(dados.usuarios, dados.estalagens, dados.reacoesEstalagens),
          }
        : null;
  return {
    id: evento.id,
    nome: evento.name,
    fase: evento.phase,
    periodo,
    diasFaltam: periodo ? diasEntre(hoje, periodo.inicio) : null,
    bau: bau
      ? {
          arrecadadoCentavos: bau.arrecadadoCentavos,
          saldoCentavos: bau.saldoCentavos,
          metaCentavos: bau.metaCentavos,
          metaPelaSomaDosCustos: bau.metaPelaSomaDosCustos,
        }
      : null,
    estalagem: estalagemBase
      ? {
          nome: estalagemBase.name,
          fonte: escolhida ? "escolhida" : "mais_votada",
          precoCentavos: estalagemBase.total_price_cents,
          url: estalagemBase.url,
          porAdultoCentavos: custoPorAdulto(estalagemBase.total_price_cents, adultosConfirmados),
        }
      : null,
    confirmados: {
      total: vao.length,
      adultos: vao.filter((p) => !p.is_child).length,
      criancas: vao.filter((p) => p.is_child).length,
    },
    naoVao: pessoas.filter((p) => status.get(p.id) === "nao_vai").length,
    semResposta: pessoas.filter((p) => !["vai", "nao_vai"].includes(status.get(p.id) ?? "")).map((p) => p.name),
    votacao,
  };
}

/** Resumo de todas as aventuras em andamento (sem as concluídas e canceladas). */
export async function resumoDaTaverna(admin: SupabaseClient, hoje = hojeEmSaoPaulo()): Promise<ResumoAventura[]> {
  const { data: eventos } = await admin
    .from("events")
    .select("id")
    .not("phase", "in", "(concluida,cancelada)")
    .returns<{ id: string }[]>();
  const lista: ResumoAventura[] = [];
  for (const e of eventos ?? []) lista.push(await resumoDaAventura(admin, e.id, hoje));
  return lista;
}
