"use client";

import { Check, Mic, MicOff, Speaker, Tv } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Saida } from "@/lib/karaoke/voz";

import { guardarSaida } from "./microfone-celular";

export type QualMicrofone = "celular" | "outro";
const GUARDADO = "karaoke-qual-microfone";
/** Pedidos lembrados neste aparelho; os mais antigos saem. */
const LEMBRADOS = 30;

/** Com qual microfone cada pedido vai ser cantado. Fica só neste celular, porque é ele que vai abrir o microfone. */
export function useQualMicrofone() {
  const [escolhas, setEscolhas] = useState<Record<string, QualMicrofone>>({});
  useEffect(() => {
    try {
      const guardado: unknown = JSON.parse(localStorage.getItem(GUARDADO) ?? "{}");
      if (guardado && typeof guardado === "object") setEscolhas(guardado as Record<string, QualMicrofone>);
    } catch {
      // Navegação privada: a pergunta volta na hora da vez.
    }
  }, []);
  const escolher = useCallback((pedido: string, qual: QualMicrofone) => {
    setEscolhas((antes) => {
      const outros = Object.entries(antes).filter(([id]) => id !== pedido);
      const novo = Object.fromEntries([...outros, [pedido, qual]].slice(-LEMBRADOS)) as Record<string, QualMicrofone>;
      try {
        localStorage.setItem(GUARDADO, JSON.stringify(novo));
      } catch {
        // Vale só para agora.
      }
      return novo;
    });
  }, []);
  return { escolhas, escolher };
}

const PASSOS = ["Música", "Cantor", "Microfone"];

/** Onde a pessoa está no caminho para cantar. */
export function Passos({ atual }: { atual: 1 | 2 | 3 }) {
  return (
    <ol aria-label={`Passo ${atual} de 3`} className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
      {PASSOS.map((nome, i) => (
        <li
          key={nome}
          aria-current={i + 1 === atual ? "step" : undefined}
          className={`border-t-4 pt-1.5 ${i + 1 <= atual ? "border-gold text-gold" : "border-border text-muted-foreground"}`}
        >
          {i + 1 < atual ? <Check className="mr-1 inline size-3.5" aria-label="feito" /> : `${i + 1}. `}
          {nome}
        </li>
      ))}
    </ol>
  );
}

const OPCOES: { saida: Saida | null; icone: typeof Mic; nome: string; ajuda: string }[] = [
  { saida: "voz_na_tv", icone: Tv, nome: "Sim, e a voz sai na TV", ajuda: "Só precisa dos dois no mesmo Wi‑Fi." },
  {
    saida: "tudo_na_caixa",
    icone: Speaker,
    nome: "Sim, e o som sai na minha caixa",
    ajuda: "Ligada neste celular, por cabo ou bluetooth.",
  },
  { saida: null, icone: MicOff, nome: "Não, tenho outro microfone", ajuda: "Ou vou cantar sem microfone." },
];

/** Última pergunta do pedido: o microfone vai ser este celular? Já pede a permissão, para não atrasar na hora da vez. */
export function EscolherMicrofone({
  titulo,
  naVez,
  onEscolher,
  onFechar,
}: {
  titulo: string;
  /** A música já está sendo chamada: escolhe e volta direto para o palco. */
  naVez: boolean;
  onEscolher: (qual: QualMicrofone) => void;
  onFechar: () => void;
}) {
  const [fase, setFase] = useState<"pergunta" | "pedindo" | "negado" | "pronto">("pergunta");
  const [saida, setSaida] = useState<Saida | null>(null);

  async function responder(nova: Saida | null) {
    setSaida(nova);
    if (nova) {
      setFase("pedindo");
      try {
        const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
        fluxo.getTracks().forEach((f) => f.stop());
      } catch {
        return setFase("negado");
      }
      guardarSaida(nova);
    }
    onEscolher(nova ? "celular" : "outro");
    if (naVez) onFechar();
    else setFase("pronto");
  }

  if (fase === "pronto") {
    return (
      <div className="flex flex-col gap-4">
        <h3 className="font-display text-2xl text-gold">Tudo pronto!</h3>
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>Deixe esta página aberta. O celular vibra quando chegar a sua vez.</li>
          {saida === "tudo_na_caixa" && <li>Ligue a caixa de som neste celular antes da sua vez.</li>}
          <li>
            Na sua vez, toque em <b>{saida ? "“Abrir o microfone e cantar”" : "“Estou indo”"}</b>.
          </li>
        </ol>
        <Button size="lg" onClick={onFechar}>
          Entendi
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm break-words text-muted-foreground">{titulo}</p>
        <h3 className="font-display text-2xl leading-tight text-gold">O microfone vai ser este celular?</h3>
      </div>
      {fase === "negado" && (
        <p role="alert" className="text-sm font-semibold text-alert">
          O navegador bloqueou o microfone. Toque no cadeado ao lado do endereço do site, libere o microfone e escolha de novo.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {OPCOES.map(({ saida: s, icone: Icone, nome, ajuda }) => (
          <li key={nome}>
            <button
              type="button"
              disabled={fase === "pedindo"}
              onClick={() => responder(s)}
              className="flex min-h-20 w-full items-center gap-4 rounded-xl border-2 border-border bg-surface p-4 text-left hover:border-gold focus-visible:border-gold disabled:opacity-60"
            >
              <Icone className="size-8 shrink-0 text-gold" aria-hidden />
              <span className="min-w-0">
                <b className="block text-lg leading-tight">{nome}</b>
                <span className="text-sm text-muted-foreground">{ajuda}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="min-h-5 text-sm">
        {fase === "pedindo" && "Se o navegador perguntar, toque em Permitir."}
      </p>
    </div>
  );
}
