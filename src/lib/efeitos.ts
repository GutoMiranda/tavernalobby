/**
 * Efeitos visuais do site (decisões 121 e 122; simplificados a pedido do dono em 07/12/2026:
 * só o efeito padrão, sem variações nem menu).
 *
 * Para desligar um efeito para todos (rollback rápido): troque o valor dele por "desligado"
 * aqui e publique. Cada efeito também está num commit próprio, que pode ser revertido.
 * Os valores viram atributos `data-efeito-*` no <html>; o CSS e os componentes leem de lá.
 * Nada roda para quem pediu "reduzir movimento" no aparelho.
 */
const LIGADOS = {
  /** Abas da aventura presas numa faixa no topo ao rolar. */
  abas: "faixa",
  /** Botão de vela para voltar ao topo. */
  topo: "vela",
  /** Conteúdo desliza ao trocar de aba. */
  transicao: "deslizar",
  /** Cards entram em cascata. */
  entrada: "cascata",
  /** Card sobe, moldura brilha e um reflexo passa no hover. */
  brilho: "vela",
  /** Lacre de cera para recolher cards (lembra no aparelho). */
  recolher: "lacre",
  /** Valores de destaque contam até o valor exato. */
  numeros: "contando",
  /** Botão afunda e selo "Feito!" ao salvar. */
  botoes: "selo",
  /** Caneca brindando ao curtir. */
  reacao: "brinde",
  /** Cartas de pergaminho em branco abaixo do dado ao carregar. */
  carregando: "ambos",
  /** Vibração curta no Android ao salvar, curtir e votar. */
  vibracao: "curta",
  /** Trilha de fases no topo da aventura. */
  trilha: "completa",
  /** Botão flutuante com a ação principal da aba. */
  acao: "flutuante",
} as const;

export type NomeEfeito = keyof typeof LIGADOS;
export type ConfigEfeitos = { [N in NomeEfeito]: (typeof LIGADOS)[N] | "desligado" };

/** O que está valendo para todos. */
export const EFEITOS_PADRAO: ConfigEfeitos = { ...LIGADOS };

export const NOMES_EFEITOS = Object.keys(LIGADOS) as NomeEfeito[];

/** Atributos do <html> para uma configuração. */
export function atributosEfeitos(config: ConfigEfeitos): Record<`data-efeito-${string}`, string> {
  const attrs: Record<string, string> = {};
  for (const nome of NOMES_EFEITOS) attrs[`data-efeito-${nome}`] = config[nome];
  return attrs as Record<`data-efeito-${string}`, string>;
}

/** Lê, no navegador, o valor em uso de um efeito. */
export function efeitoAtivo<N extends NomeEfeito>(nome: N): ConfigEfeitos[N] {
  if (typeof document === "undefined") return EFEITOS_PADRAO[nome];
  const valor = document.documentElement.getAttribute(`data-efeito-${nome}`);
  return (valor === LIGADOS[nome] || valor === "desligado" ? valor : EFEITOS_PADRAO[nome]) as ConfigEfeitos[N];
}

/** Quem pediu ao aparelho para reduzir movimento não vê animações. */
export function movimentoReduzido(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/** Vibração curta (efeito "vibracao"); não faz nada onde o aparelho não vibra. */
export function vibrar(): void {
  if (efeitoAtivo("vibracao") !== "curta" || typeof navigator === "undefined") return;
  try {
    navigator.vibrate?.(25);
  } catch {
    // Alguns navegadores recusam vibrar sem toque recente; tudo bem.
  }
}
