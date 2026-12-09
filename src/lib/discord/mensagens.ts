/** Mensagens festivas de cada aviso no Discord (puras; o envio fica em `enviar.ts`). */
import { custoPorAdulto } from "../aventura";
import { limparLink } from "../anuncio-link";
import { formatarCentavos, formatarPeriodo } from "../format";
import {
  barraDeProgresso,
  COR,
  type Embed,
  listaDeNomes,
  mensagem,
  type MensagemDiscord,
  plural,
  porcentagem,
  textoSeguroDiscord as seguro,
} from "./formato";

/** Escolhe um item da lista pelo sorteio (0 a 1); nos testes o sorteio é fixo. */
export function sortear<T>(lista: readonly T[], sorteio: number): T {
  return lista[Math.min(lista.length - 1, Math.floor(Math.max(0, sorteio) * lista.length))];
}

export type Bau = {
  /** Entradas confirmadas menos estornos (o "Arrecadado" da tela do Baú). */
  arrecadadoCentavos: number;
  /** Arrecadado menos saídas (o que está no baú agora). */
  saldoCentavos: number;
  metaCentavos: number;
  /** Meta vazia no Salão = soma dos custos. */
  metaPelaSomaDosCustos: boolean;
};

/** Linhas do baú: arrecadado, meta, falta e barra (mesmas contas da tela do Baú). */
export function camposDoBau(b: Bau): Embed["fields"] {
  const falta = Math.max(0, b.metaCentavos - b.arrecadadoCentavos);
  const campos = [
    { name: "💰 Arrecadado", value: formatarCentavos(b.arrecadadoCentavos), inline: true },
    {
      name: "🎯 Meta",
      value:
        b.metaCentavos > 0
          ? `${formatarCentavos(b.metaCentavos)}${b.metaPelaSomaDosCustos ? " (soma dos custos)" : ""}`
          : "ainda sem meta",
      inline: true,
    },
    { name: "⏳ Falta", value: b.metaCentavos > 0 ? formatarCentavos(falta) : "-", inline: true },
  ];
  if (b.saldoCentavos !== b.arrecadadoCentavos)
    campos.push({
      name: "🧾 Saldo no baú (depois das saídas)",
      value: formatarCentavos(b.saldoCentavos),
      inline: false,
    });
  if (b.metaCentavos > 0)
    campos.push({
      name: "Progresso",
      value: `${barraDeProgresso(b.arrecadadoCentavos, b.metaCentavos)} **${porcentagem(b.arrecadadoCentavos, b.metaCentavos)}**`,
      inline: false,
    });
  return campos;
}

const link = (site: string, caminho: string) => `${site}${caminho}`;

// ------------------------------------------------------------------ avisos na hora

/** Conquista lendária desbloqueada: a party inteira precisa saber. Secreta mostra só a dica. */
export function msgConquistaLendaria(
  site: string,
  c: { pessoa: string; conquista: string; frase: string; como: string; secreta: boolean; lendarias: number },
  sorteio = Math.random(),
): MensagemDiscord {
  const grito = sortear(
    [
      "Toquem os sinos! Acordem o bardo! Isso não acontece todo dia.",
      "Os bardos vão cantar isso por gerações. Desafinados, mas vão.",
      "O Mestre conferiu os dados duas vezes. É verdade mesmo.",
      "Ergam as canecas: temos uma lenda entre nós!",
    ],
    sorteio,
  );
  return mensagem(site, "⚜️ **CONQUISTA LENDÁRIA!** ⚜️", [
    {
      title: `👑 ${seguro(c.pessoa)} conquistou "${seguro(c.conquista)}"`,
      url: link(site, "/conquistas"),
      description: `*"${seguro(c.frase, 300)}"*\n\n${grito}`,
      color: COR.ametista,
      fields: [
        { name: c.secreta ? "🔮 Conquista secreta" : "🏆 Como conseguiu", value: seguro(c.como, 300) },
        {
          name: "⚜️ Lendárias dessa pessoa",
          value: plural(c.lendarias, "lendária", "lendárias"),
          inline: true,
        },
      ],
    },
  ]);
}

export function msgMembroAprovado(site: string, nome: string, sorteio = Math.random()): MensagemDiscord {
  const frase = sortear(
    [
      "Puxem mais uma cadeira perto da lareira!",
      "O bardo já está compondo uma canção sobre essa chegada.",
      "Mais uma caneca na mesa, taverneiro!",
      "A party ficou mais forte. +1 de Carisma para todos!",
    ],
    sorteio,
  );
  return mensagem(site, "🎊 **A PARTY CRESCEU!** 🎊", [
    { title: `🛡️ ${seguro(nome)} agora faz parte da Taverna!`, description: frase, color: COR.esmeralda },
  ]);
}

export function msgNovaAventura(
  site: string,
  a: { id: string; nome: string; regiao: string | null; datas: number },
): MensagemDiscord {
  return mensagem(site, "📜 **NOVA MISSÃO NO QUADRO!** 📜", [
    {
      title: `🗺️ ${seguro(a.nome)}`,
      url: link(site, `/aventuras/${a.id}`),
      description: `Aventureiros, preparem as mochilas! ${a.datas > 0 ? `Já tem ${plural(a.datas, "data candidata", "datas candidatas")} esperando o seu voto.` : "Logo chegam as datas para votar."}`,
      color: COR.safira,
      fields: a.regiao ? [{ name: "📍 Região", value: seguro(a.regiao) }] : [],
    },
  ]);
}

export function msgDeposito(
  site: string,
  d: { eventoId: string; aventura: string; nucleo: string; valorCentavos: number; bau: Bau },
  sorteio = Math.random(),
): MensagemDiscord {
  const frase = sortear(
    [
      "Plim plim plim! As moedas caíram no baú. 🪙🪙🪙",
      "O Guardião do Baú conferiu e guardou o loot!",
      "Mais ouro para a aventura! O dragão que se cuide.",
      "Tilintar de moedas ecoa pela taverna!",
    ],
    sorteio,
  );
  return mensagem(site, "💰🪙 **MOEDAS NO BAÚ!** 🪙💰", [
    {
      title: `${seguro(d.nucleo)} guardou ${formatarCentavos(d.valorCentavos)}`,
      url: link(site, `/aventuras/${d.eventoId}/bau`),
      description: `${frase}\nBaú de **${seguro(d.aventura)}**`,
      color: COR.ouro,
      fields: camposDoBau(d.bau),
    },
  ]);
}

export function msgMetaBatida(site: string, d: { eventoId: string; aventura: string; bau: Bau }): MensagemDiscord {
  return mensagem(site, "🏆🎉🎉 **META BATIDA!** 🎉🎉🏆", [
    {
      title: `O baú de ${seguro(d.aventura)} está cheio!`,
      url: link(site, `/aventuras/${d.eventoId}/bau`),
      description: "A party juntou todo o ouro da meta. Rodada de hidromel por conta da casa! 🍻",
      color: COR.ouro,
      fields: camposDoBau(d.bau),
    },
  ]);
}

/**
 * Preço por adulto sempre pelos adultos JÁ CONFIRMADOS (decisão 127): dividir por todo o grupo
 * daria um valor que ainda não é real. Sem confirmados, diz isso em vez de inventar um número.
 */
export function campoPorAdultoConfirmado(precoCentavos: number, adultosConfirmados: number) {
  const valor = custoPorAdulto(precoCentavos, adultosConfirmados);
  return {
    name: "👤 Por adulto confirmado",
    value:
      valor == null
        ? "ninguém confirmou presença ainda"
        : `${formatarCentavos(valor)} (÷ ${plural(adultosConfirmados, "adulto confirmado", "adultos confirmados")})`,
    inline: true,
  };
}

/** Link do anúncio curto: o texto é o nome da estalagem e o site; o endereço vai sem rastreio. */
export function campoAnuncio(nome: string, url: string) {
  const limpo = limparLink(url);
  let site = "";
  try {
    site = new URL(limpo).hostname.replace(/^(www|m)\./, "");
  } catch {
    return { name: "🔗 Anúncio", value: seguro(limpo, 500), inline: false };
  }
  const texto = seguro(nome, 80).replace(/[()]/g, "");
  return {
    name: "🔗 Anúncio",
    value: `[${texto} · ${site}](${limpo.slice(0, 900).replace(/\(/g, "%28").replace(/\)/g, "%29")})`,
    inline: false,
  };
}

export function msgNovaEstalagem(
  site: string,
  e: {
    eventoId: string;
    aventura: string;
    nome: string;
    precoCentavos: number;
    capacidade: number | null;
    quem: string;
    url: string | null;
    adultosConfirmados: number;
  },
): MensagemDiscord {
  const campos = [
    { name: "💵 Preço total", value: formatarCentavos(e.precoCentavos), inline: true },
    campoPorAdultoConfirmado(e.precoCentavos, e.adultosConfirmados),
    ...(e.capacidade ? [{ name: "🛏️ Cabem", value: plural(e.capacidade, "pessoa", "pessoas"), inline: true }] : []),
    ...(e.url ? [campoAnuncio(e.nome, e.url)] : []),
  ];
  return mensagem(site, "🏰 **NOVA ESTALAGEM NO MAPA!** 🏰", [
    {
      title: `${seguro(e.nome)}`,
      url: link(site, `/aventuras/${e.eventoId}/estalagens`),
      description: `${seguro(e.quem)} encontrou uma hospedagem para **${seguro(e.aventura)}**. Corram para curtir (ou torcer o nariz)!`,
      color: COR.brasa,
      fields: campos,
    },
  ]);
}

export function msgEstalagemDefinida(
  site: string,
  e: {
    eventoId: string;
    aventura: string;
    nome: string;
    precoCentavos: number;
    adultosConfirmados: number;
    url: string | null;
  },
): MensagemDiscord {
  return mensagem(site, "🛏️✨ **ESTALAGEM DEFINIDA!** ✨🛏️", [
    {
      title: `${seguro(e.aventura)} vai ser na ${seguro(e.nome)}!`,
      url: link(site, `/aventuras/${e.eventoId}/presenca`),
      description: "As camas estão reservadas no pergaminho. Agora é confirmar a presença!",
      color: COR.ametista,
      fields: [
        { name: "💵 Preço total", value: formatarCentavos(e.precoCentavos), inline: true },
        campoPorAdultoConfirmado(e.precoCentavos, e.adultosConfirmados),
        ...(e.url ? [campoAnuncio(e.nome, e.url)] : []),
      ],
    },
  ]);
}

export function msgDisponibilidadeEstalagem(
  site: string,
  e: { eventoId: string; aventura: string; nome: string; disponivel: boolean; quem: string; url: string | null },
): MensagemDiscord {
  return mensagem(site, e.disponivel ? "🔔 **ESTALAGEM VOLTOU A SER OPÇÃO!** 🔔" : "🚫 **ESTALAGEM INDISPONÍVEL** 🚫", [
    {
      title: seguro(e.nome),
      url: link(site, `/aventuras/${e.eventoId}/estalagens`),
      description: e.disponivel
        ? `Boa notícia para **${seguro(e.aventura)}**: as datas abriram de novo. As curtidas dela voltaram a contar.`
        : `As datas de **${seguro(e.aventura)}** não estão mais disponíveis nesse anúncio. Enquanto isso, as curtidas dela não contam.`,
      color: e.disponivel ? COR.esmeralda : COR.brasa,
      fields: [
        { name: "🧙 Marcado por", value: seguro(e.quem), inline: true },
        ...(e.url ? [campoAnuncio(e.nome, e.url)] : []),
      ],
    },
  ]);
}

export function msgDataDefinida(
  site: string,
  d: { eventoId: string; aventura: string; inicio: string; fim: string; diasFaltam: number | null },
): MensagemDiscord {
  const contagem =
    d.diasFaltam == null || d.diasFaltam < 0
      ? ""
      : d.diasFaltam === 0
        ? " É HOJE!"
        : d.diasFaltam === 1
          ? " É amanhã!"
          : ` Faltam **${d.diasFaltam} dias**!`;
  return mensagem(site, "📅🔥 **DATA DEFINIDA!** 🔥📅", [
    {
      title: `${seguro(d.aventura)}: ${formatarPeriodo(d.inicio, d.fim)}`,
      url: link(site, `/aventuras/${d.eventoId}`),
      description: `Marquem no calendário, afiem as espadas!${contagem}`,
      color: COR.rubi,
    },
  ]);
}

export function msgPrimeiroVoto(
  site: string,
  v: {
    eventoId: string;
    aventura: string;
    tipo: "datas" | "estalagens";
    quem: string;
    faltam: string[];
  },
): MensagemDiscord {
  const oQue = v.tipo === "datas" ? "nas datas" : "nas estalagens";
  const faltam =
    v.faltam.length === 0
      ? "🎉 **Todo mundo já votou!**"
      : `Ainda falta${v.faltam.length === 1 ? "" : "m"} votar: ${listaDeNomes(v.faltam)}`;
  return mensagem(site, undefined, [
    {
      title: `🗳️ ${seguro(v.quem)} votou ${oQue} de ${seguro(v.aventura)}!`,
      url: link(site, `/aventuras/${v.eventoId}/${v.tipo}`),
      description: faltam,
      color: COR.safira,
    },
  ]);
}

export function msgPresenca(
  site: string,
  p: { eventoId: string; aventura: string; vao: string[]; naoVao: string[]; confirmados: number },
): MensagemDiscord {
  const linhas = [
    ...(p.vao.length ? [`✅ **${p.vao.length > 1 ? "Vão" : "Vai"}:** ${listaDeNomes(p.vao)}`] : []),
    ...(p.naoVao.length ? [`😢 **${p.naoVao.length > 1 ? "Não vão" : "Não vai"}:** ${listaDeNomes(p.naoVao)}`] : []),
    "",
    `👥 Confirmados até agora: **${p.confirmados}**`,
  ];
  return mensagem(site, p.vao.length ? "🎺 **PRESENÇA CONFIRMADA!** 🎺" : undefined, [
    {
      title: `Presença em ${seguro(p.aventura)}`,
      url: link(site, `/aventuras/${p.eventoId}/presenca`),
      description: linhas.join("\n"),
      color: p.vao.length ? COR.esmeralda : COR.rubi,
    },
  ]);
}

export function msgTeste(site: string): MensagemDiscord {
  return mensagem(site, "🔔 **Teste do Taverneiro**", [
    {
      title: "Os corvos mensageiros estão funcionando!",
      url: site,
      description: "Se você está lendo isto, os avisos da Taverna O Lobby chegam neste canal. 🍺",
      color: COR.esmeralda,
    },
  ]);
}
