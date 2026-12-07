"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { type MouseEvent, useActionState } from "react";

import { reagir } from "@/app/aventuras/actions";
import { Button } from "@/components/ui/button";
import type { Placar } from "@/lib/aventura";
import { efeitoAtivo, movimentoReduzido, vibrar } from "@/lib/efeitos";
import { cn } from "@/lib/utils";

/**
 * Efeito "Curtir e votar" (decisão 122): o botão pula e, na variação "brinde",
 * uma caneca (curtir) ou um balde de água (descurtir) sobe do botão.
 */
function animarReacao(e: MouseEvent<HTMLButtonElement>, valor: 1 | -1, desfazendo: boolean) {
  vibrar();
  const modo = efeitoAtivo("reacao");
  if (modo === "desligado" || movimentoReduzido()) return;
  const botao = e.currentTarget;
  botao.classList.remove("reagiu");
  void botao.offsetWidth; // reinicia a animação
  botao.classList.add("reagiu");
  if (modo !== "brinde" || desfazendo) return;
  const voo = document.createElement("span");
  voo.className = "reacao-voo";
  voo.setAttribute("aria-hidden", "true");
  voo.textContent = valor === 1 ? "🍻" : "💧";
  botao.parentElement?.appendChild(voo);
  setTimeout(() => voo.remove(), 1100);
}

/** Curtir / descurtir uma data ou estalagem. Tocar de novo desfaz. */
export function ReacaoBotoes({
  tipo,
  alvoId,
  eventoId,
  placar,
  rotulo,
  desativado,
}: {
  tipo: "data" | "estalagem";
  alvoId: string;
  eventoId: string;
  placar: Placar;
  rotulo: string;
  desativado?: boolean;
}) {
  const [estado, acao, enviando] = useActionState(reagir, {});

  const botao = (valor: 1 | -1) => {
    const ativo = placar.minha === valor;
    const Icone = valor === 1 ? ThumbsUp : ThumbsDown;
    const contagem = valor === 1 ? placar.curtidas : placar.descurtidas;
    return (
      <form action={acao} className="relative">
        <input type="hidden" name="tipo" value={tipo} />
        <input type="hidden" name="alvo" value={alvoId} />
        <input type="hidden" name="evento" value={eventoId} />
        <input type="hidden" name="valor" value={valor} />
        <input type="hidden" name="atual" value={placar.minha ?? 0} />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={enviando || desativado}
          aria-pressed={ativo}
          onClick={(e) => animarReacao(e, valor, ativo)}
          aria-label={`${valor === 1 ? "Curtir" : "Descurtir"} ${rotulo} (${contagem})`}
          className={cn(
            "min-w-16",
            ativo &&
              valor === 1 &&
              "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
            ativo && valor === -1 && "border-alert bg-alert text-white hover:bg-alert/90 hover:text-white",
          )}
        >
          <Icone aria-hidden />
          {contagem}
        </Button>
      </form>
    );
  };

  return (
    <div className="flex items-center gap-2">
      {botao(1)}
      {botao(-1)}
      <span className="text-sm text-muted-foreground" aria-label={`Saldo ${placar.saldo}`}>
        saldo {placar.saldo > 0 ? `+${placar.saldo}` : placar.saldo}
      </span>
      {estado.erro && (
        <span role="alert" className="text-sm text-alert">
          {estado.erro}
        </span>
      )}
    </div>
  );
}
