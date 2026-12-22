import { describe, expect, it } from "vitest";

import {
  cenaDaEspera,
  embaralhar,
  FRASES_PALCO_VAZIO,
  chaveDaBusca,
  codigoValido,
  esperaEmMinutos,
  idDoYoutube,
  type Musica,
  nomesSugeridos,
  ordenarVersoes,
  type Pedido,
  segundosDaDuracao,
  semEntidades,
  tempoCurto,
  tipoDaVersao,
} from "./regras";

const pedido = (p: Partial<Pedido> = {}) => ({ duracao: 210, problema: false, ...p }) as Pedido;

describe("idDoYoutube", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
  ])("lê %s", (link) => expect(idDoYoutube(link)).toBe("dQw4w9WgXcQ"));

  it.each([
    "evidências karaokê",
    "youtube evidencias",
    "https://youtube.com.golpe.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=curto",
    "https://www.youtube.com/@canal",
    "https://vimeo.com/123",
  ])("recusa %s", (texto) => expect(idDoYoutube(texto)).toBeNull());
});

describe("textos e tempos", () => {
  it("código da TV ignora caixa, espaço e hífen, e recusa letras que se confundem", () => {
    expect(codigoValido(" abc-def ")).toBe("ABCDEF");
    expect(codigoValido("ABCDE0")).toBeNull();
    expect(codigoValido(null)).toBeNull();
  });
  it("duração do YouTube em segundos", () => {
    expect(segundosDaDuracao("PT3M25S")).toBe(205);
    expect(segundosDaDuracao("PT1H2M")).toBe(3720);
    expect(segundosDaDuracao("P0D")).toBeNull();
    expect(segundosDaDuracao("3:25")).toBeNull();
    expect(tempoCurto(205)).toBe("3:25");
  });
  it("a mesma busca escrita de outro jeito usa o mesmo cache", () => {
    expect(chaveDaBusca("  Evidências   KARAOKÊ ")).toBe("evidencias karaoke");
  });
  it("títulos sem entidades HTML", () => {
    expect(semEntidades("Evid&#234;ncias &amp; &quot;Fio&quot; &#x27;ok&#x27;")).toBe("Evidências & \"Fio\" 'ok'");
  });
});

describe("espera", () => {
  it("frases do palco vazio: sem repetidas, curtas e em ordem sorteada", () => {
    expect(new Set(FRASES_PALCO_VAZIO).size).toBe(FRASES_PALCO_VAZIO.length);
    expect(FRASES_PALCO_VAZIO.filter((f) => f.length > 66)).toEqual([]);
    expect(embaralhar(FRASES_PALCO_VAZIO).sort()).toEqual([...FRASES_PALCO_VAZIO].sort());
  });

  it("soma a música do palco e as da frente, com intervalo; a que não toca não conta", () => {
    const noite = { atual: pedido(), fila: [pedido(), pedido({ problema: true }), pedido({ duracao: null })] };
    expect(esperaEmMinutos(noite, 0)).toBe(4);
    expect(esperaEmMinutos(noite, 2)).toBe(8);
    expect(esperaEmMinutos({ atual: null, fila: noite.fila }, 0)).toBe(0);
  });
  it("a cena da TV muda com o tempo parado", () => {
    expect([0, 59, 60, 1199, 1200].map(cenaDaEspera)).toEqual(["convite", "convite", "cenas", "cenas", "penumbra"]);
  });
});

describe("busca inteligente", () => {
  const v = (video_id: string, titulo: string, duracao: number | null = 240, canal_video = "Canal"): Musica => ({ video_id, titulo, canal_video, duracao });
  const ordem = (l: Musica[], q: string) => ordenarVersoes(l, q).map((m) => m.video_id);

  it("reconhece karaokê e letra no título", () => {
    expect(tipoDaVersao("Evidências (KARAOKÊ)")).toBe("karaoke");
    expect(tipoDaVersao("Evidências - Videokê")).toBe("karaoke");
    expect(tipoDaVersao("Evidências | Apenas Letra")).toBe("letra");
    expect(tipoDaVersao("Hello (Official Lyric Video)")).toBe("letra");
    expect(tipoDaVersao("Evidências (Ao Vivo)")).toBeNull();
  });

  it("põe karaokê na frente, depois só letra, depois o clipe", () => {
    const lista = [v("clipe", "Evidências (Ao Vivo)"), v("letra", "Evidências - Só a Letra"), v("kar", "Evidências - Karaokê")];
    expect(ordem(lista, "evidencias")).toEqual(["kar", "letra", "clipe"]);
  });

  it("karaokê de outra música não passa na frente da pedida", () => {
    expect(ordem([v("outra", "Boate Azul Karaokê"), v("certa", "Evidências com letra")], "evidências")).toEqual(["certa", "outra"]);
  });

  it("deixa coletânea, trecho e aula para o fim e mantém o empate na ordem do YouTube", () => {
    const lista = [
      v("hora", "Evidências karaokê e mais 20", 3600),
      v("aula", "Aula: Evidências karaokê"),
      v("a", "Evidências karaokê"),
      v("b", "Evidências karaokê HD"),
    ];
    expect(ordem(lista, "evidencias")).toEqual(["a", "b", "aula", "hora"]);
  });

  it("sugere nomes limpos, sem repetir e sem covers de karaokê", () => {
    expect(
      nomesSugeridos(
        [
          { titulo: "Evidence", artista: "Faith No More" },
          { titulo: "Evidências (Ao Vivo)", artista: "Chitãozinho & Xororó" },
          { titulo: "Evidências", artista: "Chitãozinho & Xororó" },
          { titulo: "Boate Azul / Evidências", artista: "Rafael Quadros" },
          { titulo: "Evidências - Remaster", artista: "José Augusto" },
          { titulo: "Evidências", artista: "Karaokê Brasil" },
        ],
        "evidên",
      ),
    ).toEqual([
      { titulo: "Evidências", artista: "Chitãozinho & Xororó" },
      { titulo: "Evidências", artista: "José Augusto" },
      { titulo: "Evidence", artista: "Faith No More" },
    ]);
  });

  it("leva a capa do disco junto", () => {
    expect(nomesSugeridos([{ titulo: "Boate Azul (Ao Vivo)", artista: "Bruno & Marrone", capa: "https://c" }], "boate")).toEqual([
      { titulo: "Boate Azul", artista: "Bruno & Marrone", capa: "https://c" },
    ]);
  });

  it("sem acento digitado, mantém a ordem do catálogo", () => {
    const faixas = [
      { titulo: "Evidências", artista: "Chitãozinho & Xororó" },
      { titulo: "Evidence", artista: "Faith No More" },
    ];
    expect(nomesSugeridos(faixas, "evidenc")).toEqual(faixas);
  });
});
