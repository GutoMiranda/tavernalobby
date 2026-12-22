"use client";

import { Ear, ThumbsDown, ThumbsUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { vibrar } from "@/lib/efeitos";
import { mensagemErro } from "@/lib/erros";
import { type Colocado, REACOES, reacoesLiberadas, type TipoReacao } from "@/lib/karaoke/plateia";
import type { Noite, Pedido } from "@/lib/karaoke/regras";
import { createClient } from "@/lib/supabase/client";

import { useReagir } from "./canal";

/** Durante a música: gostei ou não gostei, e o que jogar no palco. */
export function PlateiaNoCelular({ noite, pedido, onVotou }: { noite: Noite; pedido: Pedido; onVotou: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const reagir = useReagir(noite.canal, pedido.id);
  const [voto, setVoto] = useState(noite.meu_voto ?? null);
  const [erro, setErro] = useState("");
  const [usadas, setUsadas] = useState<TipoReacao[]>([]);
  useEffect(() => setVoto(noite.meu_voto ?? null), [noite.meu_voto]);

  const fechada = !!pedido.nota;
  const liberadas = reacoesLiberadas(noite.zoeiras !== false, !!pedido.timido);

  async function votar(gostei: boolean) {
    const antes = voto;
    setVoto(gostei);
    setErro("");
    vibrar();
    const { error } = await supabase.rpc("karaoke_votar", { p_entry: pedido.id, p_gostei: gostei });
    if (error) {
      setVoto(antes);
      setErro(mensagemErro(error));
    }
    onVotou();
  }
  function mandar(tipo: TipoReacao) {
    if (REACOES[tipo].rara) setUsadas((u) => [...u, tipo]);
    reagir(tipo);
    vibrar();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{fechada ? "Votação encerrada" : "O que achou?"}</CardTitle>
        <CardDescription>
          {fechada
            ? "O resultado está na TV."
            : "O robô dá a nota; o seu voto aumenta ou diminui. Dá para mudar até o fim da música."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Button
            size="lg"
            className="h-auto min-h-14 flex-col gap-1 px-2 py-2 text-base"
            variant={voto === true ? "default" : "outline"}
            aria-pressed={voto === true}
            disabled={fechada}
            onClick={() => votar(true)}
          >
            <ThumbsUp aria-hidden /> Gostei
          </Button>
          <Button
            size="lg"
            className="h-auto min-h-14 flex-col gap-1 px-2 py-2 text-base"
            variant={voto === false ? "default" : "outline"}
            aria-pressed={voto === false}
            disabled={fechada}
            onClick={() => votar(false)}
          >
            <ThumbsDown aria-hidden /> Não gostei
          </Button>
        </div>
        {erro && (
          <p role="alert" className="text-sm font-semibold text-alert">
            {erro}
          </p>
        )}
        <div className="grid grid-cols-3 gap-2">
          {liberadas.map((t) => (
            <button
              key={t}
              type="button"
              disabled={usadas.includes(t)}
              onClick={() => mandar(t)}
              className="flex min-h-16 flex-col items-center justify-center rounded-xl border border-border bg-surface/60 text-xs font-bold transition-transform active:scale-90 disabled:opacity-35"
            >
              <span className="text-3xl leading-none" aria-hidden>
                {REACOES[t].emoji}
              </span>
              {REACOES[t].nome}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          As reações aparecem na TV e não mudam a nota. Ovo, galinha, peixe, rosa e ouro: um de cada por música.
          {pedido.timido && " Modo tímido: sem tomates nesta."}
        </p>
      </CardContent>
    </Card>
  );
}

/** Convite para um celular virar o ouvido do robô. Link comum: a página do microfone precisa carregar inteira. */
export function ConviteOuvido({ ouvido }: { ouvido: string | null }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Ear className="text-gold" aria-hidden /> Robô da taverna · jurado
        </CardTitle>
        <CardDescription>
          {ouvido
            ? `Ouvindo pelo celular de ${ouvido}. Deixe-o perto de quem canta.`
            : "Sem um celular ouvindo, as músicas ficam sem nota. O áudio não é gravado nem enviado."}
        </CardDescription>
      </CardHeader>
      {!ouvido && (
        <CardContent>
          <Button asChild variant="outline" size="lg">
            <a href="/karaoke/ouvido">Ser o ouvido do robô</a>
          </Button>
        </CardContent>
      )}
    </Card>
  );
}

export function RankingNoCelular({ colocados }: { colocados: Colocado[] }) {
  if (!colocados.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ranking da noite</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-2">
          {colocados.map((c, i) => (
            <li key={c.chave} className="flex items-baseline gap-3">
              <span className="w-8 shrink-0 font-display text-xl text-wood">{i + 1}º</span>
              <span className="min-w-0 flex-1 break-words">
                <b>{c.nome}</b> <span className="text-sm text-muted-foreground">· {c.titulo}</span>
              </span>
              <b className="text-lg text-wood">{c.nota}</b>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
