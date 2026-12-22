"use client";

import { ArrowDown, ArrowUp, Mic, Music, Pause, Play, Plus, SkipForward, Smartphone, Trash2, Tv, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Dica } from "@/components/dica";
import { Gaveta } from "@/components/gaveta";
import { Avatar } from "@/components/personagem/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { vibrar } from "@/lib/efeitos";
import { mensagemErro } from "@/lib/erros";
import { bardoNoCelular, ranking } from "@/lib/karaoke/plateia";
import {
  type Cantor,
  codigoValido,
  esperaEmMinutos,
  type Musica,
  type Noite,
  nomesDosCantores,
  type Pedido,
  tempoCurto,
} from "@/lib/karaoke/regras";
import { createClient } from "@/lib/supabase/client";

import { useCanalDaNoite } from "./canal";
import { EscolherCantores, EscolherMusica } from "./escolhas";
import { EscolherMicrofone, Passos, type QualMicrofone, useQualMicrofone } from "./escolher-microfone";
import { MicrofoneCelular } from "./microfone-celular";
import { Jurado } from "./jurado-tv";
import { PlateiaNoCelular, RankingNoCelular } from "./plateia";
import { RoboAtento } from "./robo-atento";

export type PessoaCantora = {
  id: string;
  nome: string;
  avatar: string | null;
  cor: string | null;
  foto: string | null;
};

type Props = {
  euId: string;
  mestre: boolean;
  pessoas: PessoaCantora[];
  noiteInicial: Noite | null;
  codigoTv: string | null;
  indisponivel: boolean;
};

/** O que está aberto na gaveta. */
type Aberto =
  | { tipo: "pedir" }
  | { tipo: "musica"; pedido: Pedido }
  | { tipo: "cantores"; pedido?: Pedido; musica?: Musica }
  | { tipo: "microfone"; pedido: string; titulo: string; novo?: boolean };

export function PainelKaraoke({ euId, mestre, pessoas, noiteInicial, codigoTv, indisponivel }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [noite, setNoite] = useState(noiteInicial);
  const [codigo, setCodigo] = useState(codigoTv);
  const [aberto, setAbertoCru] = useState<Aberto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);
  const consulta = useRef(0);
  const noiteRef = useRef(noite);
  useEffect(() => {
    noiteRef.current = noite;
  });
  const { escolhas, escolher } = useQualMicrofone();
  const [micAberto, setMicAberto] = useState(false);
  const abrirMic = useRef<(() => void) | null>(null);
  // Abrir algo novo limpa o recado anterior; fechar mantém o "Na fila!".
  const setAberto = (novo: Aberto | null) => {
    if (novo) setAviso(null);
    setAbertoCru(novo);
  };

  const atualizar = useCallback(async () => {
    const n = ++consulta.current;
    const { data, error } = await supabase.rpc("karaoke_estado");
    if (!error && n === consulta.current) setNoite((data as Noite | null) ?? null);
  }, [supabase]);
  const avisarTodos = useCanalDaNoite(noite?.canal, atualizar);

  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && atualizar(), noite ? 8000 : 20_000);
    const voltou = () => document.visibilityState === "visible" && atualizar();
    document.addEventListener("visibilitychange", voltou);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", voltou);
    };
  }, [atualizar, noite]);

  /** Chama uma função do banco, conta para a TV e os outros celulares e mostra o resultado. */
  const chamar = useCallback(
    async (funcao: string, parametros: object, ok?: string) => {
      setOcupado(true);
      setAviso(null);
      const { data, error } = await supabase.rpc(funcao, parametros);
      if (error) setAviso({ texto: mensagemErro(error), erro: true });
      else {
        avisarTodos();
        vibrar();
        if (ok) setAviso({ texto: ok });
      }
      await atualizar();
      setOcupado(false);
      return { certo: !error, data: data as unknown };
    },
    [supabase, avisarTodos, atualizar],
  );
  const fazer: Fazer = useCallback(async (...pedido) => (await chamar(...pedido)).certo, [chamar]);

  const ouvidoMudou = useCallback(() => {
    avisarTodos();
    void atualizar();
  }, [avisarTodos, atualizar]);

  const bardo = bardoNoCelular(noite);
  const mando = !!noite && (mestre || noite.anfitriao_id === euId);
  const meu = (p: Pedido) => mando || p.pedido_por === euId;
  const canto = (p: Pedido) => p.cantores.some((c) => c.pessoa_id === euId);

  // Vibra quando chega a vez e quando falta uma música.
  const atual = noite?.atual ?? null;
  // Este celular é o microfone da música do palco?
  const minhaMusica = !!atual && atual.status !== "veredito" && (canto(atual) || atual.pedido_por === euId);
  const souMicrofone = minhaMusica && escolhas[atual.id] === "celular";
  const proxima = noite?.fila.find((p) => !p.problema);
  const minhaVez = !!atual && atual.status === "chamando" && (canto(atual) || atual.pedido_por === euId);
  const souProximo = !!atual && !!proxima && (canto(proxima) || proxima.pedido_por === euId);
  useEffect(() => {
    if (minhaVez) navigator.vibrate?.([300, 120, 300, 120, 500]);
  }, [minhaVez, atual?.id]);
  useEffect(() => {
    if (souProximo) navigator.vibrate?.(200);
  }, [souProximo, proxima?.id]);

  async function liberar(c: string) {
    if (await fazer("karaoke_liberar_tv", { p_code: c }, "TV liberada! O palco é de vocês.")) {
      setCodigo(null);
      router.replace("/karaoke", { scroll: false });
    }
  }

  async function confirmarCantores(cantores: Pick<Cantor, "pessoa_id" | "nome">[]) {
    if (aberto?.tipo !== "cantores") return;
    const { pedido, musica } = aberto;
    if (pedido) {
      if (await fazer("karaoke_trocar_cantores", { p_entry: pedido.id, p_singers: cantores }, "Cantor trocado.")) setAberto(null);
      return;
    }
    const { certo, data } = await chamar("karaoke_pedir", {
      p_video_id: musica!.video_id,
      p_title: musica!.titulo,
      p_video_channel: musica!.canal_video,
      p_duration: musica!.duracao,
      p_singers: cantores,
    });
    // A música já está na fila: fechar a pergunta do microfone não perde o pedido.
    if (certo) setAberto(typeof data === "string" ? { tipo: "microfone", pedido: data, titulo: musica!.titulo, novo: true } : null);
  }

  async function musicaEscolhida(m: Musica) {
    if (aberto?.tipo === "musica") {
      const certo = await fazer(
        "karaoke_trocar_musica",
        {
          p_entry: aberto.pedido.id,
          p_video_id: m.video_id,
          p_title: m.titulo,
          p_video_channel: m.canal_video,
          p_duration: m.duracao,
        },
        "Música trocada, no mesmo lugar da fila.",
      );
      if (certo) setAberto(null);
    } else {
      setAberto({ tipo: "cantores", musica: m });
    }
  }

  const mensagem = (
    <p role="status" aria-live="polite" className="min-h-5 text-sm">
      {aviso && <span className={aviso.erro ? "font-semibold text-alert" : "text-bottle"}>{aviso.texto}</span>}
    </p>
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold tracking-[0.2em] text-gold uppercase">Karaokê · palco na TV</p>
          <h1 className="font-display text-4xl leading-none font-bold text-wood sm:text-5xl">Noite de karaokê</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            A TV vira o palco e o seu celular, o controle.
            <Dica>
              A TV não usa conta nenhuma: ela mostra um código e um membro libera por aqui. O acesso vale só para a noite
              e pode ser cortado a qualquer momento.
            </Dica>
          </p>
          {!indisponivel && (
            <p aria-live="polite" className="mt-3 w-fit rounded-2xl rounded-br-none border border-border bg-surface/80 px-4 py-2 font-bold">
              {bardo.fala}
            </p>
          )}
        </div>
        <div className="shrink-0 [--u:5.5px] sm:[--u:8px]">
          <Jurado humor={bardo.humor} grande={false} />
        </div>
      </header>

      {!aberto && mensagem}

      {indisponivel && (
        <Card className="px-6 text-center">O palco ainda está sendo montado. Volte daqui a pouco.</Card>
      )}

      {codigo && !indisponivel && (
        <Card moldura="verde">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tv className="text-gold" aria-hidden /> Liberar esta TV?
            </CardTitle>
            <CardDescription>
              Confira se o código é o mesmo que aparece na TV à sua frente.
              {!noite && " Você será o Bardo-mor · anfitrião da noite."}
              {noite?.tv_ligada && " Ela toma o lugar da TV que está ligada agora."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-center font-display text-5xl font-bold tracking-[0.15em] text-wood">
              {codigo.slice(0, 3)} {codigo.slice(3)}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button size="lg" disabled={ocupado} onClick={() => liberar(codigo)}>
                Liberar esta TV
              </Button>
              <Button size="lg" variant="outline" onClick={() => setCodigo(null)}>
                Não é a minha
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {!noite && !codigo && !indisponivel && <LigarTv ocupado={ocupado} onCodigo={liberar} />}

      {noite && (
        <>
          {!noite.tv_ligada && !codigo && (
            <Card className="gap-3">
              <CardHeader>
                <CardTitle>A TV está desligada</CardTitle>
                <CardDescription>
                  A fila continua guardada. Abra <LinkDaTv /> no navegador da TV e leia o QR code para continuar.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FormCodigo ocupado={ocupado} onCodigo={liberar} />
              </CardContent>
            </Card>
          )}

          <Palco
            atual={atual}
            pausada={noite.pausada}
            posso={!!atual && meu(atual)}
            respondo={!!atual && (meu(atual) || canto(atual))}
            minhaVez={minhaVez}
            ocupado={ocupado}
            temProximo={!!proxima}
            fazer={fazer}
            microfone={
              !minhaMusica
                ? null
                : {
                    celular: souMicrofone,
                    aberto: micAberto,
                    abrir: () => abrirMic.current?.(),
                    escolher: () => setAberto({ tipo: "microfone", pedido: atual.id, titulo: atual.titulo }),
                  }
            }
          />

          {souMicrofone && (
            <MicrofoneCelular
              viva={{ supabase, noite, noiteRef, atualizar, avisarTodos }}
              nome={pessoas.find((p) => p.id === euId)?.nome ?? "celular"}
              comBotao={atual.status === "cantando" || atual.inicio_restante != null}
              abrirPor={abrirMic}
              onAberto={setMicAberto}
              onOutro={() => escolher(atual.id, "outro")}
            />
          )}

          <RoboAtento noite={noite} euId={euId} quieto={souMicrofone || (minhaMusica && aberto?.tipo === "microfone")} onMudou={ouvidoMudou} />

          {atual && (atual.status === "cantando" || atual.status === "veredito") && !canto(atual) && (
            <PlateiaNoCelular key={atual.id} noite={noite} pedido={atual} onVotou={atualizar} />
          )}

          <Button size="lg" className="h-14 text-lg" data-acao-principal onClick={() => setAberto({ tipo: "pedir" })}>
            <Plus className="size-6" aria-hidden /> Pedir uma música
          </Button>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Music className="text-gold" aria-hidden /> Fila de espera
              </CardTitle>
              <CardDescription>
                {noite.fila.length === 0
                  ? "Ninguém na fila. A TV está chamando voluntários."
                  : "Você muda o que pediu. O anfitrião da noite cuida de toda a fila."}
                {noite.rodizio && " Rodízio ligado: quem acabou de cantar espera outra pessoa."}
              </CardDescription>
            </CardHeader>
            {noite.fila.length > 0 && (
              <CardContent className="px-4 sm:px-6">
                <ol className="flex flex-col gap-3">
                  {noite.fila.map((p, i) => (
                    <ItemDaFila
                      key={p.id}
                      pedido={p}
                      posicao={i + 1}
                      ultima={i === noite.fila.length - 1}
                      espera={esperaEmMinutos(noite, i)}
                      destaque={canto(p) || p.pedido_por === euId}
                      posso={meu(p)}
                      mando={mando}
                      ocupado={ocupado}
                      fazer={fazer}
                      onMusica={() => setAberto({ tipo: "musica", pedido: p })}
                      microfone={escolhas[p.id]}
                      onMicrofone={() => setAberto({ tipo: "microfone", pedido: p.id, titulo: p.titulo })}
                      onCantores={() => setAberto({ tipo: "cantores", pedido: p })}
                    />
                  ))}
                </ol>
              </CardContent>
            )}
          </Card>

          <RankingNoCelular colocados={ranking(noite)} canal={mando && noite.tv_ligada ? noite.canal : null} />

          {mando ? (
            <Comando noite={noite} ocupado={ocupado} fazer={fazer} />
          ) : (
            noite.anfitriao && (
              <p className="text-center text-sm text-muted-foreground">Bardo-mor · anfitrião: {noite.anfitriao}</p>
            )
          )}
        </>
      )}

      <Gaveta
        id="gaveta-karaoke"
        titulo={
          aberto?.tipo === "microfone" ? "Qual microfone?" : aberto?.tipo === "cantores" ? "Quem vai cantar?" : aberto?.tipo === "musica" ? "Trocar a música" : "Escolher a música"
        }
        aberta={!!aberto}
        onFechar={() => setAberto(null)}
      >
        <div className="flex flex-col gap-4 p-4">
          {aberto?.tipo === "pedir" && <Passos atual={1} />}
          {aberto?.tipo === "cantores" && aberto.musica && <Passos atual={2} />}
          {aberto?.tipo === "microfone" && aberto.novo && <Passos atual={3} />}
          {aberto && aviso && mensagem}
          {aberto?.tipo === "microfone" && (
            <EscolherMicrofone
              key={aberto.pedido}
              titulo={aberto.novo ? `Na fila: ${aberto.titulo}` : aberto.titulo}
              naVez={atual?.id === aberto.pedido}
              onEscolher={(qual) => escolher(aberto.pedido, qual)}
              onFechar={() => setAberto(null)}
            />
          )}
          {(aberto?.tipo === "pedir" || aberto?.tipo === "musica") && (
            <EscolherMusica ocupado={ocupado} onEscolher={musicaEscolhida} />
          )}
          {aberto?.tipo === "cantores" && (
            <EscolherCantores
              key={aberto.pedido?.id ?? aberto.musica?.video_id}
              titulo={aberto.pedido?.titulo ?? aberto.musica?.titulo ?? ""}
              pessoas={pessoas}
              iniciais={aberto.pedido?.cantores ?? pessoas.filter((p) => p.id === euId).map((p) => ({ pessoa_id: p.id, nome: p.nome }))}
              textoBotao={aberto.pedido ? "Salvar" : "Confirmar e entrar na fila"}
              ocupado={ocupado}
              onConfirmar={confirmarCantores}
              onVoltar={aberto.pedido ? undefined : () => setAberto({ tipo: "pedir" })}
            />
          )}
        </div>
      </Gaveta>
    </div>
  );
}

type Fazer = (funcao: string, parametros: object, ok?: string) => Promise<boolean>;

/** Endereço da TV por extenso, para copiar no controle, e clicável para quem já está no aparelho ligado na TV. */
function LinkDaTv() {
  const [endereco, setEndereco] = useState("/tv");
  useEffect(() => setEndereco(`${window.location.host}/tv`), []);
  return (
    <a href="/tv" target="_blank" rel="noopener" className="font-bold break-all text-wood underline underline-offset-4">
      {endereco}
    </a>
  );
}

function LigarTv({ ocupado, onCodigo }: { ocupado: boolean; onCodigo: (c: string) => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Tv className="text-gold" aria-hidden /> Ligue o palco
        </CardTitle>
        <CardDescription>Serve Smart TV com navegador ou um notebook ligado na TV.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            No navegador da TV, abra <LinkDaTv />.
          </li>
          <li>Aperte OK em “Abrir as portas”.</li>
          <li>Leia o QR code com a câmera do celular, ou digite o código abaixo.</li>
        </ol>
        <FormCodigo ocupado={ocupado} onCodigo={onCodigo} />
      </CardContent>
    </Card>
  );
}

function FormCodigo({ ocupado, onCodigo }: { ocupado: boolean; onCodigo: (c: string) => void }) {
  const [texto, setTexto] = useState("");
  const codigo = codigoValido(texto);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (codigo) onCodigo(codigo);
      }}
    >
      <div className="flex min-w-40 flex-1 flex-col gap-1.5">
        <Label htmlFor="codigo-tv">Código da TV</Label>
        <Input
          id="codigo-tv"
          value={texto}
          onChange={(e) => setTexto(e.target.value.toUpperCase())}
          placeholder="ABC 234"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={8}
          className="text-lg tracking-[0.15em] uppercase"
        />
      </div>
      <Button type="submit" disabled={!codigo || ocupado}>
        Liberar TV
      </Button>
    </form>
  );
}

function Rostos({ cantores, tamanho }: { cantores: Cantor[]; tamanho: number }) {
  return (
    <span className="flex shrink-0 -space-x-3">
      {cantores.map((c, i) => (
        <Avatar key={i} nome={c.nome} avatar={c.avatar} cor={c.cor} tamanho={tamanho} />
      ))}
    </span>
  );
}

function Palco({
  atual,
  pausada,
  posso,
  respondo,
  minhaVez,
  ocupado,
  temProximo,
  fazer,
  microfone,
}: {
  atual: Pedido | null;
  pausada: boolean;
  posso: boolean;
  respondo: boolean;
  minhaVez: boolean;
  ocupado: boolean;
  temProximo: boolean;
  fazer: Fazer;
  /** Só para quem canta ou pediu a música do palco. */
  microfone: { celular: boolean; aberto: boolean; abrir: () => void; escolher: () => void } | null;
}) {
  if (!atual) return null;
  const chamando = atual.status === "chamando";
  const veredito = atual.status === "veredito";
  const responder = (p_resposta: string, ok: string) => fazer("karaoke_responder", { p_entry: atual.id, p_resposta }, ok);
  return (
    <Card moldura={minhaVez ? "verde" : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mic className="text-gold" aria-hidden />
          {minhaVez ? "É a sua vez!" : chamando ? "O palco está chamando" : veredito ? "Hora do veredito" : pausada ? "Pausado" : "No palco agora"}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Rostos cantores={atual.cantores} tamanho={56} />
          <div className="min-w-0">
            <p className="font-display text-2xl leading-tight break-words text-wood">{nomesDosCantores(atual.cantores)}</p>
            <p className="text-sm break-words">{atual.titulo}</p>
          </div>
        </div>
        {chamando && respondo && atual.inicio_restante == null && (
          <div className="flex flex-wrap gap-3">
            {microfone?.celular && !microfone.aberto ? (
              <Button
                size="lg"
                className="h-auto min-h-14 w-full py-3 text-lg leading-tight whitespace-normal"
                disabled={ocupado}
                onClick={() => {
                  // Primeiro o microfone: ele precisa abrir dentro do toque.
                  microfone.abrir();
                  void responder("indo", "A música já vai começar!");
                }}
              >
                <Mic aria-hidden /> Abrir o microfone e cantar
              </Button>
            ) : (
              <Button size="lg" disabled={ocupado} onClick={() => responder("indo", "Corre, que a música já vai começar!")}>
                Estou indo
              </Button>
            )}
            <Button size="lg" variant="outline" disabled={ocupado} onClick={() => responder("mais_tempo", "Mais 30 segundos.")}>
              Mais 30 segundos
            </Button>
            {temProximo && (
              <Button size="lg" variant="outline" disabled={ocupado} onClick={() => responder("passar", "Vez passada.")}>
                Passar a vez
              </Button>
            )}
          </div>
        )}
        {microfone && !microfone.celular && (
          <Button variant="outline" className="h-auto min-h-11 self-start whitespace-normal" onClick={microfone.escolher}>
            <Smartphone aria-hidden /> Cantar com este celular
          </Button>
        )}
        {veredito && (
          <p>
            {!atual.nota
              ? "Rufam os tambores… olhe para a TV!"
              : atual.nota.final == null
                ? "Nenhum celular ouviu esta. Fica sem nota."
                : `Nota ${atual.nota.final}!`}
          </p>
        )}
        {respondo && !veredito && <ModoTimido pedido={atual} ocupado={ocupado} fazer={fazer} />}
        {posso && !veredito && (
          <div className="flex flex-wrap gap-3">
            {!chamando && (
              <Button variant="outline" disabled={ocupado} onClick={() => fazer("karaoke_pausar", { p_pausada: !pausada })}>
                {pausada ? <Play aria-hidden /> : <Pause aria-hidden />}
                {pausada ? "Continuar" : "Pausar"}
              </Button>
            )}
            <Button variant="outline" disabled={ocupado} onClick={() => fazer("karaoke_cancelar", { p_entry: atual.id })}>
              <SkipForward aria-hidden /> {chamando ? "Cancelar esta música" : "Pular a música"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ModoTimido({ pedido, ocupado, fazer }: { pedido: Pedido; ocupado: boolean; fazer: Fazer }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="size-5 accent-[var(--gold)]"
        checked={!!pedido.timido}
        disabled={ocupado}
        onChange={(e) => fazer("karaoke_timido", { p_entry: pedido.id, p_ligado: e.target.checked })}
      />
      <span>
        <b>Modo tímido</b> · sem tomates nesta música
      </span>
    </label>
  );
}

function ItemDaFila({
  pedido,
  posicao,
  ultima,
  espera,
  destaque,
  posso,
  mando,
  ocupado,
  fazer,
  microfone,
  onMicrofone,
  onMusica,
  onCantores,
}: {
  pedido: Pedido;
  posicao: number;
  ultima: boolean;
  espera: number;
  destaque: boolean;
  posso: boolean;
  mando: boolean;
  ocupado: boolean;
  fazer: Fazer;
  microfone?: QualMicrofone;
  onMicrofone: () => void;
  onMusica: () => void;
  onCantores: () => void;
}) {
  const mover = (p_position: number) => fazer("karaoke_mover", { p_entry: pedido.id, p_position });
  return (
    <li
      className={`flex flex-col gap-3 rounded-xl border p-3 ${destaque ? "border-gold bg-gold/10" : "border-border bg-surface/60"}`}
    >
      <div className="flex items-center gap-3">
        <span className="w-8 shrink-0 text-center font-display text-2xl text-wood">{posicao}º</span>
        <Rostos cantores={pedido.cantores} tamanho={40} />
        <div className="min-w-0 flex-1">
          <p className="font-bold break-words">{nomesDosCantores(pedido.cantores)}</p>
          <p className="text-sm break-words">
            {pedido.titulo} {pedido.duracao ? `· ${tempoCurto(pedido.duracao)}` : ""}
          </p>
          {pedido.problema ? (
            <p className="text-sm font-semibold text-alert">Este vídeo não toca na TV. Troque a música; o lugar está guardado.</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {espera < 1 ? "É a próxima" : `Espera de uns ${espera} min`}
              {pedido.faltas > 0 && " · faltou uma vez"}
            </p>
          )}
        </div>
      </div>
      {(posso || destaque) && <ModoTimido pedido={pedido} ocupado={ocupado} fazer={fazer} />}
      {destaque && (
        <Button size="sm" variant="outline" className="self-start" onClick={onMicrofone}>
          <Mic aria-hidden /> Microfone: {microfone === "celular" ? "este celular" : microfone === "outro" ? "outro" : "escolher"}
        </Button>
      )}
      {posso && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={ocupado} onClick={onMusica}>
            <Music aria-hidden /> Música
          </Button>
          <Button size="sm" variant="outline" disabled={ocupado} onClick={onCantores}>
            <Users aria-hidden /> Cantor
          </Button>
          {mando && posicao > 1 && (
            <Button size="sm" variant="outline" disabled={ocupado} aria-label={`Subir ${pedido.titulo}`} onClick={() => mover(posicao - 1)}>
              <ArrowUp aria-hidden /> Subir
            </Button>
          )}
          {!ultima && (
            <Button size="sm" variant="outline" disabled={ocupado} aria-label={`Descer ${pedido.titulo}`} onClick={() => mover(posicao + 1)}>
              <ArrowDown aria-hidden /> {mando ? "Descer" : "Ceder a vez"}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={ocupado}
            aria-label={`Cancelar ${pedido.titulo}`}
            onClick={() => fazer("karaoke_cancelar", { p_entry: pedido.id }, "Música cancelada.")}
          >
            <Trash2 aria-hidden /> Cancelar
          </Button>
        </div>
      )}
    </li>
  );
}

function Comando({ noite, ocupado, fazer }: { noite: Noite; ocupado: boolean; fazer: Fazer }) {
  const [confirmar, setConfirmar] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Comando da noite</CardTitle>
        <CardDescription>Só o Bardo-mor · anfitrião e o Mestre veem esta parte.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-[var(--gold)]"
            checked={noite.rodizio}
            disabled={ocupado}
            onChange={(e) => fazer("karaoke_configurar_rodizio", { p_ligado: e.target.checked })}
          />
          <span>
            <b>Rodízio</b>
            <span className="block text-sm text-muted-foreground">Ninguém canta duas seguidas se houver outra pessoa esperando.</span>
          </span>
        </label>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-[var(--gold)]"
            checked={noite.zoeiras !== false}
            disabled={ocupado}
            onChange={(e) => fazer("karaoke_configurar_zoeiras", { p_ligado: e.target.checked })}
          />
          <span>
            <b>Zoeiras</b>
            <span className="block text-sm text-muted-foreground">Tomates, ovos, galinhas e peixes liberados na TV.</span>
          </span>
        </label>
        <div className="flex flex-wrap gap-3">
          {noite.tv_ligada && (
            <Button variant="outline" disabled={ocupado} onClick={() => fazer("karaoke_desconectar_tv", {}, "TV desconectada. A fila ficou guardada.")}>
              <Tv aria-hidden /> Desconectar a TV
            </Button>
          )}
          {confirmar ? (
            <>
              <Button
                variant="destructive"
                disabled={ocupado}
                onClick={() => fazer("karaoke_encerrar", {}, "Palco fechado. Boa noite, taverna!")}
              >
                Fechar mesmo, a fila some
              </Button>
              <Button variant="outline" onClick={() => setConfirmar(false)}>
                Voltar
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setConfirmar(true)}>
              Fechar o palco
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
