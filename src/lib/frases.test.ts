import { describe, expect, it } from "vitest";

import { FRASES, sortearFrase } from "./frases";

describe("frases da taverna", () => {
  it("tem muitas frases, sem repetição", () => {
    expect(FRASES.length).toBeGreaterThanOrEqual(250);
    expect(new Set(FRASES.map((f) => f.texto)).size).toBe(FRASES.length);
  });
  it("toda citação tem fonte e nenhuma frase é longa demais", () => {
    for (const f of FRASES) {
      expect(f.texto.length).toBeLessThanOrEqual(160);
      if (f.fonte !== undefined) expect(f.fonte.length).toBeGreaterThan(2);
    }
  });
  it("sorteia dentro da lista, inclusive nas pontas", () => {
    expect(sortearFrase(() => 0)).toBe(FRASES[0]);
    expect(sortearFrase(() => 0.999999)).toBe(FRASES[FRASES.length - 1]);
  });
});
