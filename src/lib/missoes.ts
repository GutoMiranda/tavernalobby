import { estaIndisponivel, type Fase, type Reacao } from "./aventura";
import { diasEntre, hojeEmSaoPaulo } from "./format";

/**
 * Quadro de missões da página inicial: o que é seu para fazer nas aventuras em andamento, com o que
 * já está feito, para mostrar "x de y feitas". Urgente = prazo em até 3 dias (ou pedido de família);
 * opcional = Baú (nunca é cobrança).
 */
export type CategoriaMissao = "datas" | "estalagens" | "presenca" | "origem" | "bau" | "familia" | "mestre";

export type Missao = {
  id: string;
  texto: string;
  href: string;
  aventura: string | null;
  categoria: CategoriaMissao;
  feita: boolean;
  urgente: boolean;
  opcional: boolean;
  /** Prazo "AAAA-MM-DD" (fuso de São Paulo). */
  prazo: string | null;
};

export type EntradaMissoes = {
  eventos: {
    id: string;
    name: string;
    phase: Fase;
    date_vote_deadline: string | null;
    accommodation_vote_deadline: string | null;
    datas: { id: string }[];
    reacoesDatas: Reacao[];
    estalagens: { id: string; unavailable_since?: string | null }[];
    reacoesEstalagens: Reacao[];
    /** Pessoas do meu núcleo e quantas já responderam a presença. */
    pessoasDoNucleo: number;
    presencasPendentes: number;
    depositoAtrasado: string | null;
  }[];
  minhaPessoaId: string;
  podeCadastrarDatas: boolean;
  nucleoTemOrigem: boolean;
  pedidosDeFamilia: { id: string; de: string }[];
  hoje?: string;
};

const DIAS_URGENTE = 3;

function prazoEmSP(ts: string | null): string | null {
  return ts ? hojeEmSaoPaulo(new Date(ts)) : null;
}

export function missoes(e: EntradaMissoes): { lista: Missao[]; feitas: number; total: number } {
  const hoje = e.hoje ?? hojeEmSaoPaulo();
  const lista: Missao[] = [];
  const urgentePorPrazo = (prazo: string | null) => prazo != null && diasEntre(hoje, prazo) <= DIAS_URGENTE;
  const reagiu = (reacoes: Reacao[], id: string) =>
    reacoes.some((r) => r.alvo_id === id && r.person_id === e.minhaPessoaId);

  for (const p of e.pedidosDeFamilia) {
    lista.push({
      id: `familia-${p.id}`,
      texto: `Responder ao pedido de família de ${p.de}`,
      href: "/familia#pedidos",
      aventura: null,
      categoria: "familia",
      feita: false,
      urgente: true,
      opcional: false,
      prazo: null,
    });
  }

  let pedeOrigem = false;
  for (const ev of e.eventos) {
    if (ev.phase === "concluida" || ev.phase === "cancelada") continue;
    const base = `/aventuras/${ev.id}`;
    const nova = (
      m: Omit<Missao, "aventura" | "opcional" | "urgente"> & Partial<Pick<Missao, "opcional" | "urgente">>,
    ) =>
      lista.push({
        aventura: ev.name,
        opcional: false,
        ...m,
        urgente: !m.feita && (m.urgente ?? urgentePorPrazo(m.prazo)),
      });

    if (ev.phase === "datas") {
      if (ev.datas.length > 0) {
        const faltam = ev.datas.filter((d) => !reagiu(ev.reacoesDatas, d.id)).length;
        nova({
          id: `datas-${ev.id}`,
          texto: faltam
            ? `Votar em ${faltam} ${faltam === 1 ? "data candidata" : "datas candidatas"}`
            : "Votar nas datas candidatas",
          href: `${base}/datas`,
          categoria: "datas",
          feita: faltam === 0,
          prazo: prazoEmSP(ev.date_vote_deadline),
        });
      } else if (e.podeCadastrarDatas) {
        nova({
          id: `mestre-datas-${ev.id}`,
          texto: "Cadastrar as datas candidatas",
          href: `/mestre/aventuras/${ev.id}/datas`,
          categoria: "mestre",
          feita: false,
          prazo: null,
        });
      }
    }
    if (ev.phase === "estalagens") {
      const abertas = ev.estalagens.filter((x) => !estaIndisponivel(x));
      if (abertas.length > 0) {
        const faltam = abertas.filter((x) => !reagiu(ev.reacoesEstalagens, x.id)).length;
        nova({
          id: `estalagens-${ev.id}`,
          texto: faltam
            ? `Reagir a ${faltam} ${faltam === 1 ? "estalagem (hospedagem)" : "estalagens (hospedagens)"}`
            : "Reagir às estalagens (hospedagens)",
          href: `${base}/estalagens`,
          categoria: "estalagens",
          feita: faltam === 0,
          prazo: prazoEmSP(ev.accommodation_vote_deadline),
        });
      } else {
        nova({
          id: `estalagens-${ev.id}`,
          texto: "Sugerir uma estalagem (hospedagem)",
          href: `${base}/estalagens`,
          categoria: "estalagens",
          feita: false,
          prazo: prazoEmSP(ev.accommodation_vote_deadline),
        });
      }
    }
    if (ev.pessoasDoNucleo > 0) {
      const n = ev.presencasPendentes;
      nova({
        id: `presenca-${ev.id}`,
        texto: n
          ? `Confirmar a presença de ${n} ${n === 1 ? "pessoa" : "pessoas"} do seu núcleo`
          : "Confirmar a presença do núcleo",
        href: `${base}/presenca`,
        categoria: "presenca",
        feita: n === 0,
        prazo: null,
      });
    }
    if (ev.depositoAtrasado) {
      nova({
        id: `bau-${ev.id}`,
        texto: `Depósito do mês no Baú: ${ev.depositoAtrasado}`,
        href: `${base}/bau`,
        categoria: "bau",
        feita: false,
        opcional: true,
        urgente: false,
        prazo: null,
      });
    }
    if (["datas", "estalagens", "presenca"].includes(ev.phase)) pedeOrigem = true;
  }

  if (pedeOrigem) {
    lista.push({
      id: "origem",
      texto: "Informar o ponto de saída do seu núcleo",
      href: "/familia#origem",
      aventura: null,
      categoria: "origem",
      feita: e.nucleoTemOrigem,
      urgente: false,
      opcional: false,
      prazo: null,
    });
  }

  const peso = (m: Missao) => (m.feita ? 3 : m.urgente ? 0 : m.opcional ? 2 : 1);
  const ordenada = lista
    .map((m, i) => ({ m, i }))
    .sort((a, b) => peso(a.m) - peso(b.m) || a.i - b.i)
    .map(({ m }) => m);
  const feitas = lista.filter((m) => m.feita).length;
  return { lista: ordenada, feitas, total: lista.length };
}

/** Andamento da organização de uma aventura: datas, estalagem, presença e preparativos. */
export function andamento(evento: { phase: Fase; start_date: string | null; chosen_accommodation_id: string | null }): {
  etapas: { nome: string; feita: boolean; atual: boolean }[];
  pct: number;
} {
  const ordem: Fase[] = ["datas", "estalagens", "presenca", "preparativos", "concluida"];
  const idx = ordem.indexOf(evento.phase);
  const feitas = [!!evento.start_date || idx > 0, !!evento.chosen_accommodation_id || idx > 1, idx > 2, idx > 3];
  const nomes = ["Datas", "Estalagem", "Presença", "Preparativos"];
  const atual = feitas.findIndex((f) => !f);
  const etapas = nomes.map((nome, i) => ({ nome, feita: feitas[i], atual: i === atual }));
  return { etapas, pct: Math.round((feitas.filter(Boolean).length / nomes.length) * 100) };
}
