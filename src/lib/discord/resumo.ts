/** Resumo periódico da taverna no Discord (puro: recebe os números já calculados). */
import { formatarCentavos, formatarPeriodo } from "../format";
import {
  type Embed,
  linkDoAnuncio,
  listaDeNomes,
  mensagem,
  type MensagemDiscord,
  COR,
  plural,
  textoPorAdultoConfirmado,
  textoSeguroDiscord as seguro,
} from "./formato";
import { type Bau, camposDoBau, sortear } from "./mensagens";

export type ResumoAventura = {
  id: string;
  nome: string;
  fase: string;
  /** Data definida ou, antes dela, a mais votada (prévia). */
  periodo: { inicio: string; fim: string; fonte: "fechada" | "mais_votada" } | null;
  diasFaltam: number | null;
  bau: Bau | null;
  estalagem: {
    nome: string;
    fonte: "escolhida" | "mais_votada";
    precoCentavos: number;
    url: string | null;
    /** Preço ÷ adultos já confirmados (null enquanto ninguém confirmou). */
    porAdultoCentavos: number | null;
  } | null;
  /** Pessoas confirmadas (vai), adultos e crianças. */
  confirmados: { total: number; adultos: number; criancas: number };
  naoVao: number;
  /** Nomes de quem ainda não respondeu a presença. */
  semResposta: string[];
  /** Votação aberta (fase de datas ou de estalagens). */
  votacao: { tipo: "datas" | "estalagens"; opcoes: number; faltam: { nome: string; faltam: number }[] } | null;
};

const FASES: Record<string, string> = {
  datas: "🗳️ Votação de datas",
  estalagens: "🏰 Escolha da estalagem",
  presenca: "✅ Confirmação de presença",
  preparativos: "🎒 Preparativos",
  em_andamento: "⚔️ Em andamento",
};

function contagem(dias: number | null): string {
  if (dias == null) return "data ainda não definida";
  if (dias < 0) return "já começou!";
  if (dias === 0) return "**É HOJE!** 🎉";
  if (dias === 1) return "**É amanhã!**";
  return `faltam **${dias} dias**`;
}

export function embedDaAventura(site: string, r: ResumoAventura): Embed {
  const fields: NonNullable<Embed["fields"]> = [];
  fields.push({
    name: "📅 Quando",
    value: r.periodo
      ? `${formatarPeriodo(r.periodo.inicio, r.periodo.fim)}${r.periodo.fonte === "mais_votada" ? " (mais votada, prévia)" : ""} · ${contagem(r.diasFaltam)}`
      : "sem datas ainda",
  });
  if (r.estalagem)
    fields.push({
      name: "🏰 Estalagem",
      value: [
        `${r.estalagem.url ? linkDoAnuncio(r.estalagem.nome, r.estalagem.url) : seguro(r.estalagem.nome)}${r.estalagem.fonte === "mais_votada" ? " (mais curtida, prévia)" : ""}`,
        `💵 ${formatarCentavos(r.estalagem.precoCentavos)} no total · 👤 por adulto confirmado: ${textoPorAdultoConfirmado(r.estalagem.porAdultoCentavos, r.confirmados.adultos)}`,
      ].join("\n"),
    });
  fields.push({
    name: "👥 Presença",
    value: [
      `✅ ${plural(r.confirmados.total, "confirmado", "confirmados")} (${plural(r.confirmados.adultos, "adulto", "adultos")}, ${plural(r.confirmados.criancas, "criança", "crianças")})`,
      ...(r.naoVao ? [`😢 ${plural(r.naoVao, "não vai", "não vão")}`] : []),
      r.semResposta.length
        ? `⏳ ${r.semResposta.length} sem resposta: ${listaDeNomes(r.semResposta, 15)}`
        : "🎉 todo mundo respondeu",
    ].join("\n"),
  });
  if (r.votacao) {
    const oQue = r.votacao.tipo === "datas" ? "datas" : "estalagens";
    const faltando = r.votacao.faltam.reduce((s, f) => s + f.faltam, 0);
    fields.push({
      name: `🗳️ Votos nas ${oQue} (${plural(r.votacao.opcoes, "opção", "opções")})`,
      value:
        r.votacao.opcoes === 0
          ? `nenhuma ${r.votacao.tipo === "datas" ? "data" : "estalagem"} cadastrada ainda`
          : r.votacao.faltam.length === 0
            ? "🎉 todo mundo já votou em tudo"
            : `faltam ${plural(faltando, "voto", "votos")} de ${plural(r.votacao.faltam.length, "pessoa", "pessoas")}: ${listaDeNomes(
                r.votacao.faltam.map((f) => `${f.nome} (${f.faltam})`),
                15,
              )}`,
    });
  }
  if (r.bau) fields.push(...(camposDoBau(r.bau) ?? []));
  else fields.push({ name: "💰 Baú", value: "ainda não foi aberto" });
  return {
    title: `⚔️ ${seguro(r.nome)}`,
    url: `${site}/aventuras/${r.id}`,
    description: FASES[r.fase] ?? undefined,
    color: sortear([COR.ouro, COR.brasa, COR.safira, COR.ametista, COR.esmeralda], (r.id.charCodeAt(0) % 5) / 5),
    fields,
  };
}

/** Mensagem do resumo: até 10 aventuras em andamento (limite do Discord), as mais próximas primeiro. */
export function msgResumo(
  site: string,
  aventuras: ResumoAventura[],
  hojeBr: string,
  sorteio = Math.random(),
): MensagemDiscord {
  const frase = sortear(
    [
      "O cronista da taverna abriu o pergaminho. Eis as novidades da party!",
      "Hora do relatório do Taverneiro! Peguem suas canecas.",
      "O corvo voltou com notícias de todas as missões!",
      "Reunião ao redor da lareira: vejam como andam as aventuras.",
    ],
    sorteio,
  );
  const ordenadas = [...aventuras].sort((a, b) => (a.diasFaltam ?? 99999) - (b.diasFaltam ?? 99999)).slice(0, 10);
  if (ordenadas.length === 0)
    return mensagem(site, `📜 **PERGAMINHO DA TAVERNA · ${hojeBr}**`, [
      {
        title: "Nenhuma aventura em andamento",
        description: "O quadro de missões está vazio. Quem propõe a próxima? 🗺️",
        color: COR.safira,
      },
    ]);
  return mensagem(
    site,
    `📜 **PERGAMINHO DA TAVERNA · ${hojeBr}**\n${frase}`,
    ordenadas.map((a) => embedDaAventura(site, a)),
  );
}

/** Quem ainda não votou em todas as opções (datas ou estalagens), com quantas faltam. */
export function faltamVotar(
  usuarios: { id: string; name: string }[],
  opcoes: { id: string }[],
  reacoes: { alvo_id: string; person_id: string }[],
): { nome: string; faltam: number }[] {
  if (opcoes.length === 0) return [];
  const votos = new Set(reacoes.map((r) => `${r.person_id}|${r.alvo_id}`));
  return usuarios
    .map((u) => ({ nome: u.name, faltam: opcoes.filter((o) => !votos.has(`${u.id}|${o.id}`)).length }))
    .filter((x) => x.faltam > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
