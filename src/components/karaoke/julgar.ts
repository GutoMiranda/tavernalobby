"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { mensagemErro } from "@/lib/erros";
import type { Noite } from "@/lib/karaoke/regras";
import { alturaDe, type Instante, notaDoRobo, POR_SEGUNDO, volumeDe } from "@/lib/karaoke/robo";
import { createClient } from "@/lib/supabase/client";

import { useCanalDaNoite } from "./canal";

const SINAL = 8000;

/** A noite sempre em dia, para as telas que usam o microfone. */
export function useNoiteViva(noiteInicial: Noite | null) {
  const [supabase] = useState(createClient);
  const [noite, setNoite] = useState(noiteInicial);
  const noiteRef = useRef(noite);
  const atualizar = useCallback(async () => {
    const { data, error } = await supabase.rpc("karaoke_estado");
    if (error) return;
    noiteRef.current = (data as Noite | null) ?? null;
    setNoite(noiteRef.current);
  }, [supabase]);
  const avisarTodos = useCanalDaNoite(noite?.canal, atualizar);
  useEffect(() => {
    const t = setInterval(atualizar, 4000);
    return () => clearInterval(t);
  }, [atualizar]);
  return { supabase, noite, noiteRef, atualizar, avisarTodos };
}

export type NoiteViva = ReturnType<typeof useNoiteViva>;

/**
 * Ouvido do bardo: mede a voz da música do palco e manda só a nota. `iniciar` devolve null se deu certo, ou o
 * motivo da recusa. `onRecusou` avisa se parou no meio (outro celular assumiu, palco fechado).
 */
export function useJulgar(
  { supabase, noiteRef }: Pick<NoiteViva, "supabase" | "noiteRef">,
  onRecusou: (motivo: string) => void,
) {
  const [volume, setVolume] = useState(0);
  const ouvido = useRef<{ pedido: string; instantes: Instante[] }>({ pedido: "", instantes: [] });
  const desligar = useRef<(() => void) | null>(null);
  const recusou = useRef(onRecusou);
  useEffect(() => {
    recusou.current = onRecusou;
  });

  const parar = useCallback(() => {
    desligar.current?.();
    desligar.current = null;
    setVolume(0);
  }, []);
  useEffect(() => () => desligar.current?.(), []);

  /** Conta que está ouvindo e manda a nota até aqui. */
  const sinal = useCallback(async (): Promise<string | null> => {
    const atual = noiteRef.current?.atual;
    const { pedido, instantes } = ouvido.current;
    const nota = atual?.status === "cantando" && atual.id === pedido ? notaDoRobo(instantes) : null;
    const { data, error } = await supabase.rpc("karaoke_ouvir", { p_entry: nota == null ? null : pedido, p_nota: nota });
    // Queda rápida de internet não desliga o ouvido; palco fechado, sim.
    if (error) return error.code ? mensagemErro(error) : "";
    return data === false ? "Outro celular já é o ouvido do bardo." : null;
  }, [supabase, noiteRef]);

  const iniciar = useCallback(
    async (contexto: AudioContext, voz: AudioNode): Promise<string | null> => {
      const motivo = await sinal();
      if (motivo != null) return motivo || "Sem internet. Tente de novo.";
      const analisador = contexto.createAnalyser();
      analisador.fftSize = 2048;
      voz.connect(analisador);
      const som = new Float32Array(analisador.fftSize);
      let voltas = 0;
      const medir = setInterval(() => {
        analisador.getFloatTimeDomainData(som);
        const v = volumeDe(som);
        if (++voltas % 2 === 0) setVolume(v);
        const n = noiteRef.current;
        if (n?.atual?.status !== "cantando" || n.pausada || contexto.state !== "running") return;
        if (ouvido.current.pedido !== n.atual.id) ouvido.current = { pedido: n.atual.id, instantes: [] };
        ouvido.current.instantes.push({ volume: v, altura: alturaDe(som, contexto.sampleRate) });
      }, 1000 / POR_SEGUNDO);
      const contar = setInterval(async () => {
        const m = await sinal();
        if (!m || !desligar.current) return;
        parar();
        recusou.current(m);
      }, SINAL);
      desligar.current = () => {
        clearInterval(medir);
        clearInterval(contar);
      };
      return null;
    },
    [noiteRef, sinal, parar],
  );
  return { volume, iniciar, parar };
}

/** Tela acesa e som ligado enquanto o microfone estiver aberto. Devolve como desfazer. */
export function manterAcordado(contexto: AudioContext) {
  let trava: WakeLockSentinel | null = null;
  const acordado = () => {
    if (document.visibilityState !== "visible") return;
    void contexto.resume();
    navigator.wakeLock?.request("screen").then(
      (t) => (trava = t),
      () => {},
    );
  };
  acordado();
  document.addEventListener("visibilitychange", acordado);
  return () => {
    document.removeEventListener("visibilitychange", acordado);
    trava?.release().catch(() => {});
  };
}
