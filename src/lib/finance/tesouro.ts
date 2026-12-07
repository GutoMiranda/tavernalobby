/**
 * Regras puras dos efeitos do baú (fase 2 do rebranding): tamanho da pilha de ouro
 * e quando um depósito confirmado deve soltar a explosão de moedas.
 */

/** Linhas da pilha (a de baixo tem LINHAS moedas, a de cima 1): 8+7+…+1 = 36 moedas no máximo. */
export const LINHAS_DA_PILHA = 8;
export const MOEDAS_MAXIMAS = (LINHAS_DA_PILHA * (LINHAS_DA_PILHA + 1)) / 2;

/** Quantas moedas desenhar para um progresso da meta (0 a 100%). Qualquer depósito mostra ao menos 1. */
export function moedasDaPilha(progresso: number): number {
  if (!Number.isFinite(progresso) || progresso <= 0) return 0;
  const p = Math.min(100, progresso);
  return Math.max(1, Math.round((p / 100) * MOEDAS_MAXIMAS));
}

/** Posição (linha a partir de baixo, coluna) de cada moeda, enchendo de baixo para cima. */
export function posicoesDaPilha(quantidade: number): { linha: number; coluna: number }[] {
  const posicoes: { linha: number; coluna: number }[] = [];
  for (let linha = 0; linha < LINHAS_DA_PILHA && posicoes.length < quantidade; linha++) {
    const naLinha = LINHAS_DA_PILHA - linha;
    for (let coluna = 0; coluna < naLinha && posicoes.length < quantidade; coluna++) {
      posicoes.push({ linha, coluna });
    }
  }
  return posicoes;
}

export type LinhaDoBau = { id: string; kind: string; status: string; amount_cents: number };

/**
 * Um aviso do tempo real é um depósito recém-confirmado quando é uma entrada confirmada
 * que esta tela ainda não conhecia como confirmada (vale para Pix automático e para a conferência do Tesoureiro).
 */
export function ehDepositoNovo(
  linha: Partial<LinhaDoBau> | null | undefined,
  confirmados: ReadonlySet<string>,
): boolean {
  if (!linha?.id || linha.kind !== "entrada" || linha.status !== "confirmado") return false;
  return !confirmados.has(linha.id);
}

/** A meta foi alcançada agora (antes estava abaixo de 100% e passou a 100%). */
export function metaAlcancadaAgora(antes: number, agora: number): boolean {
  return antes < 100 && agora >= 100;
}

/** Nível máximo do baú desenhado (0 = fechado e vazio, 10 = transbordando com coroa). */
export const NIVEL_MAXIMO_DO_TESOURO = 10;

/**
 * Nível do baú desenhado no card da pilha, pelo progresso da meta (saldo já guardado ÷ meta):
 * vazio = 0 (fechado); qualquer valor guardado abre o baú (nível 1); depois sobe um nível a cada 10%.
 */
export function nivelDoTesouro(progresso: number): number {
  if (!Number.isFinite(progresso) || progresso <= 0) return 0;
  const p = Math.min(100, progresso);
  return Math.min(NIVEL_MAXIMO_DO_TESOURO, Math.max(1, Math.ceil(p / 10)));
}

/** Tamanho do baú (0,62 a 1): cresce junto com o progresso, então todo depósito aumenta um pouco o desenho. */
export function escalaDoTesouro(progresso: number): number {
  const p = Number.isFinite(progresso) ? Math.min(100, Math.max(0, progresso)) : 0;
  return 0.62 + (p / 100) * 0.38;
}

/**
 * Porcentagem da meta para mostrar, com 2 casas, cortada para baixo em centésimos exatos
 * (R$ 15,00 de R$ 9.096,25 = "0,16%"; 99,999% não vira 100%).
 */
export function porcentagemDaMeta(parte: number, total: number): string {
  if (total <= 0 || parte <= 0) return "0%";
  const centesimos = Math.floor((parte * 10_000) / total);
  const inteiro = Math.floor(centesimos / 100);
  const resto = centesimos % 100;
  const texto = resto === 0 ? String(inteiro) : `${inteiro},${String(resto).padStart(2, "0")}`;
  return `${texto.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}%`;
}

/**
 * Largura da barra da meta (0 a 100): proporcional e exata, mas qualquer valor acima de zero
 * aparece com pelo menos 2% (senão R$ 1 some no desenho) e só enche toda ao bater a meta.
 */
export function larguraDaBarra(parte: number, total: number): number {
  if (total <= 0 || parte <= 0) return 0;
  if (parte >= total) return 100;
  return Math.min(99.5, Math.max(2, (parte * 100) / total));
}
