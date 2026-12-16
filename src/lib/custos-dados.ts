import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import { maisVotadaDisponivel, periodoEfetivo } from "./aventura";
import type { carregarAventura } from "./aventura-dados";
import { custosDoArmazem } from "./finance/armazem";
import { type Categoria, type Elegibilidade, type ItemRateio, type PessoaRateio, ratearTudo } from "./finance/rateio";
import type { Lancamento } from "./finance/economia";
import { diasDoPeriodo } from "./format";

export type PessoaGrupo = {
  id: string;
  name: string;
  household_id: string;
  is_child: boolean;
  is_admin: boolean;
  relationship: string | null;
};
export type Presenca = {
  person_id: string;
  status: "pendente" | "vai" | "nao_vai";
  days: number | null;
  alcohol_opt_in: boolean;
  updated_by: string | null;
  updated_at: string;
};
export type ItemCusto = {
  id: string;
  category: Categoria;
  description: string;
  amount_cents: number;
  eligibility: Elegibilidade;
  proportional_to_days: boolean;
  updated_by: string | null;
  /** Item calculado automaticamente a partir da estalagem (não fica gravado). */
  automatico?: "escolhida" | "mais_votada" | "armazem";
};
export type ItemDespensa = {
  id: string;
  name: string;
  category: string | null;
  quantity_per_person: number | null;
  quantity: number | null;
  unit: string | null;
  is_alcoholic: boolean;
  responsible_person_id: string | null;
  purchased: boolean;
  unit_price_cents: number | null;
  cost_cents: number | null;
  created_by: string | null;
  updated_by: string | null;
  updated_at: string;
  /** Preenchidos quando o item veio do Cardápio (decisão 142). */
  menu_key: string | null;
  menu_detail: string | null;
};
export type Peso = {
  cost_item_id: string;
  person_id: string;
  weight: number;
  updated_by: string | null;
  updated_at: string;
};
export type Adesao = { cost_item_id: string; person_id: string };

/** Pessoas, presenças, itens de custo e o rateio de uma aventura. Cacheado por requisição. */
export const ID_ESTALAGEM_AUTO = "estalagem-automatica";
export const ID_ARMAZEM_ALIMENTACAO = "armazem-alimentacao";
export const ID_ARMAZEM_ALCOOL = "armazem-alcool";

export const carregarCustos = cache(
  async (supabase: SupabaseClient, dados: Awaited<ReturnType<typeof carregarAventura>>) => {
    const { evento } = dados;
    const [pessoasR, presencasR, itensR, despensaR] = await Promise.all([
      supabase
        .from("people")
        .select("id, name, household_id, is_child, is_admin, relationship")
        .eq("status", "approved")
        .order("name")
        .returns<PessoaGrupo[]>(),
      supabase
        .from("attendances")
        .select("person_id, status, days, alcohol_opt_in, updated_by, updated_at")
        .eq("event_id", evento.id)
        .returns<Presenca[]>(),
      supabase
        .from("cost_items")
        .select("id, category, description, amount_cents, eligibility, proportional_to_days, updated_by")
        .eq("event_id", evento.id)
        .order("created_at")
        .returns<ItemCusto[]>(),
      supabase
        .from("pantry_items")
        .select(
          "id, name, category, quantity_per_person, quantity, unit, is_alcoholic, responsible_person_id, purchased, unit_price_cents, cost_cents, created_by, updated_by, updated_at, menu_key, menu_detail",
        )
        .eq("event_id", evento.id)
        .order("created_at")
        .returns<ItemDespensa[]>(),
    ]);
    const despensa = (despensaR.data ?? []).map((i) => ({
      ...i,
      quantity_per_person: i.quantity_per_person == null ? null : Number(i.quantity_per_person),
      quantity: i.quantity == null ? null : Number(i.quantity),
    }));
    const itens: ItemCusto[] = itensR.data ?? [];
    const ids = itens.map((i) => i.id);

    // Sem acomodação lançada à mão, a base é a estalagem escolhida ou, antes disso, a mais votada.
    if (!itens.some((i) => i.category === "acomodacao")) {
      const escolhida = dados.estalagens.find((e) => e.id === evento.chosen_accommodation_id);
      const base = escolhida ?? maisVotadaDisponivel(dados.estalagens, dados.reacoesEstalagens);
      if (base) {
        itens.unshift({
          id: ID_ESTALAGEM_AUTO,
          category: "acomodacao",
          description: `${escolhida ? "Estalagem definida" : "Estalagem mais votada (prévia)"}: ${base.name}`,
          amount_cents: base.total_price_cents,
          eligibility: "presentes",
          proportional_to_days: true,
          updated_by: null,
          automatico: escolhida ? "escolhida" : "mais_votada",
        });
      }
    }
    // Custos do Armazém entram no rateio: alcoólicos em "Bebidas alcoólicas", o resto em "Alimentação".
    const doArmazem = custosDoArmazem(despensa);
    if (doArmazem.alimentacaoCentavos > 0) {
      itens.push({
        id: ID_ARMAZEM_ALIMENTACAO,
        category: "alimentacao",
        description: "Armazém · comida e bebidas sem álcool",
        amount_cents: doArmazem.alimentacaoCentavos,
        eligibility: "presentes",
        proportional_to_days: false,
        updated_by: null,
        automatico: "armazem",
      });
    }
    if (doArmazem.alcoolCentavos > 0) {
      itens.push({
        id: ID_ARMAZEM_ALCOOL,
        category: "alcool",
        description: "Armazém · bebidas alcoólicas",
        amount_cents: doArmazem.alcoolCentavos,
        eligibility: "presentes",
        proportional_to_days: false,
        updated_by: null,
        automatico: "armazem",
      });
    }
    const [pesosR, adesoesR] = ids.length
      ? await Promise.all([
          supabase
            .from("cost_weights")
            .select("cost_item_id, person_id, weight, updated_by, updated_at")
            .in("cost_item_id", ids)
            .returns<Peso[]>(),
          supabase
            .from("cost_item_optins")
            .select("cost_item_id, person_id")
            .in("cost_item_id", ids)
            .returns<Adesao[]>(),
        ])
      : [{ data: [] as Peso[] }, { data: [] as Adesao[] }];

    const pessoas = pessoasR.data ?? [];
    const presencas = new Map((presencasR.data ?? []).map((p) => [p.person_id, p]));
    const pesos = pesosR.data ?? [];
    const adesoes = adesoesR.data ?? [];
    const periodo = periodoEfetivo(evento, dados.datas, dados.reacoesDatas);
    const totalDias = periodo ? diasDoPeriodo(periodo.inicio, periodo.fim) : null;

    const pessoasRateio: PessoaRateio[] = pessoas.map((p) => {
      const pr = presencas.get(p.id);
      return {
        id: p.id,
        nome: p.name,
        nucleoId: p.household_id,
        crianca: p.is_child,
        vai: pr?.status === "vai",
        dias: pr?.days ?? null,
        alcool: pr?.alcohol_opt_in ?? false,
      };
    });
    const itensRateio: ItemRateio[] = itens.map((i) => ({
      id: i.id,
      categoria: i.category,
      descricao: i.description,
      valorCentavos: i.amount_cents,
      elegibilidade: i.eligibility,
      proporcionalDias: i.proportional_to_days,
      adesoes: adesoes.filter((a) => a.cost_item_id === i.id).map((a) => a.person_id),
      pesos: Object.fromEntries(
        pesos.filter((w) => w.cost_item_id === i.id).map((w) => [w.person_id, Number(w.weight)]),
      ),
    }));
    const admin = pessoas.find((p) => p.is_admin) ?? null;
    const rateio = ratearTudo(itensRateio, pessoasRateio, totalDias ?? 1, {
      pessoaId: admin?.id ?? null,
      nucleoId: admin?.household_id ?? null,
    });
    // Enquanto ninguém confirmou, uma prévia: todos vão o período todo (bebida alcoólica fica de fora até as adesões).
    const estimativa = pessoasRateio.some((p) => p.vai)
      ? null
      : ratearTudo(
          itensRateio,
          pessoasRateio.map((p) => ({ ...p, vai: true, dias: null })),
          totalDias ?? 1,
          { pessoaId: admin?.id ?? null, nucleoId: admin?.household_id ?? null },
        );

    // Baú da aventura (lançamentos ficam visíveis a todos os membros aprovados).
    const { data: fundo } = await supabase.from("funds").select("id").eq("event_id", evento.id).maybeSingle();
    const { data: lancamentos } = fundo
      ? await supabase
          .from("fund_transactions")
          .select("id, kind, household_id, amount_cents, status, reverses_id, occurred_on, receipt_path, description")
          .eq("fund_id", fundo.id)
          .order("occurred_on", { ascending: false })
          .returns<(Lancamento & { occurred_on: string; receipt_path: string | null; description: string | null })[]>()
      : { data: [] };
    const { data: planos } = fundo
      ? await supabase
          .from("deposit_plans")
          .select("household_id, amount_cents, day_of_month")
          .eq("fund_id", fundo.id)
          .returns<{ household_id: string; amount_cents: number; day_of_month: number }[]>()
      : { data: [] };

    return {
      lancamentos: lancamentos ?? [],
      temBau: !!fundo,
      planos: planos ?? [],
      pessoas,
      pessoasRateio,
      estimativa,
      presencas,
      itens,
      itensRateio,
      pesos,
      adesoes,
      totalDias,
      periodo,
      rateio,
      despensa,
    };
  },
);
