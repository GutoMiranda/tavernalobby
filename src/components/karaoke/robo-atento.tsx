"use client";

import { Ear } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Noite } from "@/lib/karaoke/regras";
import { ouvidoDaVez, SOM_FRACO } from "@/lib/karaoke/robo";
import { createClient } from "@/lib/supabase/client";

import { manterAcordado, useJulgar } from "./julgar";

/** O navegador já deixou este site usar o microfone? Se ele não souber dizer, considera que vai perguntar. */
async function permissao(): Promise<PermissionState> {
  try {
    return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state;
  } catch {
    return "prompt";
  }
}

/**
 * Robô sempre ativo (decisão 153): em cada música, o celular de quem canta (ou de quem pediu) começa a ouvir
 * sozinho e solta no fim, para o próximo cantor. Se ele não puder, outro celular que já liberou o microfone assume.
 */
export function RoboAtento({ noite, euId, onMudou }: { noite: Noite; euId: string; onMudou: () => void }) {
  const [supabase] = useState(createClient);
  const noiteRef = useRef<Noite | null>(noite);
  const mudou = useRef(onMudou);
  useEffect(() => {
    noiteRef.current = noite;
    mudou.current = onMudou;
  });

  const [ligado, setLigado] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);
  const [fraco, setFraco] = useState(false);
  /** Música em que a pessoa mandou parar: não liga de novo até a próxima. */
  const [dispensada, setDispensada] = useState<string | null>(null);
  const abrindo = useRef(false);
  const desligarSom = useRef<(() => void) | null>(null);
  const montado = useRef(true);

  const fecharSom = useCallback(() => {
    desligarSom.current?.();
    desligarSom.current = null;
    setLigado(false);
    setFraco(false);
  }, []);
  const { volume, iniciar, parar } = useJulgar({ supabase, noiteRef }, fecharSom);

  const soltar = useCallback(async () => {
    if (!desligarSom.current) return;
    parar();
    fecharSom();
    await supabase.rpc("karaoke_parar_de_ouvir");
    mudou.current();
  }, [parar, fecharSom, supabase]);

  const { atual } = noite;
  const vez = atual ? ouvidoDaVez(atual, euId) : null;
  const musica = vez ? atual!.id : null;
  const livre = !noite.ouvido;

  useEffect(() => {
    if (!musica || !livre || ligado || dispensada === musica) return;
    let vivo = true;
    const tentar = async () => {
      if (!vivo || abrindo.current || desligarSom.current || document.visibilityState !== "visible") return;
      if (!navigator.mediaDevices?.getUserMedia) return setBloqueado(true);
      const estado = await permissao();
      if (!vivo || abrindo.current) return;
      setBloqueado(estado === "denied");
      // Só o celular de quem está no palco pergunta; os outros ajudam apenas se já tiverem permissão.
      if (estado === "denied" || (vez === "reserva" && estado !== "granted")) return;
      abrindo.current = true;
      let fluxo: MediaStream | null = null;
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
        const contexto = new AudioContext();
        const dormir = manterAcordado(contexto);
        // Alguns navegadores só ligam o som depois de um toque: qualquer toque na página serve.
        const acordar = () => void contexto.resume();
        document.addEventListener("pointerdown", acordar);
        const som = fluxo;
        desligarSom.current = () => {
          document.removeEventListener("pointerdown", acordar);
          dormir();
          som.getTracks().forEach((f) => f.stop());
          contexto.close().catch(() => {});
        };
        // A pessoa pode ter saído da página ou a música ter acabado enquanto o navegador perguntava.
        const aindaVale = () => montado.current && noiteRef.current?.atual?.id === musica;
        const recusa = aindaVale() ? await iniciar(contexto, contexto.createMediaStreamSource(som)) : "acabou";
        if (recusa || !aindaVale()) {
          parar();
          fecharSom();
          if (!recusa) await supabase.rpc("karaoke_parar_de_ouvir");
        } else {
          setLigado(true);
          setBloqueado(false);
          mudou.current();
        }
      } catch {
        fluxo?.getTracks().forEach((f) => f.stop());
        fecharSom();
        setBloqueado(true);
      }
      abrindo.current = false;
    };
    // A reserva espera quem canta, e cada celular um tempo diferente para não chegarem juntos.
    const primeira = setTimeout(tentar, vez === "palco" ? 0 : 8000 + Math.random() * 5000);
    const t = setInterval(tentar, 15_000);
    return () => {
      vivo = false;
      clearTimeout(primeira);
      clearInterval(t);
    };
  }, [musica, vez, livre, ligado, dispensada, iniciar, parar, fecharSom, supabase]);

  // Fim da música: solta, para o celular do próximo cantor assumir.
  useEffect(() => {
    if (ligado && !musica) void soltar();
  }, [ligado, musica, soltar]);
  // Uma música emendou na outra: solta também, se a nova não é deste celular.
  const dona = useRef<string | null>(null);
  useEffect(() => {
    if (!ligado) dona.current = null;
    else if (musica && dona.current && dona.current !== musica && vez !== "palco") void soltar();
    else dona.current = musica;
  }, [ligado, musica, vez, soltar]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (!desligarSom.current) return;
      desligarSom.current();
      desligarSom.current = null;
      void supabase.rpc("karaoke_parar_de_ouvir").then(() => {});
    };
  }, [supabase]);

  // Pouco som por alguns segundos seguidos: avisa, mas continua julgando.
  const cantando = atual?.status === "cantando" && !noite.pausada;
  const pico = useRef(0);
  useEffect(() => {
    pico.current = Math.max(pico.current, volume);
  }, [volume]);
  useEffect(() => {
    if (!ligado || !cantando) return setFraco(false);
    pico.current = 0;
    const t = setInterval(() => {
      setFraco(pico.current < SOM_FRACO);
      pico.current = 0;
    }, 8000);
    return () => clearInterval(t);
  }, [ligado, cantando]);

  const nivel = Math.round(Math.min(1, volume * 4) * 100);
  return (
    <Card className="gap-3" moldura={ligado ? "verde" : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Ear className="text-gold" aria-hidden /> {ligado ? "O robô ouve por este celular" : "Robô da taverna · jurado"}
        </CardTitle>
        <CardDescription role="status">
          {ligado
            ? fraco
              ? "Está chegando pouco som. A nota sai assim mesmo; mais perto de quem canta, ela fica mais justa."
              : "Deixe esta tela aberta até o fim da música. O áudio não é gravado nem enviado, só a nota."
            : noite.ouvido
              ? `Ouvindo pelo celular de ${noite.ouvido}. Toda música vale nota.`
              : cantando
                ? "Procurando um celular para ouvir. Vale o de quem canta, com esta página aberta."
                : "Sempre ativo: toda música vale nota, ouvida pelo celular de quem canta. Mesmo longe ou com pouco som, ele julga."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {ligado && (
          <div
            role="meter"
            aria-label="Volume ouvido"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={nivel}
            className="h-3 overflow-hidden rounded-full border border-border bg-surface"
          >
            <div className="h-full bg-gold transition-[width] duration-150" style={{ width: `${nivel}%` }} />
          </div>
        )}
        {bloqueado && !ligado && (
          <p role="alert" className="text-sm font-semibold text-alert">
            O microfone está bloqueado neste celular. Toque no cadeado ao lado do endereço do site, libere o microfone e recarregue a página.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {ligado && (
            <Button
              variant="outline"
              onClick={() => {
                setDispensada(musica);
                void soltar();
              }}
            >
              Não ouvir nesta música
            </Button>
          )}
          {!ligado && !noite.ouvido && (
            <a href="/karaoke/ouvido" className="text-sm font-bold text-wood underline underline-offset-4">
              Deixar este celular fixo perto do palco
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
