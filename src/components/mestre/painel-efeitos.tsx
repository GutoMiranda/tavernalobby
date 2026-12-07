"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BLOCOS_EFEITOS,
  CHAVE_EFEITOS,
  type ConfigEfeitos,
  EFEITOS,
  EFEITOS_PADRAO,
  lerEfeitos,
  NOMES_EFEITOS,
  type NomeEfeito,
} from "@/lib/efeitos";

/** Testar variações dos efeitos só neste aparelho; o padrão de todos fica em src/lib/efeitos.ts. */
export function PainelEfeitos() {
  const [config, setConfig] = useState<ConfigEfeitos>(EFEITOS_PADRAO);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    setConfig(lerEfeitos(localStorage.getItem(CHAVE_EFEITOS)));
    setCarregado(true);
  }, []);

  function aplicar(nova: ConfigEfeitos) {
    setConfig(nova);
    const diferentes = Object.fromEntries(
      NOMES_EFEITOS.filter((n) => nova[n] !== EFEITOS_PADRAO[n]).map((n) => [n, nova[n]]),
    );
    if (Object.keys(diferentes).length) localStorage.setItem(CHAVE_EFEITOS, JSON.stringify(diferentes));
    else localStorage.removeItem(CHAVE_EFEITOS);
    for (const n of NOMES_EFEITOS) document.documentElement.setAttribute(`data-efeito-${n}`, String(nova[n]));
  }

  const mudouAlgo = NOMES_EFEITOS.some((n) => config[n] !== EFEITOS_PADRAO[n]);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Efeitos visuais</CardTitle>
          <CardDescription>
            Teste aqui outra variação de cada efeito, e combine como quiser. A escolha vale{" "}
            <strong>só neste aparelho</strong> e na hora (alguns efeitos aparecem ao abrir a próxima tela); os demais
            membros continuam vendo o padrão. Gostou de uma combinação? Peça para ela virar o padrão de todos.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={!carregado || !mudouAlgo}
            onClick={() => aplicar(EFEITOS_PADRAO)}
          >
            Voltar ao padrão do site
          </Button>
          <span className="text-sm text-muted-foreground" role="status" aria-live="polite">
            {mudouAlgo ? "Este aparelho está com variações de teste." : "Este aparelho está no padrão do site."}
          </span>
        </CardContent>
      </Card>
      {(Object.keys(BLOCOS_EFEITOS) as (keyof typeof BLOCOS_EFEITOS)[]).map((bloco) => (
        <section key={bloco} className="flex flex-col gap-3" aria-labelledby={`bloco-${bloco}`}>
          <h2 id={`bloco-${bloco}`} className="font-display text-2xl font-semibold text-wood">
            {BLOCOS_EFEITOS[bloco]}
          </h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {NOMES_EFEITOS.filter((n) => EFEITOS[n].bloco === bloco).map((nome) => (
              <CardEfeito
                key={nome}
                nome={nome}
                valor={String(config[nome])}
                onEscolher={(v) => aplicar({ ...config, [nome]: v } as ConfigEfeitos)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function CardEfeito({ nome, valor, onEscolher }: { nome: NomeEfeito; valor: string; onEscolher: (v: string) => void }) {
  const efeito = EFEITOS[nome];
  const padrao = String(EFEITOS_PADRAO[nome]);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{efeito.nome}</CardTitle>
        <CardDescription>{efeito.descricao}</CardDescription>
      </CardHeader>
      <CardContent>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{efeito.nome}</legend>
          {Object.entries(efeito.variacoes).map(([id, rotulo]) => (
            <label
              key={id}
              className="flex cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2 has-[:checked]:border-gold has-[:checked]:bg-gold/10"
            >
              <input
                type="radio"
                name={`efeito-${nome}`}
                value={id}
                checked={valor === id}
                onChange={() => onEscolher(id)}
                className="size-4 accent-[var(--gold)]"
              />
              <span className="flex-1">{rotulo}</span>
              {id === padrao && <span className="text-xs text-muted-foreground">padrão</span>}
            </label>
          ))}
        </fieldset>
      </CardContent>
    </Card>
  );
}
