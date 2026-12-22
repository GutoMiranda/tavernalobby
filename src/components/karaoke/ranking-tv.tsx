"use client";

import { useEffect, useState } from "react";

import { Avatar } from "@/components/personagem/avatar";
import { type Colocado, FRASE_RANKING_VAZIO, FRASES_DO_RANKING } from "@/lib/karaoke/plateia";

import { Jurado } from "./jurado-tv";
import { ListaRanking } from "./veredito-tv";

/** Quando o primeiro lugar aparece: até lá o bardo faz suspense. */
const REVELOU = 4400;

/** Ranking animado, chamado pelo celular do anfitrião (decisão 159). */
export function RankingAnimado({ colocados, onFechar }: { colocados: Colocado[]; onFechar: () => void }) {
  const [revelou, setRevelou] = useState(false);
  const [frase] = useState(() => FRASES_DO_RANKING[Math.floor(Math.random() * FRASES_DO_RANKING.length)]);
  useEffect(() => {
    const t = setTimeout(() => setRevelou(true), REVELOU);
    return () => clearTimeout(t);
  }, []);

  const vazio = colocados.length === 0;
  const degraus = [2, 1, 3].filter((lugar) => colocados[lugar - 1]);
  const resto = colocados.slice(3, 8);
  return (
    <section className="tv-podio-cena">
      {!vazio && revelou && (
        <div className="tv-podio-moedas" aria-hidden>
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37) % 97}%`, animationDelay: `${((i * 53) % 34) / 10}s` }}>
              {i % 4 === 3 ? "👑" : "🪙"}
            </span>
          ))}
        </div>
      )}
      <div>
        <h1 className="tv-titulo">Ranking da noite</h1>
        <p className="tv-podio-frase">{vazio ? FRASE_RANKING_VAZIO : revelou ? `“${frase}”` : "E os lugares de honra são…"}</p>
      </div>
      <div className="tv-podio-corpo">
        <Jurado humor={vazio ? "surdo" : revelou ? "lenda" : "tambores"} grande={false} />
        {!vazio && (
          <div className="tv-podio">
            {degraus.map((lugar) => {
              const c = colocados[lugar - 1];
              const cantor = c.pedido.cantores[0];
              return (
                <div key={c.chave} className={`tv-podio-${lugar}`}>
                  <div className="tv-podio-quem">
                    {lugar === 1 && (
                      <span className="tv-podio-coroa" aria-hidden>
                        👑
                      </span>
                    )}
                    <Avatar nome={c.nome} avatar={cantor?.avatar} cor={cantor?.cor} foto={cantor?.foto} tamanho={72} className="mx-auto" />
                    <p className="tv-podio-nome">{c.nome}</p>
                  </div>
                  <div className="tv-podio-degrau">
                    <b>{c.nota}</b>
                    <span>{lugar}º lugar</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {resto.length > 0 && (
          <aside className="tv-pergaminho tv-podio-resto">
            <ListaRanking colocados={resto} inicio={4} />
          </aside>
        )}
      </div>
      <button type="button" className="tv-botao tv-botao-menor" onClick={onFechar} autoFocus>
        Voltar
      </button>
    </section>
  );
}
