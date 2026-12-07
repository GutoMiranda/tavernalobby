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

export const BLOCOS_EFEITOS = {
  navegacao: "Navegação",
  cards: "Cards",
  interacoes: "Microinterações",
  uso: "Uso",
} as const;

export const EFEITOS = {
  abas: {
    bloco: "navegacao",
    nome: "Abas congeladas ao rolar",
    descricao: "Ao descer a tela, as abas da aventura viram uma faixa fina presa no topo.",
    variacoes: {
      faixa: "Faixa com ícone e nome",
      icones: "Faixa só com ícones (mais fina)",
      desligado: "Desligado",
    },
  },
  topo: {
    bloco: "navegacao",
    nome: "Voltar ao topo",
    descricao: "Botão no canto que aparece depois de rolar a tela e leva de volta ao topo.",
    variacoes: {
      vela: "Vela acesa",
      simples: "Seta simples",
      desligado: "Desligado",
    },
  },
  transicao: {
    bloco: "navegacao",
    nome: "Transição entre abas",
    descricao: "Como o conteúdo entra ao trocar de aba na aventura.",
    variacoes: {
      deslizar: "Desliza de lado, como virar a página",
      desvanecer: "Aparece suave",
      desligado: "Desligado",
    },
  },
  entrada: {
    bloco: "cards",
    nome: "Cards entrando na tela",
    descricao: "Como os cards aparecem quando a tela abre.",
    variacoes: {
      cascata: "Em cascata, subindo (um depois do outro)",
      lado: "Em cascata, vindo do lado",
      suave: "Todos juntos, suave",
      desligado: "Desligado",
    },
  },
  brilho: {
    bloco: "cards",
    nome: "Brilho de vela nos cards",
    descricao: "O que acontece ao passar o mouse ou tocar num card.",
    variacoes: {
      vela: "Sobe, a moldura brilha e um reflexo passa",
      brasa: "Moldura pulsando como brasa",
      leve: "Só a moldura brilha",
      desligado: "Desligado",
    },
  },
  recolher: {
    bloco: "cards",
    nome: "Recolher cards com lacre",
    descricao: "Um lacre de cera na borda de cada card abre e fecha o conteúdo; o aparelho lembra o que ficou fechado.",
    variacoes: {
      lacre: "Lacre de cera",
      desligado: "Desligado",
    },
  },
  numeros: {
    bloco: "cards",
    nome: "Números contando",
    descricao: "Valores em R$ e porcentagens de destaque sobem contando até o valor exato.",
    variacoes: {
      contando: "Contando (cerca de 1 segundo)",
      rapido: "Contando rápido (meio segundo)",
      desligado: "Desligado (mostra direto)",
    },
  },
  botoes: {
    bloco: "interacoes",
    nome: "Resposta dos botões",
    descricao: "O botão afunda ao apertar e, ao salvar, aparece uma confirmação.",
    variacoes: {
      selo: 'Afunda e mostra o selo de cera "Feito!"',
      faiscas: "Afunda e solta faíscas douradas",
      leve: "Só afunda",
      desligado: "Desligado",
    },
  },
  reacao: {
    bloco: "interacoes",
    nome: "Curtir e votar",
    descricao: "Efeito ao curtir ou descurtir datas e estalagens.",
    variacoes: {
      brinde: "Caneca brindando e o botão pula",
      pulso: "Só o botão pula",
      desligado: "Desligado",
    },
  },
  carregando: {
    bloco: "interacoes",
    nome: "Tela de carregamento",
    descricao: "O que aparece enquanto uma aba carrega.",
    variacoes: {
      ambos: "Dado com frase e cartas de pergaminho em branco",
      dado: "Só o dado com frase",
      esqueleto: "Só as cartas de pergaminho em branco",
    },
  },
  vibracao: {
    bloco: "interacoes",
    nome: "Vibração no celular",
    descricao: "Vibração curta ao salvar, curtir ou votar (celulares Android; o iPhone não permite).",
    variacoes: {
      curta: "Vibração curta",
      desligado: "Desligado",
    },
  },
  trilha: {
    bloco: "uso",
    nome: "Trilha de fases da aventura",
    descricao: "No topo da aventura, as fases (datas, estalagem, presença, preparativos) com a atual brilhando.",
    variacoes: {
      completa: "Com ícone e nome de cada fase",
      simples: "Só os marcos, sem nomes",
      desligado: "Desligado",
    },
  },
  acao: {
    bloco: "uso",
    nome: "Botão flutuante de ação",
    descricao: "Botão no canto com a ação principal da aba (Depositar, + Item, Sugerir estalagem, Confirmar presença).",
    variacoes: {
      flutuante: "Ligado",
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
  topo: "vela",
  transicao: "deslizar",
  entrada: "cascata",
  brilho: "vela",
  recolher: "lacre",
  numeros: "contando",
  botoes: "selo",
  reacao: "brinde",
  carregando: "ambos",
  vibracao: "curta",
  trilha: "completa",
  acao: "flutuante",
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

/** Vibração curta (efeito "vibracao"); não faz nada onde o aparelho não vibra. */
export function vibrar(): void {
  if (efeitoAtivo("vibracao") !== "curta" || typeof navigator === "undefined") return;
  try {
    navigator.vibrate?.(25);
  } catch {
    // Alguns navegadores recusam vibrar sem toque recente; tudo bem.
  }
}
