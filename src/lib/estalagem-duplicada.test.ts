import { describe, expect, it } from "vitest";

import { acharDuplicada, chaveDoAnuncio, mensagemDuplicada, nomeParaComparar } from "./estalagem-duplicada";

const BOOKING =
  "https://www.booking.com/hotel/br/magnifica-casa-de-campo.pt-br.html?label=abc&amp;aid=2311236&amp;checkin=2027-11-12&amp;checkout=2027-11-15&amp;group_adults=15";

describe("chaveDoAnuncio", () => {
  it("Booking: o mesmo hotel com outras datas, idioma, rastreio ou versão de celular dá a mesma chave", () => {
    const chave = "booking:br/magnifica-casa-de-campo";
    expect(chaveDoAnuncio(BOOKING)).toBe(chave);
    expect(chaveDoAnuncio("https://booking.com/hotel/br/magnifica-casa-de-campo.html")).toBe(chave);
    expect(chaveDoAnuncio("https://m.booking.com/hotel/br/magnifica-casa-de-campo.en-gb.html?checkin=2028-01-01")).toBe(
      chave,
    );
    expect(chaveDoAnuncio("https://www.booking.com/hotel/br/outra-casa.pt-br.html")).not.toBe(chave);
  });

  it("Airbnb: o número do anúncio vale em qualquer domínio do país", () => {
    expect(chaveDoAnuncio("https://www.airbnb.com.br/rooms/123?adults=10&check_in=2027-11-12")).toBe("airbnb:123");
    expect(chaveDoAnuncio("https://airbnb.com/rooms/123/")).toBe("airbnb:123");
    expect(chaveDoAnuncio("https://www.airbnb.com.br/rooms/plus/123")).toBe("airbnb:123");
    expect(chaveDoAnuncio("https://www.airbnb.com.br/rooms/124")).toBe("airbnb:124");
  });

  it("outros sites: ignora www, barra no fim, âncora, datas e rastreio; mantém o que identifica o anúncio", () => {
    expect(chaveDoAnuncio("https://www.chacaras.com/anuncio/sitio-bom/?utm_source=zap#fotos")).toBe(
      "chacaras.com/anuncio/sitio-bom",
    );
    expect(chaveDoAnuncio("https://site.com/ver?id=9&checkin=2027-01-01")).toBe("site.com/ver?id=9");
    expect(chaveDoAnuncio("https://site.com/ver?id=9")).not.toBe(chaveDoAnuncio("https://site.com/ver?id=10"));
  });

  it("sem link ou link inválido: sem chave", () => {
    expect(chaveDoAnuncio(null)).toBeNull();
    expect(chaveDoAnuncio("")).toBeNull();
    expect(chaveDoAnuncio("isso não é link")).toBeNull();
    expect(chaveDoAnuncio("ftp://site.com/x")).toBeNull();
  });
});

describe("nomeParaComparar", () => {
  it("ignora acentos, maiúsculas, pontuação e espaços extras", () => {
    expect(nomeParaComparar("  Chácara  São João! ")).toBe("chacara sao joao");
    expect(nomeParaComparar("chacara sao-joao")).toBe("chacara sao joao");
  });
});

describe("acharDuplicada", () => {
  const existentes = [
    { id: "a", name: "Magnífica Casa de Campo", url: BOOKING },
    { id: "b", name: "Sítio do Lago", url: null },
  ];

  it("acha pelo link, mesmo com outro nome", () => {
    const d = acharDuplicada(
      { name: "Casa boa", url: "https://booking.com/hotel/br/magnifica-casa-de-campo.html" },
      existentes,
    );
    expect(d).toEqual({ estalagem: existentes[0], motivo: "link" });
    expect(mensagemDuplicada(d!)).toContain("já está na lista");
  });

  it("acha pelo nome quando o link não bate", () => {
    const d = acharDuplicada({ name: "sitio do lago", url: "https://outro.com/x" }, existentes);
    expect(d?.estalagem.id).toBe("b");
    expect(d?.motivo).toBe("nome");
    expect(mensagemDuplicada(d!)).toContain("mude um pouco o nome");
  });

  it("ao editar, não acusa a própria estalagem", () => {
    expect(acharDuplicada({ name: "Magnífica Casa de Campo", url: BOOKING }, existentes, "a")).toBeNull();
  });

  it("estalagem nova de verdade passa", () => {
    expect(acharDuplicada({ name: "Pousada Nova", url: "https://www.airbnb.com.br/rooms/9" }, existentes)).toBeNull();
  });
});
