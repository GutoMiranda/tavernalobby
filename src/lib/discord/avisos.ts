import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { carregarAventura } from "../aventura-dados";
import { diasEntre, hojeEmSaoPaulo } from "../format";
import { bauDaAventura } from "./dados";
import { avisarDepois } from "./enviar";
import {
  msgDataDefinida,
  msgDisponibilidadeEstalagem,
  msgDeposito,
  msgEstalagemDefinida,
  msgMembroAprovado,
  msgMetaBatida,
  msgNovaAventura,
  msgNovaEstalagem,
  msgPresenca,
  msgPrimeiroVoto,
} from "./mensagens";
import { faltamVotar } from "./resumo";

/**
 * Avisos na hora, chamados pelas ações do site. Todos rodam depois da resposta e nunca
 * quebram a ação: cada um busca os dados com a chave secreta e manda para o Discord.
 */

export function avisarMembroAprovado(pessoaId: string) {
  avisarDepois(
    "membro_aprovado",
    async (admin, site) => {
      const { data } = await admin.from("people").select("name").eq("id", pessoaId).maybeSingle<{ name: string }>();
      return data ? msgMembroAprovado(site, data.name) : null;
    },
    `membro:${pessoaId}`,
  );
}

export function avisarNovaAventura(eventoId: string) {
  avisarDepois(
    "nova_aventura",
    async (admin, site) => {
      const d = await carregarAventura(admin, eventoId);
      return msgNovaAventura(site, {
        id: eventoId,
        nome: d.evento.name,
        regiao: d.evento.region,
        datas: d.datas.length,
      });
    },
    `aventura:${eventoId}`,
  );
}

type Deposito = { id: string; amount_cents: number; eventoId: string; aventura: string; nucleo: string };

/** Transação de entrada confirmada (direto ou pela cobrança Pix da InfinitePay). */
async function depositoConfirmado(
  admin: SupabaseClient,
  ref: { transacaoId?: string; cobrancaId?: string },
): Promise<Deposito | null> {
  let id = ref.transacaoId ?? null;
  if (!id && ref.cobrancaId) {
    const { data } = await admin
      .from("pix_checkouts")
      .select("transaction_id")
      .eq("id", ref.cobrancaId)
      .maybeSingle<{ transaction_id: string | null }>();
    id = data?.transaction_id ?? null;
  }
  if (!id) return null;
  const { data: t } = await admin
    .from("fund_transactions")
    .select("id, kind, status, amount_cents, funds(event_id, events(name)), households(name)")
    .eq("id", id)
    .maybeSingle();
  const fundo = t?.funds as unknown as { event_id: string; events: { name: string } | null } | null;
  if (!t || t.kind !== "entrada" || t.status !== "confirmado" || !fundo) return null;
  return {
    id: t.id,
    amount_cents: t.amount_cents,
    eventoId: fundo.event_id,
    aventura: fundo.events?.name ?? "aventura",
    nucleo: (t.households as unknown as { name: string } | null)?.name ?? "Um núcleo",
  };
}

/** Depósito confirmado e, se ele fez o baú chegar à meta, a comemoração. */
export function avisarDeposito(ref: { transacaoId?: string; cobrancaId?: string }) {
  avisarDepois("deposito", async (admin, site) => {
    const t = await depositoConfirmado(admin, ref);
    if (!t) return null;
    // Um aviso por depósito, mesmo que a confirmação chegue duas vezes (webhook e retorno).
    const { error } = await admin.from("discord_sent").insert({ key: `deposito:${t.id}` });
    if (error?.code === "23505") return null;
    const bau = await bauDaAventura(admin, t.eventoId);
    if (!bau) return null;
    return msgDeposito(site, {
      eventoId: t.eventoId,
      aventura: t.aventura,
      nucleo: t.nucleo,
      valorCentavos: t.amount_cents,
      bau,
    });
  });
  avisarDepois("meta_batida", async (admin, site) => {
    const t = await depositoConfirmado(admin, ref);
    if (!t) return null;
    const bau = await bauDaAventura(admin, t.eventoId);
    if (!bau || bau.metaCentavos <= 0) return null;
    const antes = bau.arrecadadoCentavos - t.amount_cents;
    if (!(antes < bau.metaCentavos && bau.arrecadadoCentavos >= bau.metaCentavos)) return null;
    const { error } = await admin.from("discord_sent").insert({ key: `meta:${bau.fundoId}:${bau.metaCentavos}` });
    if (error?.code === "23505") return null;
    return msgMetaBatida(site, { eventoId: t.eventoId, aventura: t.aventura, bau });
  });
}

export function avisarNovaEstalagem(estalagemId: string, eventoId: string, quem: string) {
  avisarDepois(
    "nova_estalagem",
    async (admin, site) => {
      const d = await carregarAventura(admin, eventoId);
      const e = d.estalagens.find((x) => x.id === estalagemId);
      if (!e) return null;
      return msgNovaEstalagem(site, {
        eventoId,
        aventura: d.evento.name,
        nome: e.name,
        precoCentavos: e.total_price_cents,
        capacidade: e.capacity,
        quem,
        url: e.url,
        adultosConfirmados: d.adultosConfirmados,
      });
    },
    `estalagem:${estalagemId}`,
  );
}

export function avisarEstalagemDefinida(eventoId: string, estalagemId: string) {
  avisarDepois(
    "estalagem_definida",
    async (admin, site) => {
      const d = await carregarAventura(admin, eventoId);
      const e = d.estalagens.find((x) => x.id === d.evento.chosen_accommodation_id);
      if (!e || e.id !== estalagemId) return null;
      return msgEstalagemDefinida(site, {
        eventoId,
        aventura: d.evento.name,
        nome: e.name,
        precoCentavos: e.total_price_cents,
        adultosConfirmados: d.adultosConfirmados,
        url: e.url,
      });
    },
    `estalagem_definida:${eventoId}:${estalagemId}`,
  );
}

/** Estalagem marcada como indisponível ou de volta como opção. */
export function avisarDisponibilidadeEstalagem(eventoId: string, estalagemId: string, quem: string) {
  avisarDepois("estalagem_disponibilidade", async (admin, site) => {
    const d = await carregarAventura(admin, eventoId);
    const e = d.estalagens.find((x) => x.id === estalagemId);
    if (!e) return null;
    return msgDisponibilidadeEstalagem(site, {
      eventoId,
      aventura: d.evento.name,
      nome: e.name,
      disponivel: !e.unavailable_since,
      quem,
      url: e.url,
    });
  });
}

export function avisarDataDefinida(eventoId: string, opcaoId: string) {
  avisarDepois(
    "data_definida",
    async (admin, site) => {
      const d = await carregarAventura(admin, eventoId);
      const { start_date, end_date } = d.evento;
      if (!start_date || !end_date || d.evento.chosen_date_option_id !== opcaoId) return null;
      return msgDataDefinida(site, {
        eventoId,
        aventura: d.evento.name,
        inicio: start_date,
        fim: end_date,
        diasFaltam: diasEntre(hojeEmSaoPaulo(), start_date),
      });
    },
    `data:${eventoId}:${opcaoId}`,
  );
}

/** Primeiro voto da pessoa nas datas ou estalagens de uma aventura. */
export function avisarPrimeiroVoto(eventoId: string, tipo: "datas" | "estalagens", pessoaId: string, quem: string) {
  avisarDepois(
    tipo === "datas" ? "voto_data" : "voto_estalagem",
    async (admin, site) => {
      const d = await carregarAventura(admin, eventoId);
      const faltam =
        tipo === "datas"
          ? faltamVotar(d.usuarios, d.datas, d.reacoesDatas)
          : faltamVotar(
              d.usuarios,
              d.estalagens.filter((e) => !e.unavailable_since),
              d.reacoesEstalagens,
            );
      return msgPrimeiroVoto(site, {
        eventoId,
        aventura: d.evento.name,
        tipo,
        quem,
        faltam: faltam.map((f) => f.nome),
      });
    },
    `voto_${tipo}:${eventoId}:${pessoaId}`,
  );
}

/** Mudanças de presença salvas de uma vez (vai / não vai). */
export function avisarPresenca(eventoId: string, mudancas: { pessoaId: string; status: "vai" | "nao_vai" }[]) {
  if (mudancas.length === 0) return;
  avisarDepois("presenca", async (admin, site) => {
    const [{ data: pessoas }, { data: presencas }, { data: evento }] = await Promise.all([
      admin
        .from("people")
        .select("id, name")
        .in(
          "id",
          mudancas.map((m) => m.pessoaId),
        )
        .returns<{ id: string; name: string }[]>(),
      admin.from("attendances").select("person_id").eq("event_id", eventoId).eq("status", "vai"),
      admin.from("events").select("name").eq("id", eventoId).maybeSingle<{ name: string }>(),
    ]);
    const nome = new Map((pessoas ?? []).map((p) => [p.id, p.name]));
    const nomes = (s: string) => mudancas.filter((m) => m.status === s).map((m) => nome.get(m.pessoaId) ?? "Alguém");
    return msgPresenca(site, {
      eventoId,
      aventura: evento?.name ?? "aventura",
      vao: nomes("vai"),
      naoVao: nomes("nao_vai"),
      confirmados: presencas?.length ?? 0,
    });
  });
}
