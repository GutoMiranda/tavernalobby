import { describe, expect, it } from "vitest";

import {
  cenaDaEspera,
  chaveDaBusca,
  codigoValido,
  esperaEmMinutos,
  idDoYoutube,
  type Pedido,
  segundosDaDuracao,
  semEntidades,
  tempoCurto,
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
