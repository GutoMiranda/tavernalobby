/**
 * Pendências do Salão do Mestre por aventura em andamento (pedido do dono em 09/12): quem não respondeu
 * a presença e quem ainda não votou na fase atual. O Baú fica de fora de propósito: depositar é opcional
 * de cada um, então o salão não cobra depósito de ninguém. Função pura.
 */
import type { Fase } from "./aventura";

export type PendenciaSalao = { texto: string; href: string };

type Pessoa = { id: string; is_child: boolean; user_id: string | null };

export function pendenciasDaAventura(p: {
  id: string;
  nome: string;
  fase: Fase;
  dataDefinida: boolean;
  estalagemDefinida: boolean;
  pessoas: Pessoa[];
  presencas: { person_id: string; status: string }[];
  /** Quem votou em alguma data / estalagem disponível. */
  votaramDatas: Set<string>;
  votaramEstalagens: Set<string>;
  podeVerPresenca: boolean;
}): PendenciaSalao[] {
  if (p.fase === "concluida" || p.fase === "cancelada") return [];
  const lista: PendenciaSalao[] = [];
  const base = `/mestre/aventuras/${p.id}`;
  const votantes = p.pessoas.filter((x) => x.user_id && !x.is_child);

  const votacao =
    p.fase === "datas" && !p.dataDefinida
      ? { quem: p.votaramDatas, oque: "nas datas", aba: "datas" }
      : p.fase === "estalagens" && !p.estalagemDefinida
        ? { quem: p.votaramEstalagens, oque: "nas estalagens", aba: "estalagens" }
        : null;
  if (votacao) {
    const faltam = votantes.filter((x) => !votacao.quem.has(x.id)).length;
    if (faltam > 0)
      lista.push({
        texto: `${p.nome}: ${faltam} de ${votantes.length} ainda não ${faltam === 1 ? "votou" : "votaram"} ${votacao.oque}`,
        href: `${base}/${votacao.aba}`,
      });
  }

  if (p.podeVerPresenca) {
    const respondeu = new Set(
      p.presencas.filter((x) => x.status === "vai" || x.status === "nao_vai").map((x) => x.person_id),
    );
    const semResposta = p.pessoas.filter((x) => !respondeu.has(x.id)).length;
    if (semResposta > 0)
      lista.push({
        texto: `${p.nome}: ${semResposta} ${semResposta === 1 ? "pessoa sem resposta" : "pessoas sem resposta"} na presença`,
        href: `${base}/presenca`,
      });
  }
  return lista;
}
