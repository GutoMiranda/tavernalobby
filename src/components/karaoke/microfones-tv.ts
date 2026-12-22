"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

import { lerOla, type Ola } from "@/lib/karaoke/voz";

import { useCanalDoPalco } from "./canal";
import { aceitarVoz } from "./voz-pela-rede";

/** Sem notícia do celular por este tempo, a TV volta ao volume normal sozinha. */
const SUMIU = 7000;
const MAXIMO = 2;

/** TV: celulares que estão de microfone agora. Toca a voz deles e conta em que ponto da música está. */
export function useMicrofonesTv(
  canal: string | null | undefined,
  pedido: string | null,
  posicao: RefObject<(() => number | null) | null>,
  som: RefObject<((corpo: unknown) => void) | null>,
): Ola[] {
  const [lista, setLista] = useState<(Ola & { visto: number })[]>([]);
  const vozes = useRef(new Map<string, () => void>());

  const soltar = (id: string) => {
    vozes.current.get(id)?.();
    vozes.current.delete(id);
  };
  const enviar = useCanalDoPalco(canal, {
    ola: (corpo) => {
      const o = lerOla(corpo);
      if (!o) return;
      if (o.saida !== "voz_na_tv") soltar(o.id);
      setLista((l) => {
        const outros = l.filter((m) => m.id !== o.id);
        return outros.length >= MAXIMO ? l : [...outros, { ...o, visto: Date.now() }];
      });
    },
    som: (corpo) => som.current?.(corpo),
    tchau: (corpo) => {
      const id = (corpo as { id?: unknown } | null)?.id;
      if (typeof id !== "string") return;
      soltar(id);
      setLista((l) => l.filter((m) => m.id !== id));
    },
    hora: (corpo) => {
      const c = corpo as { id?: unknown; n?: unknown } | null;
      if (typeof c?.id === "string" && typeof c.n === "number") enviar("hora-tv", { id: c.id, n: c.n, em: Date.now() });
    },
    oferta: async (corpo) => {
      const c = corpo as { id?: unknown; sdp?: unknown } | null;
      if (typeof c?.id !== "string" || typeof c.sdp !== "string") return;
      const id = c.id;
      soltar(id);
      if (vozes.current.size >= MAXIMO) return enviar("resposta", { id, erro: "cheio" });
      try {
        const { sdp, fechar } = await aceitarVoz(c.sdp);
        vozes.current.set(id, fechar);
        enviar("resposta", { id, sdp });
      } catch {
        enviar("resposta", { id, erro: "sem_suporte" });
      }
    },
  });

  useEffect(() => {
    const t = setInterval(() => {
      const limite = Date.now() - SUMIU;
      setLista((l) => {
        if (l.every((m) => m.visto >= limite)) return l;
        l.filter((m) => m.visto < limite).forEach((m) => soltar(m.id));
        return l.filter((m) => m.visto >= limite);
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const todas = vozes.current;
    return () => {
      todas.forEach((fechar) => fechar());
      todas.clear();
      setLista([]);
    };
  }, [canal]);

  const contar = !!pedido && lista.some((m) => m.saida === "tudo_na_caixa");
  useEffect(() => {
    if (!contar) return;
    const t = setInterval(() => {
      const s = posicao.current?.() ?? null;
      enviar("posicao", { pedido, t: s ?? 0, em: Date.now(), tocando: s != null });
    }, 500);
    return () => clearInterval(t);
  }, [contar, pedido, posicao, enviar]);

  return lista;
}
