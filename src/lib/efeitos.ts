/**
 * Efeitos visuais com liga/desliga (pedido do dono em 07/12/2026, decisão 121).
 *
 * Cada efeito tem variações. O PADRÃO de todo o site fica aqui em EFEITOS_PADRAO:
 * trocar uma variação para todos = mudar uma linha deste objeto e publicar.
 * No Salão do Mestre → Efeitos dá para testar outra variação só no próprio aparelho
 * (fica no localStorage) antes de mudar o padrão.
 *
 * As escolhas viram atributos `data-efeito-*` no <html>; o CSS e os componentes leem de lá.
 */

export const EFEITOS = {
  abas: {
    nome: "Abas congeladas ao rolar",
    descricao: "Ao descer a tela, as abas da aventura viram uma faixa fina presa no topo.",
    variacoes: {
      faixa: "Faixa com ícone e nome",
      icones: "Faixa só com ícones (mais fina)",
      desligado: "Desligado",
    },
  },
  entrada: {
    nome: "Cards entrando na tela",
    descricao: "Como os cards aparecem quando a tela abre.",
    variacoes: {
      cascata: "Em cascata (um depois do outro)",
      suave: "Todos juntos, suave",
      desligado: "Desligado",
    },
  },
  brilho: {
    nome: "Brilho de vela nos cards",
    descricao: "O que acontece ao passar o mouse ou tocar num card.",
    variacoes: {
      vela: "Sobe, a moldura brilha e um reflexo passa",
      leve: "Só a moldura brilha",
      desligado: "Desligado",
    },
  },
  numeros: {
    nome: "Números contando",
    descricao: "Valores em R$ e porcentagens de destaque sobem contando até o valor exato.",
    variacoes: {
      contando: "Contando (cerca de 1 segundo)",
      desligado: "Desligado (mostra direto)",
    },
  },
  botoes: {
    nome: "Resposta dos botões",
    descricao: 'O botão afunda ao apertar e, ao salvar, aparece um selo de cera "Feito!".',
    variacoes: {
      selo: 'Afunda e mostra o selo "Feito!"',
      leve: "Só afunda",
      desligado: "Desligado",
    },
  },
} as const;

export type NomeEfeito = keyof typeof EFEITOS;
export type VariacaoDe<N extends NomeEfeito> = keyof (typeof EFEITOS)[N]["variacoes"];
export type ConfigEfeitos = { [N in NomeEfeito]: VariacaoDe<N> };

/** Padrão para todo o site. Para desligar um efeito de todos: troque por "desligado". */
export const EFEITOS_PADRAO: ConfigEfeitos = {
  abas: "faixa",
  entrada: "cascata",
  brilho: "vela",
  numeros: "contando",
  botoes: "selo",
};

export const CHAVE_EFEITOS = "taverna:efeitos";
export const NOMES_EFEITOS = Object.keys(EFEITOS) as NomeEfeito[];

function variacaoValida(nome: NomeEfeito, valor: unknown): boolean {
  return typeof valor === "string" && Object.hasOwn(EFEITOS[nome].variacoes, valor);
}

/** Junta o padrão com o que o aparelho guardou, ignorando chaves e valores desconhecidos. */
export function lerEfeitos(guardado: string | null | undefined, padrao: ConfigEfeitos = EFEITOS_PADRAO): ConfigEfeitos {
  const config = { ...padrao };
  if (!guardado) return config;
  let dados: unknown;
  try {
    dados = JSON.parse(guardado);
  } catch {
    return config;
  }
  if (!dados || typeof dados !== "object") return config;
  for (const nome of NOMES_EFEITOS) {
    const valor = (dados as Record<string, unknown>)[nome];
    if (variacaoValida(nome, valor)) (config as Record<string, unknown>)[nome] = valor;
  }
  return config;
}

/** Atributos do <html> para uma configuração. */
export function atributosEfeitos(config: ConfigEfeitos): Record<`data-efeito-${string}`, string> {
  const attrs: Record<string, string> = {};
  for (const nome of NOMES_EFEITOS) attrs[`data-efeito-${nome}`] = String(config[nome]);
  return attrs as Record<`data-efeito-${string}`, string>;
}

/**
 * Script curto que roda antes da pintura: aplica a escolha guardada no aparelho
 * (sem piscar o padrão antes). Só aceita variações conhecidas.
 */
export const SCRIPT_EFEITOS = `(function(){try{var v=${JSON.stringify(
  Object.fromEntries(NOMES_EFEITOS.map((n) => [n, Object.keys(EFEITOS[n].variacoes)])),
)};var g=JSON.parse(localStorage.getItem(${JSON.stringify(CHAVE_EFEITOS)})||"{}");var h=document.documentElement;for(var k in v){if(typeof g[k]==="string"&&v[k].indexOf(g[k])>=0)h.setAttribute("data-efeito-"+k,g[k]);}}catch(e){}})();`;

/** Lê, no navegador, a variação em uso de um efeito (o <html> já tem a escolha do aparelho). */
export function efeitoAtivo<N extends NomeEfeito>(nome: N): VariacaoDe<N> {
  if (typeof document === "undefined") return EFEITOS_PADRAO[nome];
  const valor = document.documentElement.getAttribute(`data-efeito-${nome}`);
  return (variacaoValida(nome, valor) ? valor : EFEITOS_PADRAO[nome]) as VariacaoDe<N>;
}

/** Quem pediu ao aparelho para reduzir movimento não vê animações. */
export function movimentoReduzido(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
