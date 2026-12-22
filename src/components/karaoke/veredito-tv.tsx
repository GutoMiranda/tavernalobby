"use client";

import { type ReactNode, useEffect } from "react";

import { type Colocado, fraseDoRobo, ranking } from "@/lib/karaoke/plateia";
import { type Noite, nomesDosCantores, type Pedido } from "@/lib/karaoke/regras";

import { humorDaNota, Jurado } from "./jurado-tv";

/** Segundos que a nota fica na tela. O banco usa o mesmo valor (migração 41). */
const NOTA_NA_TELA = 15;

export function ListaRanking({ colocados, destaque, inicio = 1 }: { colocados: Colocado[]; destaque?: string; inicio?: number }) {
  return (
    <ol className="tv-ranking">
      {colocados.map((c, i) => (
        <li key={c.chave} className={c.pedido.id === destaque ? "tv-ranking-novo" : ""}>
          <span>{i + inicio}º</span>
          <b>{c.nome}</b>
          <span className="tv-ranking-nota">{c.nota}</span>
        </li>
      ))}
    </ol>
  );
}

type Props = {
  pedido: Pedido;
  noite: Noite;
  restante: number | null;
  tomates: number;
  rosto: ReactNode;
  onVirou: () => void;
  onSeguir: () => void;
};

/** Depois da música: tambores com a votação aberta, nota do bardo, ajuste da galera e frase de impacto. */
export function Veredito({ pedido, noite, restante, tomates, rosto, onVirou, onSeguir }: Props) {
  const nota = pedido.nota;
  // Fim do suspense ou do veredito: pergunta na hora, sem esperar a próxima consulta.
  const virou = restante != null && (restante === 0 || (!nota && restante <= NOTA_NA_TELA));
  useEffect(() => {
    if (!virou) return;
    const t = setTimeout(onVirou, 250);
    return () => clearTimeout(t);
  }, [virou, onVirou]);

  if (!nota) {
    return (
      <section className="tv-centro">
        <Jurado humor="tambores" />
        <h1 className="tv-titulo tv-tambores">Rufem os tambores…</h1>
        <p className="tv-texto">
          Última chance: <b>gostei</b> ou <b>não gostei</b>, no celular.
        </p>
        <p className="tv-contagem">{Math.max(0, (restante ?? 0) - NOTA_NA_TELA) || "…"}</p>
      </section>
    );
  }

  const votos = nota.gostei + nota.nao_gostei;
  const colocados = ranking(noite).slice(0, 5);
  const galera = `${nota.gostei} gostei, ${nota.nao_gostei} não gostei`;
  return (
    <section className="tv-duas tv-veredito">
      <div>
        <div className="tv-veredito-topo">
          <Jurado humor={humorDaNota(nota.final)} />
          <div>
            <div className="tv-veredito-quem">
              {rosto}
              <div>
                <p className="tv-olho">Veredito do bardo da taverna</p>
                <p className="tv-nome">{nomesDosCantores(pedido.cantores)}</p>
              </div>
            </div>
            {nota.final == null ? (
              <p className="tv-texto">{votos ? `Sem nota do bardo. A galera: ${galera}.` : "Sem nota do bardo nesta música."}</p>
            ) : (
              <>
                <p className="tv-nota">
                  {nota.final}
                  <span>/100</span>
                </p>
                <p className="tv-texto">
                  Bardo {nota.robo}
                  {votos ? ` · galera ${nota.ajuste > 0 ? "+" : ""}${nota.ajuste} (${galera})` : " · a galera não votou"}
                </p>
              </>
            )}
          </div>
        </div>
        <h1 className="tv-titulo tv-impacto">“{fraseDoRobo(noite.id, noite.cantadas.length, nota.final, tomates)}”</h1>
        <button type="button" className="tv-botao tv-botao-menor" onClick={onSeguir} autoFocus>
          Continuar
        </button>
      </div>
      {colocados.length > 0 && (
        <aside className="tv-pergaminho tv-pergaminho-lista">
          <p className="tv-olho">Ranking da noite</p>
          <ListaRanking colocados={colocados} destaque={pedido.id} />
        </aside>
      )}
    </section>
  );
}
