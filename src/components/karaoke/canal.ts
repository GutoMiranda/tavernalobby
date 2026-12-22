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
