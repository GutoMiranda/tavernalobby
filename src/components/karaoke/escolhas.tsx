"use client";

import { ArrowLeft, Music, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/personagem/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { semAcento } from "@/lib/chat";
import { type Cantor, idDoYoutube, type Musica, type NomeSugerido, tempoCurto, tipoDaVersao } from "@/lib/karaoke/regras";

import type { PessoaCantora } from "./painel-karaoke";

type Sugestoes = { nomes: NomeSugerido[]; musicas: Musica[] };
const SELO = {
  karaoke: <b className="mr-1.5 text-gold">Karaokê</b>,
  letra: <b className="mr-1.5 text-gold">Com letra</b>,
  outra: null,
};
const SEM_SUGESTOES: Sugestoes = { nomes: [], musicas: [] };

/** Busca por nome (com opções enquanto digita) ou link do YouTube, com um trecho para ouvir antes de decidir. */
export function EscolherMusica({
  ocupado,
  onEscolher,
}: {
  ocupado: boolean;
  onEscolher: (m: Musica) => void;
}) {
  const [texto, setTexto] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [resultado, setResultado] = useState<{ musicas: Musica[]; aviso?: string } | null>(null);
  const [sugestoes, setSugestoes] = useState(SEM_SUGESTOES);
  const [ouvindo, setOuvindo] = useState<string | null>(null);
  /** Só a última busca vale: respostas atrasadas são descartadas. */
  const vez = useRef(0);

  async function buscar(termo: string) {
    if (!termo.trim()) return;
    const minha = ++vez.current;
    setBuscando(true);
    setOuvindo(null);
    let novo: { musicas: Musica[]; aviso?: string };
    try {
      const r = await fetch(`/api/karaoke/buscar?q=${encodeURIComponent(termo)}`);
      const d = await r.json();
      novo = r.ok ? d : { musicas: [], aviso: d.erro };
    } catch {
      novo = { musicas: [], aviso: "Sem internet. Tente de novo." };
    }
    if (minha !== vez.current) return;
    setResultado(novo);
    setBuscando(false);
  }

  function digitar(novo: string) {
    vez.current++;
    setTexto(novo);
    setBuscando(false);
    setResultado(null);
    // Link colado não precisa do botão: já mostra a música.
    if (idDoYoutube(novo)) void buscar(novo);
  }

  // Opções enquanto digita. Não usam a busca do YouTube, que é limitada a 100 por dia.
  const digitado = texto.trim();
  const completar = !resultado && !buscando && digitado.length >= 2 && !/youtu|https?:/i.test(digitado);
  useEffect(() => {
    if (!completar) return;
    const controle = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/karaoke/sugestoes?q=${encodeURIComponent(digitado)}`, { signal: controle.signal });
        if (r.ok) setSugestoes(await r.json());
      } catch {
        // Sem sugestões, a busca pelo botão continua funcionando.
      }
    }, 250);
    return () => {
      clearTimeout(t);
      controle.abort();
    };
  }, [completar, digitado]);

  const escolherNome = (n: NomeSugerido) => {
    const termo = `${n.titulo} ${n.artista}`;
    setTexto(termo);
    void buscar(termo);
  };

  const prontas = sugestoes.musicas.slice(0, 4);
  const lista = resultado?.musicas ?? (completar ? prontas : []);
  const nomes = completar ? sugestoes.nomes : [];
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void buscar(texto);
        }}
        className="flex flex-col gap-1.5"
      >
        <Label htmlFor="busca-musica">Nome da música ou link do YouTube</Label>
        <div className="flex gap-2">
          <Input
            id="busca-musica"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={texto}
            onChange={(e) => digitar(e.target.value)}
            placeholder="Evidências, Chitãozinho"
            maxLength={300}
            className="min-w-0 flex-1"
          />
          <Button type="submit" size="icon" aria-label="Buscar" disabled={buscando}>
            <Search aria-hidden />
          </Button>
        </div>
      </form>
      {nomes.length > 0 && (
        <ul aria-label="Sugestões de músicas" className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface">
          {nomes.map((n) => (
            <li key={`${n.titulo}|${n.artista}`} className="border-b border-border last:border-b-0">
              <button
                type="button"
                onClick={() => escolherNome(n)}
                className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-gold/15 focus-visible:bg-gold/15"
              >
                {n.capa ? (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura pronta do Deezer
                  <img src={n.capa} alt="" width={40} height={40} loading="lazy" referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-gold/15 text-gold">
                    <Music className="size-4" aria-hidden />
                  </span>
                )}
                <span className="min-w-0 break-words">
                  <b>{n.titulo}</b> <span className="text-sm text-muted-foreground">{n.artista}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {buscando
          ? "Procurando no baú de partituras…"
          : resultado
            ? (resultado.aviso ?? "")
            : completar
              ? prontas.length
                ? "Prontas para cantar:"
                : nomes.length
                  ? "Toque numa música para ver as versões de karaokê."
                  : "Toque na lupa para procurar versões de karaokê."
              : "A busca mostra primeiro as versões de karaokê e as que têm só a letra."}
      </p>
      <ul className="flex flex-col gap-3">
        {lista.map((m) => (
          <li key={m.video_id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3">
            <div className="flex items-start gap-3">
              <button
                type="button"
                aria-label={`Ouvir um trecho de ${m.titulo}`}
                onClick={() => setOuvindo(ouvindo === m.video_id ? null : m.video_id)}
                className="relative w-28 shrink-0 overflow-hidden rounded-lg border border-border bg-black"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura pronta do YouTube */}
                <img
                  src={`https://i.ytimg.com/vi/${m.video_id}/mqdefault.jpg`}
                  alt=""
                  width={320}
                  height={180}
                  loading="lazy"
                  className="aspect-video w-full object-cover"
                />
                {m.duracao && (
                  <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-xs font-bold text-white">{tempoCurto(m.duracao)}</span>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p className="font-bold break-words">{m.titulo}</p>
                <p className="text-sm break-words text-muted-foreground">
                  {SELO[tipoDaVersao(m.titulo) ?? "outra"]}
                  {m.canal_video}
                </p>
              </div>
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
