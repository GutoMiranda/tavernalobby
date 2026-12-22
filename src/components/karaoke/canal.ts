"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef } from "react";

import { createClient } from "@/lib/supabase/client";

/**
 * Canal da noite: só carrega o recado "mudou" (sem dados), para a TV e os celulares buscarem o estado
 * na hora. Se o tempo real falhar, a consulta periódica de cada tela resolve em poucos segundos.
 */
export function useCanalDaNoite(canal: string | null | undefined, onMudou: () => void) {
  const ref = useRef<RealtimeChannel | null>(null);
  const aviso = useRef(onMudou);
  useEffect(() => {
    aviso.current = onMudou;
  });
  useEffect(() => {
    if (!canal) return;
    const supabase = createClient();
    const ch = supabase
      .channel(`karaoke-${canal}`)
      .on("broadcast", { event: "mudou" }, () => aviso.current())
      .subscribe();
    ref.current = ch;
    return () => {
      ref.current = null;
      supabase.removeChannel(ch);
    };
  }, [canal]);
  return useCallback(() => {
    ref.current?.send({ type: "broadcast", event: "mudou", payload: {} })?.catch(() => {});
  }, []);
}

/**
 * Reações da plateia: vão dos celulares só para a TV, num canal à parte, para não gastar o tempo real com
 * todos os celulares da casa. Nada é guardado.
 */
const canalDaPlateia = (canal: string) => `karaoke-${canal}-plateia`;

/** TV: recebe as levas de reações. */
export function useOuvirPlateia(canal: string | null | undefined, onLeva: (corpo: unknown) => void) {
  const aviso = useRef(onLeva);
  useEffect(() => {
    aviso.current = onLeva;
  });
  useEffect(() => {
    if (!canal) return;
    const supabase = createClient();
    const ch = supabase
      .channel(canalDaPlateia(canal))
      .on("broadcast", { event: "reacao" }, (m) => aviso.current(m.payload))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [canal]);
}

/** Celular: junta os toques de cada segundo e manda de uma vez. */
export function useReagir(canal: string, pedido: string) {
  const juntos = useRef<Record<string, number>>({});
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (relogio.current) clearTimeout(relogio.current);
      relogio.current = null;
      juntos.current = {};
    },
    [canal, pedido],
  );
  return useCallback(
    (tipo: string) => {
      juntos.current[tipo] = Math.min(5, (juntos.current[tipo] ?? 0) + 1);
      relogio.current ??= setTimeout(() => {
        const reacoes = juntos.current;
        juntos.current = {};
        relogio.current = null;
        const supabase = createClient();
        const ch = supabase.channel(canalDaPlateia(canal));
        // Uma reação perdida não faz falta: sem aviso de erro.
        ch.httpSend("reacao", { pedido, reacoes })
          .catch(() => {})
          .finally(() => supabase.removeChannel(ch));
      }, 1000);
    },
    [canal, pedido],
  );
}

/** Pedido para a TV mostrar o ranking animado: sai do celular do anfitrião e não é guardado. */
const canalDoRanking = (canal: string) => `karaoke-${canal}-ranking`;

/** TV: avisa quando alguém pede o ranking. */
export function useOuvirRanking(canal: string | null | undefined, onPedido: () => void) {
  const aviso = useRef(onPedido);
  useEffect(() => {
    aviso.current = onPedido;
  });
  useEffect(() => {
    if (!canal) return;
    const supabase = createClient();
    const ch = supabase
      .channel(canalDoRanking(canal))
      .on("broadcast", { event: "mostrar" }, () => aviso.current())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [canal]);
}

/** Celular: pede o ranking na TV. Devolve se o pedido saiu. */
export async function pedirRanking(canal: string): Promise<boolean> {
  const supabase = createClient();
  const ch = supabase.channel(canalDoRanking(canal));
  try {
    return (await ch.httpSend("mostrar", {})).success;
  } catch {
    return false;
  } finally {
    void supabase.removeChannel(ch);
  }
}

/**
 * Canal do palco: só a TV e os celulares que estão de microfone. Leva "estou aqui", a posição da música, o acerto
 * de relógio e o começo da ligação de voz. Nenhum áudio passa por ele, e nada é guardado.
 */
export function useCanalDoPalco(canal: string | null | undefined, ouvintes: Record<string, (corpo: unknown) => void>) {
  const ref = useRef<RealtimeChannel | null>(null);
  const atuais = useRef(ouvintes);
  useEffect(() => {
    atuais.current = ouvintes;
  });
  useEffect(() => {
    if (!canal) return;
    const supabase = createClient();
    const ch = supabase
      .channel(`karaoke-${canal}-palco`)
      .on("broadcast", { event: "*" }, (m) => atuais.current[m.event]?.(m.payload))
      .subscribe((situacao) => {
        ref.current = situacao === "SUBSCRIBED" ? ch : null;
      });
    return () => {
      ref.current = null;
      supabase.removeChannel(ch);
    };
  }, [canal]);
  return useCallback((evento: string, corpo: object) => {
    ref.current?.send({ type: "broadcast", event: evento, payload: corpo })?.catch(() => {});
  }, []);
}
