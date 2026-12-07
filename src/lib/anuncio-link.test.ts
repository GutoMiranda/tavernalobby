import { describe, expect, it } from "vitest";

import { dadosDoLink, dataBr, limparLink, nomeDoSlug } from "./anuncio-link";

// Link real colado pelo Gus (com "&amp;", como veio copiado).
const LINK_BOOKING =
  "https://www.booking.com/hotel/br/magnifica-casa-de-campo-proxima-a-sao-paulo-santana-de-parnaiba.pt-br.html?label=pt-br-booking-desktop-9_uvqir24qvA6x6xGiDvCQS652796015463%3Apl%3Ata%3Ap1&amp;aid=2311236&amp;ucfs=1&amp;checkin=2027-11-12&amp;checkout=2027-11-15&amp;dest_id=-671824&amp;dest_type=city&amp;group_adults=15&amp;no_rooms=1&amp;group_children=0&amp;nflt=oos%3D1&amp;srpvid=3e7693fd069457b9e504730ee6e6b36d&amp;srepoch=1796664933&amp;all_sr_blocks=845157001_351466586_16_0_0&amp;atlas_src=sr_iw_title";

describe("dadosDoLink (Booking)", () => {
  it("tira nome, termo de busca, datas e hóspedes do próprio link", () => {
    expect(dadosDoLink(LINK_BOOKING)).toEqual({
      nome: "Magnífica Casa de Campo Próxima a São Paulo Santana de Parnaíba",
      termoBusca: "Magnífica Casa de Campo Próxima a São Paulo Santana de Parnaíba, Brasil",
      checkin: "2027-11-12",
      checkout: "2027-11-15",
      hospedes: 15,
    });
  });

  it("aceita link sem idioma e sem parâmetros", () => {
    expect(dadosDoLink("https://www.booking.com/hotel/br/pousada-do-sol.html")).toEqual({
      nome: "Pousada do Sol",
      termoBusca: "Pousada do Sol, Brasil",
    });
  });

  it("soma crianças aos adultos e ignora valores estranhos", () => {
    const d = dadosDoLink("https://m.booking.com/hotel/br/x.html?group_adults=4&group_children=2&checkin=amanha");
    expect(d.hospedes).toBe(6);
    expect(d.checkin).toBeUndefined();
  });

  it("não inventa nada para outros sites ou páginas que não são de hotel", () => {
    expect(dadosDoLink("https://www.airbnb.com.br/rooms/123?adults=10")).toEqual({});
    expect(dadosDoLink("https://www.booking.com/searchresults.html?group_adults=3")).toEqual({ hospedes: 3 });
    expect(dadosDoLink("isso não é link")).toEqual({});
  });
});

describe("limparLink", () => {
  it("no Booking mantém só datas, hóspedes e quartos", () => {
    expect(limparLink(LINK_BOOKING)).toBe(
      "https://www.booking.com/hotel/br/magnifica-casa-de-campo-proxima-a-sao-paulo-santana-de-parnaiba.pt-br.html?checkin=2027-11-12&checkout=2027-11-15&group_adults=15&no_rooms=1&group_children=0",
    );
  });

  it("no Airbnb mantém só datas e hóspedes (link real do Gus)", () => {
    expect(
      limparLink(
        "https://www.airbnb.com.br/rooms/568937976961148677?adults=15&check_in=2027-11-12&check_out=2027-11-15&search_mode=regular_search&amenities%5B%5D=4&amenities%5B%5D=7&photo_id=1347444766&previous_page_section_name=1001&federated_search_id=0da70151-54b5-4bce-b11e-94e9e128767a#fotos",
      ),
    ).toBe("https://www.airbnb.com.br/rooms/568937976961148677?adults=15&check_in=2027-11-12&check_out=2027-11-15");
  });

  it("em outros sites tira só o rastreio", () => {
    expect(limparLink("https://www.exemplo.com/casa/1?quartos=4&utm_source=x&fbclid=abc#fotos")).toBe(
      "https://www.exemplo.com/casa/1?quartos=4",
    );
  });

  it("devolve o texto como veio se não for link", () => {
    expect(limparLink("  abc ")).toBe("abc");
  });
});

describe("nomeDoSlug e dataBr", () => {
  it("deixa o slug legível", () => {
    expect(nomeDoSlug("chacara-do-sitio-agua-limpa")).toBe("Chácara do Sítio Água Limpa");
    expect(nomeDoSlug("a-casa")).toBe("A Casa");
  });

  it("formata data em dd/mm/aaaa", () => {
    expect(dataBr("2027-11-12")).toBe("12/11/2027");
  });
});
