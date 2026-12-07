/** Peças comuns das mensagens do Discord (puras). */
import { limparLink } from "../anuncio-link";
import { formatarCentavos } from "../format";

export const COR = {
  ouro: 0xf2b134,
  brasa: 0xe8743b,
  rubi: 0xc0392b,
  ametista: 0x8e44ad,
  safira: 0x2e86c1,
  esmeralda: 0x27ae60,
} as const;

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

/** Tira a formatação do Discord (negrito, links, menções) de textos que vêm do usuário. */
export function textoSeguroDiscord(texto: string, max = 200): string {
  return texto
    .replace(/[\\*_~`|>#\[\]]/g, (c) => `\\${c}`)
    .replace(/@/g, "@​")
    .slice(0, max);
}

/**
 * Barra de progresso com 10 quadradinhos (🟨 cheio, ⬛ vazio). Qualquer valor acima de zero já acende
 * o primeiro; só fica toda cheia ao chegar a 100%.
 */
export function barraDeProgresso(parte: number, total: number): string {
  if (total <= 0) return "⬛".repeat(10);
  let cheios = Math.max(0, Math.min(10, Math.floor((parte * 10) / total)));
  if (parte > 0 && cheios === 0) cheios = 1;
  if (parte < total && cheios === 10) cheios = 9;
  return "🟨".repeat(cheios) + "⬛".repeat(10 - cheios);
}

/** Porcentagem com 2 casas, a mesma da tela do Baú. */
export { porcentagemDaMeta as porcentagem } from "../finance/tesouro";

/** "Ana, Beto e Caio" (com "e mais N" depois do limite). */
export function listaDeNomes(nomes: string[], limite = 12): string {
  const seguros = nomes.map((n) => textoSeguroDiscord(n, 60));
  if (seguros.length === 0) return "";
  const mostrar = seguros.slice(0, limite);
  const resto = seguros.length - mostrar.length;
  if (resto > 0) return `${mostrar.join(", ")} e mais ${resto}`;
  if (mostrar.length === 1) return mostrar[0];
  return `${mostrar.slice(0, -1).join(", ")} e ${mostrar.at(-1)}`;
}

export function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

export type CampoEmbed = { name: string; value: string; inline?: boolean };
export type Embed = {
  title?: string;
  url?: string;
  description?: string;
  color?: number;
  author?: { name: string; url?: string; icon_url?: string };
  thumbnail?: { url: string };
  fields?: CampoEmbed[];
  footer?: { text: string };
  timestamp?: string;
};
export type MensagemDiscord = {
  username: string;
  avatar_url?: string;
  content?: string;
  embeds: Embed[];
  allowed_mentions: { parse: string[] };
};

/** Ícone do site (o Discord só mostra imagem de endereço público em https). */
export function iconeDoSite(site: string): string | undefined {
  return site.startsWith("https://") ? `${site}/icons/icon-192.png` : undefined;
}

/** Monta a mensagem no padrão da taverna: Taverneiro do Lobby, brasão, rodapé e menções bloqueadas. */
export function mensagem(
  site: string,
  conteudo: string | undefined,
  embeds: Embed[],
  agora: Date = new Date(),
): MensagemDiscord {
  const icone = iconeDoSite(site);
  return {
    username: "Taverneiro do Lobby",
    ...(icone ? { avatar_url: icone } : {}),
    ...(conteudo ? { content: conteudo } : {}),
    embeds: embeds.map((e) => ({
      footer: { text: "🍻 Taverna O Lobby" },
      timestamp: agora.toISOString(),
      ...e,
      fields: e.fields?.map((f) => ({ ...f, value: f.value.slice(0, 1024) || "-" })),
      description: e.description?.slice(0, 4000),
    })),
    allowed_mentions: { parse: [] },
  };
}

/**
 * Link do anúncio limpo (sem rastreio) com o nome da estalagem como texto: [Nome](link).
 * Parênteses e espaços do endereço viram código para não quebrar o link do Discord.
 */
export function linkDoAnuncio(nome: string, url: string): string {
  const limpo = limparLink(url).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20");
  if (!/^https?:\/\//i.test(limpo)) return textoSeguroDiscord(nome, 100);
  return `[${textoSeguroDiscord(nome, 100)}](${limpo.slice(0, 800)})`;
}

/** Preço por adulto confirmado: "R$ 1.500,00 (2 adultos confirmados)" ou o aviso de que ainda não há confirmados. */
export function textoPorAdultoConfirmado(porAdultoCentavos: number | null, adultosConfirmados: number): string {
  if (porAdultoCentavos == null || adultosConfirmados <= 0) return "aparece quando alguém confirmar presença";
  return `${formatarCentavos(porAdultoCentavos)} (${plural(adultosConfirmados, "adulto confirmado", "adultos confirmados")})`;
}
