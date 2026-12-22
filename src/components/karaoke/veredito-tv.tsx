"use client";

import { type ReactNode, useEffect } from "react";

import { type Colocado, fraseDoRobo, ranking } from "@/lib/karaoke/plateia";
import { type Noite, nomesDosCantores, type Pedido } from "@/lib/karaoke/regras";

/** O robô da taverna: caneca de lata com olhos de vela. */
function Robo({ surdo }: { surdo?: boolean }) {
  return (
    <svg className="tv-robo" viewBox="0 0 120 120" role="img" aria-label="Robô da taverna">
      <path d="M60 22V10" stroke="#8a5222" strokeWidth="4" />
      <circle cx="60" cy="8" r="6" fill="#f2a541" />
      <rect x="22" y="24" width="76" height="62" rx="12" fill="#9b8c74" stroke="#3a210c" strokeWidth="4" />
      <rect x="6" y="44" width="14" height="24" rx="5" fill={surdo ? "#5b5145" : "#f2a541"} stroke="#3a210c" strokeWidth="3" />
      <rect x="100" y="44" width="14" height="24" rx="5" fill={surdo ? "#5b5145" : "#f2a541"} stroke="#3a210c" strokeWidth="3" />
      <circle cx="44" cy="48" r="10" fill="#1d1611" />
      <circle cx="76" cy="48" r="10" fill="#1d1611" />
      <circle className="tv-robo-olho" cx="44" cy="48" r="5" fill="#f2a541" />
      <circle className="tv-robo-olho" cx="76" cy="48" r="5" fill="#f2a541" />
      <rect x="40" y="66" width="40" height="10" rx="3" fill="#1d1611" />
      <path d="M50 66v10M60 66v10M70 66v10" stroke="#f2a541" strokeWidth="2" />
      <path d="M34 90h52l6 26H28z" fill="#8a5222" stroke="#3a210c" strokeWidth="4" />
    </svg>
  );
}

export function ListaRanking({ colocados, destaque }: { colocados: Colocado[]; destaque?: string }) {
  return (
    <ol className="tv-ranking">
      {colocados.map((c, i) => (
        <li key={c.chave} className={c.pedido.id === destaque ? "tv-ranking-novo" : ""}>
          <span>{i + 1}º</span>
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

/** Depois da música: tambores com a votação aberta, nota do robô, ajuste da galera e frase de impacto. */
export function Veredito({ pedido, noite, restante, tomates, rosto, onVirou, onSeguir }: Props) {
  const nota = pedido.nota;
  // Fim do suspense ou do veredito: pergunta na hora, sem esperar a próxima consulta.
  const virou = restante != null && (restante === 0 || (!nota && restante <= 10));
  useEffect(() => {
    if (!virou) return;
    const t = setTimeout(onVirou, 250);
    return () => clearTimeout(t);
  }, [virou, onVirou]);

  if (!nota) {
    return (
      <section className="tv-centro">
        <Robo />
        <h1 className="tv-titulo tv-tambores">Rufem os tambores…</h1>
        <p className="tv-texto">
          Última chance: <b>gostei</b> ou <b>não gostei</b>, no celular.
        </p>
        <p className="tv-contagem">{Math.max(0, (restante ?? 10) - 10) || "…"}</p>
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
          <Robo surdo={nota.final == null} />
          {rosto}
          <div>
            <p className="tv-olho">Veredito do robô da taverna</p>
            <p className="tv-nome">{nomesDosCantores(pedido.cantores)}</p>
          </div>
        </div>
        {nota.final == null ? (
          <p className="tv-texto">{votos ? `Sem nota do robô. A galera: ${galera}.` : "Sem nota do robô nesta música."}</p>
        ) : (
          <>
            <p className="tv-nota">
              {nota.final}
              <span>/100</span>
            </p>
            <p className="tv-texto">
              Robô {nota.robo}
              {votos ? ` · galera ${nota.ajuste > 0 ? "+" : ""}${nota.ajuste} (${galera})` : " · a galera não votou"}
            </p>
          </>
        )}
        <h1 className="tv-titulo tv-impacto">“{fraseDoRobo(pedido.id, nota.final, tomates)}”</h1>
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
