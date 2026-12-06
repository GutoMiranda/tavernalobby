import { describe, expect, it } from "vitest";

import {
  dataHoraSaoPaulo,
  deveAvisarPedido,
  emailDoPedido,
  FRASES_CHEGADA,
  listaDeEmails,
  mensagemDiscordDoPedido,
  textoSeguroDiscord,
  webhookDiscordValido,
} from "./aviso-entrada";

const pedido = { nome: "Ana Souza", email: "ana@exemplo.com", quando: new Date("2026-12-06T22:40:00Z") };

describe("aviso de pedido de entrada", () => {
  it("avisa só quem está aguardando, uma vez, e não quem assume perfil da família", () => {
    expect(deveAvisarPedido({ status: "pending", jaAvisado: false, destino: "/" })).toBe(true);
    expect(deveAvisarPedido({ status: "pending", jaAvisado: true, destino: "/" })).toBe(false);
    expect(deveAvisarPedido({ status: "approved", jaAvisado: false, destino: "/" })).toBe(false);
    expect(deveAvisarPedido({ status: "banned", jaAvisado: false, destino: "/" })).toBe(false);
    expect(deveAvisarPedido({ status: undefined, jaAvisado: false, destino: "/" })).toBe(false);
    expect(deveAvisarPedido({ status: "pending", jaAvisado: false, destino: "/familia/aceitar/abc" })).toBe(false);
  });

  it("lê a lista de e-mails sem repetidos nem inválidos", () => {
    expect(listaDeEmails("A@x.com, b@y.com.br; a@x.com  lixo")).toEqual(["a@x.com", "b@y.com.br"]);
    expect(listaDeEmails(undefined)).toEqual([]);
  });

  it("aceita só webhooks do Discord em https", () => {
    expect(webhookDiscordValido("https://discord.com/api/webhooks/123/abc")).toBe(true);
    expect(webhookDiscordValido("https://discordapp.com/api/webhooks/123/abc")).toBe(true);
    expect(webhookDiscordValido("http://discord.com/api/webhooks/123/abc")).toBe(false);
    expect(webhookDiscordValido("https://golpe.com/api/webhooks/123/abc")).toBe(false);
    expect(webhookDiscordValido("https://discord.com/channels/1")).toBe(false);
    expect(webhookDiscordValido("")).toBe(false);
  });

  it("data e hora no fuso de São Paulo", () => {
    expect(dataHoraSaoPaulo(pedido.quando)).toBe("06/12/2026 19:40");
  });

  it("nome não consegue marcar @everyone nem formatar no Discord", () => {
    expect(textoSeguroDiscord("@everyone **oi**")).toBe("@​everyone \\*\\*oi\\*\\*");
    const corpo = mensagemDiscordDoPedido({ ...pedido, nome: "@here" }, "https://site.app");
    expect(corpo.allowed_mentions.parse).toEqual([]);
    expect(corpo.content).not.toContain("@here");
    expect(corpo.embeds[0].url).toBe("https://site.app/mestre/membros");
  });

  it("mensagem festiva: frase com o nome, ícone só em https e sorteio dentro da lista", () => {
    const primeiro = mensagemDiscordDoPedido(pedido, "https://site.app", 0);
    expect(primeiro.embeds[0].description).toContain(FRASES_CHEGADA[0].replace("{nome}", "Ana Souza"));
    expect(primeiro.embeds[0].title).toBe("⚔️ Ana Souza quer entrar na party!");
    expect(primeiro.avatar_url).toBe("https://site.app/icons/icon-192.png");
    expect(primeiro.embeds[0].timestamp).toBe("2026-12-06T22:40:00.000Z");
    const ultimo = mensagemDiscordDoPedido(pedido, "http://localhost:3000", 1);
    expect(ultimo.embeds[0].description).toContain(FRASES_CHEGADA.at(-1)!.replace("{nome}", "Ana Souza"));
    expect(ultimo.avatar_url).toBeUndefined();
    expect(ultimo.embeds[0].thumbnail).toBeUndefined();
    expect(mensagemDiscordDoPedido({ ...pedido, nome: "" }, "https://site.app", 0).embeds[0].title).toContain(
      "Um viajante misterioso",
    );
  });

  it("e-mail traz nome, e-mail, hora e link para aprovar", () => {
    const { assunto, texto } = emailDoPedido(pedido, "https://site.app");
    expect(assunto).toBe("Novo pedido de entrada na Taverna: Ana Souza");
    expect(texto).toContain("E-mail: ana@exemplo.com");
    expect(texto).toContain("Quando: 06/12/2026 19:40");
    expect(texto).toContain("https://site.app/mestre/membros");
  });
});
