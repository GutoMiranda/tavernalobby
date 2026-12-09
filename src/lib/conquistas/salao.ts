import {
  CATEGORIAS,
  CONQUISTAS,
  type CategoriaConquista,
  type ChaveProgresso,
  type Conquista,
  type NivelConquista,
} from "./catalogo";

export type Desbloqueio = { achievement_id: string; unlocked_at: string; retroativa?: boolean; seen_at?: string | null };

export type EstadoConquista = Conquista & {
  estado: "ganha" | "bloqueada" | "oculta";
  ganhaEm: string | null;
  progresso: { atual: number; alvo: number; pct: number } | null;
};

export type Salao = {
  total: number;
  feitas: number;
  pct: number;
  porNivel: Record<NivelConquista, { feitas: number; total: number }>;
  secoes: { id: CategoriaConquista; nome: string; comum: string; feitas: number; itens: EstadoConquista[] }[];
  /** A bloqueada com meta mais perto de sair (para "Mais perto agora"). */
  maisPerto: EstadoConquista | null;
  /** As últimas ganhas, da mais nova para a mais antiga. */
  recentes: EstadoConquista[];
};

/** Junta o catálogo com o que a pessoa já ganhou e o progresso das metas. */
export function montarSalao(
  desbloqueios: Desbloqueio[],
  progresso: Partial<Record<ChaveProgresso, number>>,
  catalogo: Conquista[] = CONQUISTAS,
): Salao {
  const ganhas = new Map(desbloqueios.map((d) => [d.achievement_id, d.unlocked_at]));
  const estados: EstadoConquista[] = catalogo.map((c) => {
    const ganhaEm = ganhas.get(c.id) ?? null;
    const atual = c.meta ? Math.min(progresso[c.meta.chave] ?? 0, c.meta.alvo) : 0;
    return {
      ...c,
      estado: ganhaEm ? "ganha" : c.secreta ? "oculta" : "bloqueada",
      ganhaEm,
      progresso:
        !ganhaEm && c.meta ? { atual, alvo: c.meta.alvo, pct: Math.floor((atual / c.meta.alvo) * 100) } : null,
    };
  });
  const porNivel = { bronze: zero(), prata: zero(), ouro: zero(), lendaria: zero() };
  for (const e of estados) {
    porNivel[e.nivel].total += 1;
    if (e.estado === "ganha") porNivel[e.nivel].feitas += 1;
  }
  const feitas = estados.filter((e) => e.estado === "ganha").length;
  const maisPerto =
    estados
      .filter((e) => e.progresso && e.progresso.atual > 0)
      .sort((a, b) => b.progresso!.pct - a.progresso!.pct || a.progresso!.alvo - b.progresso!.alvo)[0] ?? null;
  return {
    total: estados.length,
    feitas,
    pct: estados.length ? Math.floor((feitas / estados.length) * 100) : 0,
    porNivel,
    secoes: CATEGORIAS.map((cat) => {
      const itens = estados.filter((e) => e.categoria === cat.id);
      return { ...cat, feitas: itens.filter((e) => e.estado === "ganha").length, itens };
    }).filter((s) => s.itens.length > 0),
    maisPerto,
    recentes: estados
      .filter((e) => e.ganhaEm)
      .sort((a, b) => b.ganhaEm!.localeCompare(a.ganhaEm!) || a.nome.localeCompare(b.nome)),
  };
}

function zero() {
  return { feitas: 0, total: 0 };
}

export type Aviso =
  | { tipo: "conquista"; conquista: Conquista; numero: number }
  | { tipo: "resumo"; quantidade: number };

/**
 * Como mostrar o que ainda não foi visto: uma a uma (até 3 de uma vez) e, se for o lote das antigas
 * (dadas quando as conquistas chegaram ao site) ou muitas juntas, um aviso só.
 */
export function avisosParaMostrar(
  novas: Desbloqueio[],
  totalGanhas: number,
  catalogo: Conquista[] = CONQUISTAS,
): { avisos: Aviso[]; sobra: number } {
  const porId = new Map(catalogo.map((c) => [c.id, c]));
  const validas = novas.filter((n) => porId.has(n.achievement_id));
  const retroativas = validas.filter((n) => n.retroativa);
  const recentes = validas
    .filter((n) => !n.retroativa)
    .sort((a, b) => a.unlocked_at.localeCompare(b.unlocked_at));
  const avisos: Aviso[] = [];
  if (retroativas.length > 0) avisos.push({ tipo: "resumo", quantidade: retroativas.length });
  const antes = totalGanhas - recentes.length;
  recentes.forEach((n, i) => avisos.push({ tipo: "conquista", conquista: porId.get(n.achievement_id)!, numero: antes + i + 1 }));
  return { avisos: avisos.slice(0, 3), sobra: Math.max(0, avisos.length - 3) };
}
