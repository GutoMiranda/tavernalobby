/**
 * Vitrine das estalagens: destaque das mais curtidas, filtros e ordenação. Funções puras (sem rede),
 * usadas no navegador para filtrar sem recarregar a página.
 */

export type ModoVitrine = "completo" | "resumo" | "galeria" | "lista";
export type OrdemVitrine = "ranking" | "menor_preco" | "maior_preco" | "mais_novas" | "mais_perto";

export type ItemVitrineBase = {
  id: string;
  nome: string;
  precoCentavos: number;
  capacidade: number | null;
  curtidas: number;
  descurtidas: number;
  minha: 1 | -1 | null;
  /** Posição no ranking (saldo de curtidas). */
  posicao: number;
  temFotos: boolean;
  criadaEm: string;
  /** Segundos de carro do ponto de encontro, quando calculado. */
  segundosDoEncontro: number | null;
  /** Data não está mais disponível no anúncio: faixa vermelha, curtidas não contam. */
  indisponivel?: boolean;
  /** Voltou a ser opção há poucos dias: faixa verde. */
  voltou?: boolean;
};

/** Dias em que a faixa "voltou a ser opção" fica no card. */
export const DIAS_AVISO_VOLTOU = 7;

/** A estalagem voltou a ser opção há menos de DIAS_AVISO_VOLTOU dias? */
export function voltouHaPouco(voltouEm: string | null, agora: Date = new Date()): boolean {
  if (!voltouEm) return false;
  const passou = agora.getTime() - Date.parse(voltouEm);
  return passou >= 0 && passou < DIAS_AVISO_VOLTOU * 86_400_000;
}

export type FiltrosVitrine = {
  busca: string;
  precoMaxCentavos: number | null;
  capacidadeMin: number | null;
  reacao: "todas" | "curti" | "sem_voto";
  soComFotos: boolean;
};

export const FILTROS_VAZIOS: FiltrosVitrine = {
  busca: "",
  precoMaxCentavos: null,
  capacidadeMin: null,
  reacao: "todas",
  soComFotos: false,
};

/** Como o empate no saldo foi desempatado (mesma regra do ranking, de Custos e das Rotas). */
export type Desempate = "curtidas" | "mais_antiga" | null;

export type MaisVotadas = {
  /** Ids empatados no maior saldo (curtidas − descurtidas, ao menos +1); a líder vem primeiro. */
  ids: Set<string>;
  /** A que vale como prévia em Custos e Rotas: 1º lugar do ranking. */
  liderId: string | null;
  /** null = sem empate no saldo. */
  desempate: Desempate;
};

type ItemPlacar = Pick<ItemVitrineBase, "id" | "curtidas" | "descurtidas" | "posicao"> & { indisponivel?: boolean };

/**
 * Mais votadas pela mesma regra do ranking (escopo: saldo de curtidas). Empate no saldo entra todo no
 * destaque, e a líder é a que vence o desempate do ranking: mais curtidas e, depois, a sugerida primeiro.
 */
export function maisVotadas(itens: ItemPlacar[]): MaisVotadas {
  const valendo = itens.filter((i) => !i.indisponivel);
  const saldo = (i: ItemPlacar) => i.curtidas - i.descurtidas;
  const maximo = Math.max(0, ...valendo.map(saldo));
  if (maximo === 0) return { ids: new Set(), liderId: null, desempate: null };
  const topo = valendo.filter((i) => saldo(i) === maximo).sort((a, b) => a.posicao - b.posicao);
  const lider = topo[0];
  const desempate: Desempate = topo.length < 2 ? null : topo[1].curtidas < lider.curtidas ? "curtidas" : "mais_antiga";
  return { ids: new Set(topo.map((i) => i.id)), liderId: lider.id, desempate };
}

/** Selo do destaque: a líder explica o desempate; as outras empatadas dizem que empataram. */
export function seloDestaque(id: string, mv: MaisVotadas): string {
  if (!mv.desempate) return "Mais votada";
  if (id !== mv.liderId) return "Empate no saldo";
  return mv.desempate === "curtidas"
    ? "Mais votada · empate no saldo, venceu por ter mais curtidas"
    : "Mais votada · empate total, vale a sugerida primeiro";
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function passaNoFiltro(item: ItemVitrineBase, f: FiltrosVitrine): boolean {
  if (f.busca.trim() && !semAcento(item.nome).includes(semAcento(f.busca.trim()))) return false;
  if (f.precoMaxCentavos != null && item.precoCentavos > f.precoMaxCentavos) return false;
  if (f.capacidadeMin != null && (item.capacidade ?? 0) < f.capacidadeMin) return false;
  if (f.reacao === "curti" && item.minha !== 1) return false;
  if (f.reacao === "sem_voto" && item.minha !== null) return false;
  if (f.soComFotos && !item.temFotos) return false;
  return true;
}

export function filtrosAtivos(f: FiltrosVitrine): number {
  return [
    f.busca.trim() !== "",
    f.precoMaxCentavos != null,
    f.capacidadeMin != null,
    f.reacao !== "todas",
    f.soComFotos,
  ].filter(Boolean).length;
}

function comparar(ordem: OrdemVitrine) {
  return (a: ItemVitrineBase, b: ItemVitrineBase): number => {
    switch (ordem) {
      case "menor_preco":
        return a.precoCentavos - b.precoCentavos || a.posicao - b.posicao;
      case "maior_preco":
        return b.precoCentavos - a.precoCentavos || a.posicao - b.posicao;
      case "mais_novas":
        return b.criadaEm.localeCompare(a.criadaEm);
      case "mais_perto":
        return (
          (a.segundosDoEncontro ?? Number.POSITIVE_INFINITY) - (b.segundosDoEncontro ?? Number.POSITIVE_INFINITY) ||
          a.posicao - b.posicao
        );
      default:
        return a.posicao - b.posicao;
    }
  };
}

/**
 * Monta a vitrine: as mais votadas sempre em primeiro (mesmo fora do filtro), depois as demais
 * filtradas e ordenadas.
 */
export function montarVitrine<T extends ItemVitrineBase>(
  itens: T[],
  filtros: FiltrosVitrine,
  ordem: OrdemVitrine,
): { destaques: T[]; demais: T[]; escondidas: number } {
  const topo = maisVotadas(itens).ids;
  const destaques = itens.filter((i) => topo.has(i.id)).sort((a, b) => a.posicao - b.posicao);
  const resto = itens.filter((i) => !topo.has(i.id));
  // Indisponíveis sempre depois das disponíveis, qualquer que seja a ordem.
  const demais = resto
    .filter((i) => passaNoFiltro(i, filtros))
    .sort((a, b) => Number(!!a.indisponivel) - Number(!!b.indisponivel) || comparar(ordem)(a, b));
  return { destaques, demais, escondidas: resto.length - demais.length };
}

/** Texto da estalagem na lista "Para" das rotas, com a marcação de definida, mais votada ou posição. */
export function rotuloEstalagemNaRota(e: {
  nome: string;
  definida: boolean;
  maisCurtida: boolean;
  empate: boolean;
  curtidas: number;
  posicao: number;
}): string {
  const curtidas = e.curtidas > 0 ? ` (${e.curtidas} ${e.curtidas === 1 ? "curtida" : "curtidas"})` : "";
  if (e.definida) return `✅ Estalagem definida: ${e.nome}`;
  if (e.maisCurtida) return `⭐ Mais votada${e.empate ? " (empate)" : ""}: ${e.nome}${curtidas}`;
  return `Estalagem ${e.posicao}º: ${e.nome}${curtidas}`;
}
