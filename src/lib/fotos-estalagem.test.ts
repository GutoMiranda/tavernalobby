import { describe, expect, it } from "vitest";

import { caminhoNoBucket, fotosDoTexto, fotosParaApagar } from "./fotos-estalagem";

const ID = "11111111-1111-1111-1111-111111111111";
const ARQ = "22222222-2222-2222-2222-222222222222.webp";
const ENVIADA = `https://kbx.supabase.co/storage/v1/object/public/fotos-estalagem/${ID}/${ARQ}`;
const BOOKING = "https://cf.bstatic.com/xdata/images/hotel/max1024x768/559521512.jpg?k=abc123&o=";

describe("fotosDoTexto", () => {
  it("aceita um por linha, separados por espaço e colados juntos, sem repetir", () => {
    const texto = `${BOOKING}\n  https://a.com/1.jpg https://a.com/2.jpghttps://a.com/3.jpg\n${BOOKING}`;
    expect(fotosDoTexto(texto)).toEqual([BOOKING, "https://a.com/1.jpg", "https://a.com/2.jpg", "https://a.com/3.jpg"]);
  });

  it("troca &amp; por & e ignora o que não é https", () => {
    expect(fotosDoTexto("https://a.com/f.jpg?x=1&amp;y=2 http://b.com/f.jpg data:image/png;base64,AAA texto")).toEqual([
      "https://a.com/f.jpg?x=1&y=2",
    ]);
  });

  it("para em 8 fotos", () => {
    const texto = Array.from({ length: 12 }, (_, i) => `https://a.com/${i}.jpg`).join("\n");
    expect(fotosDoTexto(texto)).toHaveLength(8);
  });
});

describe("caminhoNoBucket e fotosParaApagar", () => {
  it("reconhece só fotos enviadas para o bucket", () => {
    expect(caminhoNoBucket(ENVIADA)).toBe(`${ID}/${ARQ}`);
    expect(caminhoNoBucket(BOOKING)).toBeNull();
    expect(caminhoNoBucket("https://kbx.supabase.co/storage/v1/object/public/fotos-estalagem/../x.webp")).toBeNull();
  });

  it("apaga só as enviadas que saíram", () => {
    const outra = ENVIADA.replace("2222.webp", "3333.webp");
    expect(fotosParaApagar([ENVIADA, outra, BOOKING], [outra])).toEqual([`${ID}/${ARQ}`]);
    expect(fotosParaApagar([ENVIADA], [ENVIADA])).toEqual([]);
  });
});
