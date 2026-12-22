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
