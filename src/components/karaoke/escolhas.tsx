"use client";

import { ArrowLeft, Search } from "lucide-react";
import { useState } from "react";

import { Avatar } from "@/components/personagem/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { semAcento } from "@/lib/chat";
import { type Cantor, type Musica, tempoCurto } from "@/lib/karaoke/regras";

import type { PessoaCantora } from "./painel-karaoke";

/** Busca por nome ou link do YouTube, com um trecho para ouvir antes de decidir. */
export function EscolherMusica({
  maisCantadas,
  ocupado,
  onEscolher,
}: {
  maisCantadas: Musica[];
  ocupado: boolean;
  onEscolher: (m: Musica) => void;
}) {
  const [texto, setTexto] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [resultado, setResultado] = useState<{ musicas: Musica[]; aviso?: string } | null>(null);
  const [ouvindo, setOuvindo] = useState<string | null>(null);

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setBuscando(true);
    setOuvindo(null);
    try {
      const r = await fetch(`/api/karaoke/buscar?q=${encodeURIComponent(texto)}`);
      const d = await r.json();
      setResultado(r.ok ? d : { musicas: [], aviso: d.erro });
    } catch {
      setResultado({ musicas: [], aviso: "Sem internet. Tente de novo." });
    }
    setBuscando(false);
  }

  const lista = resultado?.musicas ?? maisCantadas;
  return (
    <>
      <form onSubmit={buscar} className="flex flex-col gap-1.5">
        <Label htmlFor="busca-musica">Nome da música ou link do YouTube</Label>
        <div className="flex gap-2">
          <Input
            id="busca-musica"
            type="search"
            enterKeyHint="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Evidências, Chitãozinho"
            maxLength={300}
            className="min-w-0 flex-1"
          />
          <Button type="submit" size="icon" aria-label="Buscar" disabled={buscando}>
            <Search aria-hidden />
          </Button>
        </div>
      </form>
      <p role="status" className="text-sm text-muted-foreground">
        {buscando
          ? "Procurando no baú de partituras…"
          : (resultado?.aviso ??
            (resultado ? "" : maisCantadas.length ? "As mais cantadas do grupo:" : "A busca já procura versões de karaokê, com a letra na tela."))}
      </p>
      <ul className="flex flex-col gap-3">
        {lista.map((m) => (
          <li key={m.video_id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3">
            <div>
              <p className="font-bold break-words">{m.titulo}</p>
              <p className="text-sm break-words text-muted-foreground">
                {[m.canal_video, tempoCurto(m.duracao)].filter(Boolean).join(" · ")}
              </p>
            </div>
            {ouvindo === m.video_id && (
              <iframe
                title={`Trecho de ${m.titulo}`}
                src={`https://www.youtube.com/embed/${m.video_id}?autoplay=1&playsinline=1&rel=0`}
                allow="autoplay; encrypted-media"
                className="aspect-video w-full rounded-lg border-0"
              />
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={ocupado} onClick={() => onEscolher(m)}>
                Quero essa
              </Button>
              <Button variant="outline" onClick={() => setOuvindo(ouvindo === m.video_id ? null : m.video_id)}>
                {ouvindo === m.video_id ? "Fechar trecho" : "Ouvir um trecho"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

type Escolhido = Pick<Cantor, "pessoa_id" | "nome">;

/** Um cantor ou um dueto: gente do grupo, da família ou um convidado com o nome digitado. */
export function EscolherCantores({
  titulo,
  pessoas,
  iniciais,
  textoBotao,
  ocupado,
  onConfirmar,
  onVoltar,
}: {
  titulo: string;
  pessoas: PessoaCantora[];
  iniciais: Escolhido[];
  textoBotao: string;
  ocupado: boolean;
  onConfirmar: (c: Escolhido[]) => void;
  onVoltar?: () => void;
}) {
  const [escolhidos, setEscolhidos] = useState<Escolhido[]>(() =>
    iniciais.map(({ pessoa_id, nome }) => ({ pessoa_id, nome })),
  );
  const [filtro, setFiltro] = useState("");
  const [convidado, setConvidado] = useState("");
  const cheio = escolhidos.length >= 2;

  const alternar = (p: PessoaCantora) =>
    setEscolhidos((l) =>
      l.some((c) => c.pessoa_id === p.id)
        ? l.filter((c) => c.pessoa_id !== p.id)
        : l.length >= 2
          ? l
          : [...l, { pessoa_id: p.id, nome: p.nome }],
    );
  const somarConvidado = () => {
    const nome = convidado.trim();
    if (!nome || cheio) return;
    setEscolhidos((l) => [...l, { pessoa_id: null, nome }]);
    setConvidado("");
  };

  const visiveis = pessoas.filter((p) => semAcento(p.nome).includes(semAcento(filtro.trim())));
  return (
    <>
      {onVoltar && (
        <Button variant="ghost" size="sm" className="self-start" onClick={onVoltar}>
          <ArrowLeft aria-hidden /> Outra música
        </Button>
      )}
      <p className="font-bold break-words">{titulo}</p>
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {escolhidos.length === 0 && <span className="text-sm text-muted-foreground">Escolha quem canta. Duas pessoas fazem um dueto.</span>}
        {escolhidos.map((c, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Tirar ${c.nome}`}
            onClick={() => setEscolhidos((l) => l.filter((_, j) => j !== i))}
            className="rounded-full border border-gold bg-gold/15 px-3 py-1.5 text-sm font-bold"
          >
            {c.nome} <span aria-hidden>✕</span>
          </button>
        ))}
      </div>
      <Button size="lg" disabled={ocupado || escolhidos.length === 0} onClick={() => onConfirmar(escolhidos)}>
        {textoBotao}
      </Button>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="convidado">Convidado sem cadastro</Label>
        <div className="flex gap-2">
          <Input
            id="convidado"
            value={convidado}
            maxLength={40}
            placeholder="Nome de quem vai cantar"
            onChange={(e) => setConvidado(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              somarConvidado();
            }}
            className="min-w-0 flex-1"
          />
          <Button variant="outline" disabled={!convidado.trim() || cheio} onClick={somarConvidado}>
            Incluir
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="filtro-pessoas">Gente da Taverna</Label>
        {pessoas.length > 8 && (
          <Input id="filtro-pessoas" value={filtro} placeholder="Filtrar por nome" onChange={(e) => setFiltro(e.target.value)} />
        )}
        <ul className="grid grid-cols-2 gap-2">
          {visiveis.map((p) => {
            const marcado = escolhidos.some((c) => c.pessoa_id === p.id);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={marcado}
                  disabled={cheio && !marcado}
                  onClick={() => alternar(p)}
                  className={`flex w-full items-center gap-2 rounded-xl border p-2 text-left text-sm disabled:opacity-50 ${marcado ? "border-gold bg-gold/15" : "border-border bg-surface"}`}
                >
                  <Avatar nome={p.nome} avatar={p.avatar} cor={p.cor} foto={p.foto} tamanho={36} />
                  <span className="min-w-0 break-words">{p.nome}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
