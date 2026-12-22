"use client";

import { Ear, Square } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { mensagemErro } from "@/lib/erros";
import { type Noite, nomesDosCantores } from "@/lib/karaoke/regras";
import { alturaDe, type Instante, notaDoRobo, POR_SEGUNDO, volumeDe } from "@/lib/karaoke/robo";
import { createClient } from "@/lib/supabase/client";

import { useCanalDaNoite } from "./canal";

const SINAL = 8000;

/** O microfone deste celular vira o ouvido do robô. A análise é feita aqui: só a nota vai para o banco. */
export function OuvidoRobo({ noiteInicial }: { noiteInicial: Noite | null }) {
  const supabase = useMemo(() => createClient(), []);
  const [noite, setNoite] = useState(noiteInicial);
  const [ligado, setLigado] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState("");
  const [volume, setVolume] = useState(0);
  const noiteRef = useRef(noite);
  const desligarSom = useRef<(() => void) | null>(null);
  const ouvido = useRef<{ pedido: string; instantes: Instante[] }>({ pedido: "", instantes: [] });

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

  const parar = useCallback((motivo = "") => {
    desligarSom.current?.();
    desligarSom.current = null;
    setLigado(false);
    setVolume(0);
    setErro(motivo);
  }, []);
  useEffect(() => () => desligarSom.current?.(), []);

  /** Conta que está ouvindo e manda a nota até aqui. */
  const sinal = useCallback(async () => {
    const atual = noiteRef.current?.atual;
    const { pedido, instantes } = ouvido.current;
    const nota = atual?.status === "cantando" && atual.id === pedido ? notaDoRobo(instantes) : null;
    const { data, error } = await supabase.rpc("karaoke_ouvir", { p_entry: nota == null ? null : pedido, p_nota: nota });
    if (error) {
      // Queda rápida de internet não desliga o ouvido; palco fechado, sim.
      if (error.code) parar(mensagemErro(error));
    } else if (data === false) parar("Outro celular já é o ouvido do robô.");
    return !error && data === true;
  }, [supabase, parar]);

  async function ligar() {
    setErro("");
    setAbrindo(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("sem microfone");
      // Sem os filtros de ligação: eles cortam o canto como se fosse barulho.
      const fluxo = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const contexto = new AudioContext();
      await contexto.resume();
      const analisador = contexto.createAnalyser();
      analisador.fftSize = 2048;
      contexto.createMediaStreamSource(fluxo).connect(analisador);
      const som = new Float32Array(analisador.fftSize);
      let voltas = 0;
      const medir = setInterval(() => {
        analisador.getFloatTimeDomainData(som);
        const v = volumeDe(som);
        if (++voltas % 2 === 0) setVolume(v);
        const n = noiteRef.current;
        if (n?.atual?.status !== "cantando" || n.pausada) return;
        if (ouvido.current.pedido !== n.atual.id) ouvido.current = { pedido: n.atual.id, instantes: [] };
        ouvido.current.instantes.push({ volume: v, altura: alturaDe(som, contexto.sampleRate) });
      }, 1000 / POR_SEGUNDO);
      const contar = setInterval(sinal, SINAL);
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
      desligarSom.current = () => {
        clearInterval(medir);
        clearInterval(contar);
        document.removeEventListener("visibilitychange", acordado);
        trava?.release().catch(() => {});
        fluxo.getTracks().forEach((f) => f.stop());
        contexto.close().catch(() => {});
      };
      if (await sinal()) {
        setLigado(true);
        avisarTodos();
        await atualizar();
      } else {
        desligarSom.current?.();
        desligarSom.current = null;
      }
    } catch {
      setErro("Não consegui usar o microfone. Libere o microfone para este site no navegador e tente de novo.");
    }
    setAbrindo(false);
  }

  async function desligar() {
    parar();
    await supabase.rpc("karaoke_parar_de_ouvir");
    avisarTodos();
    await atualizar();
  }

  const atual = noite?.atual;
  const cantando = atual?.status === "cantando";
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <header>
        <p className="text-sm font-extrabold tracking-[0.2em] text-gold uppercase">Karaokê · robô da taverna</p>
        <h1 className="font-display text-4xl leading-none font-bold text-wood">Ouvido do robô</h1>
      </header>
      <Card moldura={ligado ? "verde" : undefined}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ear className="text-gold" aria-hidden />
            {!noite ? "O palco está fechado" : ligado ? (cantando ? "Ouvindo o canto" : "Pronto, à espera da música") : "Emprestar este celular"}
          </CardTitle>
          <CardDescription>
            {!noite
              ? "Libere a TV primeiro, na página do karaokê."
              : ligado
                ? cantando
                  ? `${nomesDosCantores(atual.cantores)} · ${atual.titulo}`
                  : "Deixe esta tela aberta. Vale para todas as músicas da noite."
                : "O robô mede se a pessoa cantou, a firmeza da voz e a empolgação. É um jurado de brincadeira: não sabe se a melodia está certa."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {ligado && (
            <div
              role="meter"
              aria-label="Volume ouvido"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.min(1, volume * 4) * 100)}
              className="h-6 overflow-hidden rounded-full border border-border bg-surface"
            >
              <div className="h-full bg-gold transition-[width] duration-150" style={{ width: `${Math.min(1, volume * 4) * 100}%` }} />
            </div>
          )}
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            <li>Ponha o celular a um ou dois palmos de quem canta e longe da caixa de som.</li>
            <li>Não troque de aplicativo nem apague a tela.</li>
            <li>O áudio é analisado aqui mesmo: não é gravado nem enviado. Só a nota sai do celular.</li>
          </ul>
          <p role="alert" className="min-h-5 text-sm font-semibold text-alert">
            {erro}
          </p>
          {noite &&
            (ligado ? (
              <Button size="lg" variant="outline" onClick={desligar}>
                <Square aria-hidden /> Parar de ouvir
              </Button>
            ) : (
              <Button size="lg" disabled={abrindo} onClick={ligar}>
                <Ear aria-hidden /> {abrindo ? "Ligando…" : "Ligar o ouvido"}
              </Button>
            ))}
          <Button asChild variant="ghost">
            <a href="/karaoke">Voltar ao karaokê{ligado ? " (desliga o ouvido)" : ""}</a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
