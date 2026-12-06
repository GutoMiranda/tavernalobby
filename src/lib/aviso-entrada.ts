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

/** Corpo do webhook. `allowed_mentions` vazio: nada no texto consegue marcar @everyone ou alguém. */
export function mensagemDiscordDoPedido(p: PedidoEntrada, site: string) {
  return {
    username: "Taverna O Lobby",
    content: `🍺 **Novo pedido de entrada na Taverna:** ${textoSeguroDiscord(p.nome)}`,
    embeds: [
      {
        title: "Aprovar ou recusar no Salão do Mestre",
        url: `${site}/mestre/membros`,
        color: 0xd4a24c,
        fields: [
          { name: "Nome", value: textoSeguroDiscord(p.nome) || "-", inline: true },
          { name: "E-mail", value: p.email ? textoSeguroDiscord(p.email) : "-", inline: true },
          { name: "Quando", value: dataHoraSaoPaulo(p.quando), inline: false },
        ],
      },
    ],
    allowed_mentions: { parse: [] as string[] },
  };
}
