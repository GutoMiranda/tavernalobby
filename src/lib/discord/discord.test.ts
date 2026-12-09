import { describe, expect, it } from "vitest";

import { barraDeProgresso, listaDeNomes, mensagem, porcentagem, textoSeguroDiscord } from "./formato";
import {
  campoAnuncio,
  campoPorAdultoConfirmado,
  camposDoBau,
  msgConquistaLendaria,
  msgDeposito,
  msgEstalagemDefinida,
  msgNovaEstalagem,
  msgPresenca,
  msgPrimeiroVoto,
} from "./mensagens";
import { embedDaAventura, faltamVotar, msgResumo, type ResumoAventura } from "./resumo";
import { IDS_AVISO_DISCORD, resumoVencido, tiposValidos } from "./tipos";

const SITE = "https://taverna.app";
const agora = new Date("2026-12-06T12:00:00Z");

describe("Discord · formato", () => {
  it("barra e porcentagem arredondam para baixo (99,9% não vira 100%)", () => {
    expect(barraDeProgresso(299_900, 300_000)).toBe("🟨".repeat(9) + "⬛");
    expect(barraDeProgresso(299_999, 300_000)).toBe("🟨".repeat(9) + "⬛");
    expect(barraDeProgresso(1_500, 909_625)).toBe("🟨" + "⬛".repeat(9));
    expect(barraDeProgresso(0, 909_625)).toBe("⬛".repeat(10));
    expect(porcentagem(1_500, 909_625)).toBe("0,16%");
    expect(porcentagem(100, 909_625)).toBe("0,01%");
    expect(porcentagem(1, 909_625)).toBe("0%");
    expect(porcentagem(299_999, 300_000)).toBe("99,99%");
    expect(porcentagem(300_000, 300_000)).toBe("100%");
    expect(porcentagem(123_456, 300_000)).toBe("41,15%");
    expect(porcentagem(0, 300_000)).toBe("0%");
    expect(barraDeProgresso(500_000, 300_000)).toBe("🟨".repeat(10));
    expect(barraDeProgresso(10, 0)).toBe("⬛".repeat(10));
  });

  it("lista de nomes em português e sem menções", () => {
    expect(listaDeNomes(["Ana"])).toBe("Ana");
    expect(listaDeNomes(["Ana", "Beto", "Caio"])).toBe("Ana, Beto e Caio");
    expect(listaDeNomes(["A", "B", "C", "D"], 2)).toBe("A, B e mais 2");
    expect(listaDeNomes(["@everyone"])).toBe("@​everyone");
    expect(textoSeguroDiscord("**x**")).toBe("\\*\\*x\\*\\*");
  });

  it("mensagem padrão: menções bloqueadas, sem nome/imagem próprios e textos dentro do limite", () => {
    const m = mensagem(
      SITE,
      "oi",
      [{ title: "t", description: "x".repeat(5000), fields: [{ name: "a", value: "" }] }],
      agora,
    );
    expect(m.allowed_mentions.parse).toEqual([]);
    // Nome e imagem ficam com o webhook (decisão 128).
    expect(m).not.toHaveProperty("username");
    expect(m).not.toHaveProperty("avatar_url");
    expect(m.embeds[0].description).toHaveLength(4000);
    expect(m.embeds[0].fields?.[0].value).toBe("-");
    expect(m.embeds[0].timestamp).toBe(agora.toISOString());
  });
});

describe("Discord · baú (contas exatas da tela do Baú)", () => {
  it("exemplo do escopo: meta R$ 3.000,00 e R$ 1.234,56 arrecadados", () => {
    const campos = camposDoBau({
      arrecadadoCentavos: 123_456,
      saldoCentavos: 123_456,
      metaCentavos: 300_000,
      metaPelaSomaDosCustos: true,
    })!;
    expect(campos.slice(0, 3).map((c) => c.value)).toEqual([
      "R$ 1.234,56",
      "R$ 3.000,00 (soma dos custos)",
      "R$ 1.765,44",
    ]);
    expect(campos[3].value).toBe("🟨🟨🟨🟨⬛⬛⬛⬛⬛⬛ **41,15%**");
  });

  it("falta nunca fica negativa e mostra o saldo quando houve saídas", () => {
    const campos = camposDoBau({
      arrecadadoCentavos: 310_000,
      saldoCentavos: 250_000,
      metaCentavos: 300_000,
      metaPelaSomaDosCustos: false,
    })!;
    expect(campos.find((c) => c.name.includes("Falta"))?.value).toBe("R$ 0,00");
    expect(campos.find((c) => c.name.includes("Saldo"))?.value).toBe("R$ 2.500,00");
    expect(campos.find((c) => c.name.includes("Meta"))?.value).toBe("R$ 3.000,00");
  });

  it("depósito traz núcleo, valor e link do baú", () => {
    const m = msgDeposito(
      SITE,
      {
        eventoId: "e1",
        aventura: "Páscoa",
        nucleo: "Família Souza",
        valorCentavos: 15_000,
        bau: { arrecadadoCentavos: 15_000, saldoCentavos: 15_000, metaCentavos: 0, metaPelaSomaDosCustos: true },
      },
      0,
    );
    expect(m.embeds[0].title).toBe("Família Souza guardou R$ 150,00");
    expect(m.embeds[0].url).toBe(`${SITE}/aventuras/e1/bau`);
    expect(m.embeds[0].fields?.find((f) => f.name.includes("Meta"))?.value).toBe("ainda sem meta");
  });
});

describe("Discord · votos e presença", () => {
  const usuarios = [
    { id: "a", name: "Ana" },
    { id: "b", name: "Beto" },
    { id: "c", name: "Caio" },
  ];
  it("conta quantas opções faltam para cada pessoa", () => {
    const faltam = faltamVotar(
      usuarios,
      [{ id: "d1" }, { id: "d2" }],
      [
        { alvo_id: "d1", person_id: "a" },
        { alvo_id: "d2", person_id: "a" },
        { alvo_id: "d1", person_id: "b" },
      ],
    );
    expect(faltam).toEqual([
      { nome: "Beto", faltam: 1 },
      { nome: "Caio", faltam: 2 },
    ]);
    expect(faltamVotar(usuarios, [], [])).toEqual([]);
  });

  it("primeiro voto comemora quando todos votaram", () => {
    const m = msgPrimeiroVoto(SITE, { eventoId: "e1", aventura: "Páscoa", tipo: "datas", quem: "Ana", faltam: [] });
    expect(m.embeds[0].title).toBe("🗳️ Ana votou nas datas de Páscoa!");
    expect(m.embeds[0].description).toContain("Todo mundo já votou");
  });

  it("presença separa quem vai e quem não vai", () => {
    const m = msgPresenca(SITE, {
      eventoId: "e1",
      aventura: "Páscoa",
      vao: ["Ana", "Pedro"],
      naoVao: ["Beto"],
      confirmados: 5,
    });
    expect(m.embeds[0].description).toContain("**Vão:** Ana e Pedro");
    expect(m.embeds[0].description).toContain("**Não vai:** Beto");
    expect(m.embeds[0].description).toContain("**5**");
  });
});

describe("Discord · resumo", () => {
  const base: ResumoAventura = {
    id: "e1",
    nome: "Páscoa",
    fase: "datas",
    periodo: { inicio: "2027-03-26", fim: "2027-03-28", fonte: "mais_votada" },
    diasFaltam: 110,
    bau: { arrecadadoCentavos: 100_000, saldoCentavos: 100_000, metaCentavos: 300_000, metaPelaSomaDosCustos: false },
    estalagem: null,
    confirmados: { total: 3, adultos: 2, criancas: 1 },
    naoVao: 1,
    semResposta: ["Caio"],
    votacao: { tipo: "datas", opcoes: 2, faltam: [{ nome: "Caio", faltam: 2 }] },
  };

  it("mostra data, contagem, presença, votos e baú", () => {
    const e = embedDaAventura(SITE, base);
    const texto = e.fields!.map((f) => `${f.name}: ${f.value}`).join("\n");
    expect(texto).toContain("26/03 a 28/03/2027 (mais votada, prévia) · faltam **110 dias**");
    expect(texto).toContain("3 confirmados (2 adultos, 1 criança)");
    expect(texto).toContain("1 não vai");
    expect(texto).toContain("1 sem resposta: Caio");
    expect(texto).toContain("faltam 2 votos de 1 pessoa: Caio (2)");
    expect(texto).toContain("R$ 2.000,00");
  });

  it("baú fechado e sem votação", () => {
    const e = embedDaAventura(SITE, { ...base, fase: "preparativos", bau: null, votacao: null, semResposta: [] });
    const texto = e.fields!.map((f) => f.value).join("\n");
    expect(texto).toContain("ainda não foi aberto");
    expect(texto).toContain("todo mundo respondeu");
  });

  it("ordena pela aventura mais próxima e avisa quando não há nenhuma", () => {
    const m = msgResumo(SITE, [{ ...base, id: "x", nome: "Longe", diasFaltam: 300 }, base], "06/12/2026", 0);
    expect(m.embeds.map((e) => e.title)).toEqual(["⚔️ Páscoa", "⚔️ Longe"]);
    expect(m.content).toContain("06/12/2026");
    expect(msgResumo(SITE, [], "06/12/2026", 0).embeds[0].title).toBe("Nenhuma aventura em andamento");
  });
});

describe("Discord · configuração", () => {
  it("resumo vence depois do intervalo (com 1 hora de folga) e nunca quando desligado", () => {
    expect(resumoVencido(7, null, agora)).toBe(true);
    expect(resumoVencido(0, null, agora)).toBe(false);
    expect(resumoVencido(7, "2026-11-29T12:30:00Z", agora)).toBe(true);
    expect(resumoVencido(7, "2026-11-30T12:00:00Z", agora)).toBe(false);
    expect(resumoVencido(1, "2026-12-05T12:05:00Z", agora)).toBe(true);
  });
  it("só aceita tipos conhecidos", () => {
    expect(tiposValidos(["deposito", "xpto", "deposito"])).toEqual(["deposito"]);
    expect(IDS_AVISO_DISCORD).toContain("pedido_entrada");
  });
});

describe("estalagem: preço por adulto confirmado e link curto", () => {
  const LINK =
    "https://www.booking.com/hotel/br/casa-x.pt-br.html?label=abc&aid=1&checkin=2027-11-12&checkout=2027-11-15&group_adults=15&srpvid=zz";

  it("divide só pelos adultos confirmados e diz quantos são", () => {
    expect(campoPorAdultoConfirmado(300000, 12)).toEqual({
      name: "👤 Por adulto confirmado",
      value: "R$ 250,00 (÷ 12 adultos confirmados)",
      inline: true,
    });
    expect(campoPorAdultoConfirmado(100000, 3).value).toBe("R$ 333,34 (÷ 3 adultos confirmados)");
  });

  it("sem confirmados não inventa valor", () => {
    expect(campoPorAdultoConfirmado(300000, 0).value).toBe("ninguém confirmou presença ainda");
  });

  it("link do anúncio com o nome da estalagem e sem rastreio", () => {
    expect(campoAnuncio("Casa (X)", LINK).value).toBe(
      "[Casa X · booking.com](https://www.booking.com/hotel/br/casa-x.pt-br.html?checkin=2027-11-12&checkout=2027-11-15&group_adults=15)",
    );
  });

  it("nova estalagem e estalagem definida trazem os dois campos", () => {
    const nova = msgNovaEstalagem("https://site", {
      eventoId: "e1",
      aventura: "Feriado",
      nome: "Casa X",
      precoCentavos: 300000,
      capacidade: 20,
      quem: "Bia",
      url: LINK,
      adultosConfirmados: 0,
    });
    const nomes = nova.embeds[0].fields?.map((f) => f.name);
    expect(nomes).toEqual(["💵 Preço total", "👤 Por adulto confirmado", "🛏️ Cabem", "🔗 Anúncio"]);
    const definida = msgEstalagemDefinida("https://site", {
      eventoId: "e1",
      aventura: "Feriado",
      nome: "Casa X",
      precoCentavos: 300000,
      adultosConfirmados: 12,
      url: null,
    });
    expect(definida.embeds[0].fields?.[1].value).toBe("R$ 250,00 (÷ 12 adultos confirmados)");
  });
});

describe("conquista lendária", () => {
  it("mostra quem, qual, a frase e o link do Salão de Troféus, sem menção", () => {
    const m = msgConquistaLendaria(
      SITE,
      {
        pessoa: "Ana @everyone",
        conquista: "Lenda viva",
        frase: "Cinco aventuras.",
        como: "Ir a 5 aventuras.",
        secreta: false,
        lendarias: 2,
      },
      0,
    );
    expect(m.content).toContain("LENDÁRIA");
    const e = m.embeds[0];
    expect(e.title).toContain("Lenda viva");
    expect(e.title).not.toContain("@everyone");
    expect(e.url).toBe(`${SITE}/conquistas`);
    expect(e.description).toContain("Cinco aventuras.");
    expect(e.fields?.[0]).toMatchObject({ name: "🏆 Como conseguiu", value: "Ir a 5 aventuras." });
    expect(e.fields?.[1].value).toBe("2 lendárias");
    expect(m.allowed_mentions).toEqual({ parse: [] });
  });
  it("secreta mostra só a dica", () => {
    const m = msgConquistaLendaria(
      SITE,
      { pessoa: "Beto", conquista: "???", frase: "x", como: "Uma dica.", secreta: true, lendarias: 1 },
      0,
    );
    expect(m.embeds[0].fields?.[0].name).toBe("🔮 Conquista secreta");
    expect(m.embeds[0].fields?.[1].value).toBe("1 lendária");
  });
  it("o tipo existe para o Mestre ligar e desligar", () => {
    expect(IDS_AVISO_DISCORD).toContain("conquista_lendaria");
  });
});
