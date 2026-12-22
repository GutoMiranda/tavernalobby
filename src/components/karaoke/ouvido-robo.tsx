"use client";

import { Ear, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type Noite, nomesDosCantores } from "@/lib/karaoke/regras";

import { manterAcordado, useJulgar, useNoiteViva } from "./julgar";

/** O microfone deste celular vira o ouvido do robô. A análise é feita aqui: só a nota vai para o banco. */
export function OuvidoRobo({ noiteInicial }: { noiteInicial: Noite | null }) {
  const viva = useNoiteViva(noiteInicial);
  const { supabase, noite, atualizar, avisarTodos } = viva;
  const [ligado, setLigado] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState("");
  const desligarSom = useRef<(() => void) | null>(null);

  const fecharSom = useCallback((motivo = "") => {
    desligarSom.current?.();
    desligarSom.current = null;
    setLigado(false);
    setErro(motivo);
  }, []);
  const { volume, iniciar, parar } = useJulgar(viva, fecharSom);
  useEffect(() => () => desligarSom.current?.(), []);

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
      const dormir = manterAcordado(contexto);
      desligarSom.current = () => {
        dormir();
        fluxo.getTracks().forEach((f) => f.stop());
        contexto.close().catch(() => {});
      };
      const motivo = await iniciar(contexto, contexto.createMediaStreamSource(fluxo));
      if (motivo) fecharSom(motivo);
      else {
        setLigado(true);
        avisarTodos();
        await atualizar();
      }
    } catch {
      fecharSom("Não consegui usar o microfone. Libere o microfone para este site no navegador e tente de novo.");
    }
    setAbrindo(false);
  }

  async function desligar() {
    parar();
    fecharSom();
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
