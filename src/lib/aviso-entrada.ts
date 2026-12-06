/**
 * Aviso fora do site quando alguém pede para entrar na taverna (e-mail e Discord).
 * Aqui só as regras puras; o envio fica em `aviso-entrada-envio.ts`.
 */

export type PedidoEntrada = { nome: string; email: string | null; quando: Date };

/** Avisa só no primeiro login de quem ficou aguardando, e não para quem veio assumir um perfil da família. */
export function deveAvisarPedido(p: { status: string | null | undefined; jaAvisado: boolean; destino: string }): boolean {
  if (p.status !== "pending" || p.jaAvisado) return false;
  return !p.destino.startsWith("/familia/aceitar/");
}

/** Lista de e-mails separada por vírgula, ponto e vírgula ou espaço; sem repetidos nem inválidos. */
export function listaDeEmails(texto: string | null | undefined): string[] {
  const vistos = new Set<string>();
  for (const parte of (texto ?? "").split(/[\s,;]+/)) {
    const e = parte.trim().toLowerCase();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) vistos.add(e);
  }
  return [...vistos];
}

/** Só aceita webhooks do próprio Discord, em https. */
export function webhookDiscordValido(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url.trim());
    return (
      u.protocol === "https:" &&
      ["discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com"].includes(u.hostname) &&
      u.pathname.startsWith("/api/webhooks/")
    );
  } catch {
    return false;
  }
}

/** Data e hora em São Paulo, dd/mm/aaaa hh:mm. */
export function dataHoraSaoPaulo(d: Date): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return `${v("day")}/${v("month")}/${v("year")} ${v("hour")}:${v("minute")}`;
}

/** Tira a formatação do Discord (negrito, links, menções) de textos que vêm do usuário. */
export function textoSeguroDiscord(texto: string): string {
  return texto
    .replace(/[\\*_~`|>#\[\]()]/g, (c) => `\\${c}`)
    .replace(/@/g, "@​")
    .slice(0, 200);
}

export function emailDoPedido(p: PedidoEntrada, site: string): { assunto: string; texto: string } {
  return {
    assunto: `Novo pedido de entrada na Taverna: ${p.nome}`,
    texto: [
      `${p.nome} pediu para entrar na Taverna O Lobby.`,
      "",
      `Nome: ${p.nome}`,
      `E-mail: ${p.email ?? "-"}`,
      `Quando: ${dataHoraSaoPaulo(p.quando)}`,
      "",
      "Para aprovar ou recusar, abra o Salão do Mestre (Membros):",
      `${site}/mestre/membros`,
    ].join("\n"),
  };
}

/** Frases de chegada; `{nome}` vira o nome de quem pediu. */
export const FRASES_CHEGADA = [
  "As portas da taverna rangem... **{nome}** está na soleira, de capa molhada e olhar esperançoso!",
  "Um forasteiro se aproxima! **{nome}** bate três vezes na porta e pede um lugar perto da lareira.",
  "O sino da porta tocou! **{nome}** quer se juntar à party.",
  "Os bardos já afinam o alaúde: **{nome}** chegou pedindo para entrar!",
  "Rolem os dados! **{nome}** tirou 20 natural em Persuasão e pede passagem.",
  "Um corvo trouxe a carta: **{nome}** deseja um assento à mesa redonda.",
  "Canecas ao alto! **{nome}** atravessou o reino para chegar à Taverna O Lobby.",
  "Alerta de nova aventura: **{nome}** está esperando o Mestre abrir a porta!",
];

const CORES_FESTA = [0xf2b134, 0xe8743b, 0xc0392b, 0x8e44ad, 0x2e86c1, 0x27ae60];

/**
 * Corpo do webhook, no clima da taverna. `sorteio` (0 a 1) escolhe frase e cor; nos testes é fixo.
 * `allowed_mentions` vazio: nada no texto consegue marcar @everyone ou alguém.
 */
export function mensagemDiscordDoPedido(p: PedidoEntrada, site: string, sorteio = Math.random()) {
  const nome = textoSeguroDiscord(p.nome) || "Um viajante misterioso";
  const indice = (n: number) => Math.min(n - 1, Math.floor(Math.max(0, sorteio) * n));
  const frase = FRASES_CHEGADA[indice(FRASES_CHEGADA.length)].replace("{nome}", nome);
  const link = `${site}/mestre/membros`;
  const icone = site.startsWith("https://") ? `${site}/icons/icon-192.png` : undefined;
  return {
    username: "Taverneiro do Lobby",
    ...(icone ? { avatar_url: icone } : {}),
    content: "🎉🍺 **TEMOS VISITA NA TAVERNA!** 🍺🎉",
    embeds: [
      {
        author: { name: "🛡️ Pedido de entrada · Taverna O Lobby", url: link, ...(icone ? { icon_url: icone } : {}) },
        title: `⚔️ ${nome} quer entrar na party!`,
        url: link,
        description: `${frase}\n\n🎲 **Mestre, a decisão é sua:** [abrir o Salão do Mestre e aprovar](${link})`,
        color: CORES_FESTA[indice(CORES_FESTA.length)],
        ...(icone ? { thumbnail: { url: icone } } : {}),
        fields: [
          { name: "🧙 Aventureiro", value: nome, inline: true },
          { name: "📜 E-mail", value: p.email ? textoSeguroDiscord(p.email) : "-", inline: true },
          { name: "🕯️ Chegou em", value: `${dataHoraSaoPaulo(p.quando)} (Brasília)`, inline: false },
        ],
        footer: { text: "🍻 Que os dados rolem a favor! · Taverna O Lobby" },
        timestamp: p.quando.toISOString(),
      },
    ],
    allowed_mentions: { parse: [] as string[] },
  };
}
