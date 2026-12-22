"use client";

import { Mic, MicOff, Square } from "lucide-react";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { abrirMesa, type Mesa, microfones } from "@/lib/karaoke/mesa-de-som";
import {
  ATRASO_LIMITE,
  ATRASO_MICROFONE,
  avaliarAtraso,
  desvioDaMusica,
  diferencaDoRelogio,
  lerPosicao,
  type Posicao,
  type Saida,
} from "@/lib/karaoke/voz";

import { useCanalDoPalco } from "./canal";
import { manterAcordado, type NoiteViva, useJulgar } from "./julgar";
import { MedidorDeSom, useMandarSom } from "./medidor";
import { MusicaDoCelular } from "./musica-do-celular";
import { oferecerVoz } from "./voz-pela-rede";

const SAIDAS: { valor: Saida; nome: string }[] = [
  { valor: "voz_na_tv", nome: "Voz no som da TV" },
  { valor: "tudo_na_caixa", nome: "Voz e música na caixa ligada neste celular" },
  { valor: "voz_na_caixa", nome: "Só a voz na caixa; a música fica na TV" },
];

/** O que foi acertado neste aparelho vale para as próximas músicas: ninguém precisa medir o atraso toda vez. */
type Preferencias = { saida: Saida; volume: number; eco: number; atraso: number | null; guia: boolean; ajuste: number };
const PADRAO: Preferencias = { saida: "voz_na_tv", volume: 60, eco: 35, atraso: null, guia: false, ajuste: 0 };
const GUARDADO = "karaoke-microfone";

function lerPreferencias(): Preferencias {
  try {
    const p = JSON.parse(localStorage.getItem(GUARDADO) ?? "{}");
    const entre = <T,>(v: unknown, min: number, max: number, padrao: T) => (typeof v === "number" && v >= min && v <= max ? v : padrao);
    return {
      saida: SAIDAS.some((s) => s.valor === p.saida) ? p.saida : PADRAO.saida,
      volume: entre(p.volume, 0, 100, PADRAO.volume),
      eco: entre(p.eco, 0, 100, PADRAO.eco),
      atraso: entre(p.atraso, 0, 2000, null),
      guia: p.guia === true,
      ajuste: entre(p.ajuste, -600, 600, 0),
    };
  } catch {
    return PADRAO;
  }
}
function guardar(p: Preferencias) {
  try {
    localStorage.setItem(GUARDADO, JSON.stringify(p));
  } catch {
    // Navegação privada: vale só para agora.
  }
}
export const guardarSaida = (saida: Saida) => guardar({ ...lerPreferencias(), saida });

/**
 * O celular no lugar do microfone (decisões 152 e 155): a voz sai na caixa ligada nele ou na TV, e o bardo ouve por
 * aqui. Aparece na página do karaokê só enquanto a música é de quem escolheu cantar pelo celular.
 */
export function MicrofoneCelular({
  viva,
  nome,
  comBotao,
  abrirPor,
  onAberto,
  onOutro,
}: {
  viva: NoiteViva;
  nome: string;
  /** Falso quando o cartão do palco já mostra o botão de abrir. */
  comBotao: boolean;
  /** Preenchido aqui, para o botão do palco abrir o microfone no mesmo toque. */
  abrirPor: RefObject<(() => void) | null>;
  onAberto: (sim: boolean) => void;
  onOutro: () => void;
}) {
  const { supabase, noite, atualizar, avisarTodos } = viva;
  const [prefs, setPrefs] = useState(PADRAO);
  const [aberto, setAberto] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [mudo, setMudo] = useState(false);
  const [erro, setErro] = useState("");
  const [robo, setRobo] = useState<string | null>(null);
  const [aparelhos, setAparelhos] = useState<{ id: string; nome: string }[]>([]);
  const [aparelho, setAparelho] = useState("");
  const [medida, setMedida] = useState<"" | "medindo" | "falhou">("");
  const [musicaAqui, setMusicaAqui] = useState(false);
  const [vozNaTv, setVozNaTv] = useState<"ligando" | "ligada" | "falhou">("ligando");
  const [tentativa, setTentativa] = useState(0);

  const mesa = useRef<Mesa | null>(null);
  const dormir = useRef<(() => void) | null>(null);
  const eu = useRef("");
  const receber = useRef<((p: Posicao) => void) | null>(null);
  const idas = useRef<{ n: number; saiu: number; voltou: number; tv: number }[]>([]);
  const pedidos = useRef(new Map<number, number>());
  const diferenca = useRef<number | null>(null);
  const responder = useRef<((c: { sdp?: string; erro?: string }) => void) | null>(null);

  useEffect(() => setPrefs(lerPreferencias()), []);
  const mudar = (p: Partial<Preferencias>) =>
    setPrefs((antes) => {
      const novo = { ...antes, ...p };
      guardar(novo);
      return novo;
    });
  const { saida, atraso, guia, ajuste } = prefs;

  const { volume, iniciar, parar } = useJulgar(viva, setRobo);
  const canal = aberto ? noite?.canal : null;
  const enviar = useCanalDoPalco(canal, {
    posicao: (corpo) => {
      const p = lerPosicao(corpo);
      if (p) receber.current?.(p);
    },
    "hora-tv": (corpo) => {
      const c = corpo as { id?: unknown; n?: unknown; em?: unknown } | null;
      if (c?.id !== eu.current || typeof c.n !== "number" || typeof c.em !== "number") return;
      const saiu = pedidos.current.get(c.n);
      if (saiu == null) return;
      pedidos.current.delete(c.n);
      idas.current = [...idas.current, { n: c.n, saiu, voltou: Date.now(), tv: c.em }].slice(-12);
      if (idas.current.length >= 3) diferenca.current = diferencaDoRelogio(idas.current);
    },
    resposta: (corpo) => {
      const c = corpo as { id?: unknown; sdp?: string; erro?: string } | null;
      if (c?.id === eu.current) responder.current?.(c);
    },
  });

  useMandarSom(enviar, aberto && !!noite?.atual, volume);

  const fechar = useCallback(() => {
    parar();
    dormir.current?.();
    dormir.current = null;
    mesa.current?.fechar();
    mesa.current = null;
    setAberto(false);
    setMudo(false);
    setMusicaAqui(false);
  }, [parar]);
  const avisar = useRef(onAberto);
  useEffect(() => {
    avisar.current = onAberto;
    abrirPor.current = () => void abrir();
  });
  useEffect(() => avisar.current(aberto), [aberto]);
  // A música acabou: fecha tudo e solta o ouvido do bardo para o próximo cantor.
  useEffect(
    () => () => {
      abrirPor.current = null;
      avisar.current(false);
      if (!mesa.current) return;
      dormir.current?.();
      mesa.current.fechar();
      mesa.current = null;
      void supabase.rpc("karaoke_parar_de_ouvir").then(() => {});
    },
    [supabase, abrirPor],
  );

  async function abrir(qual = aparelho) {
    setErro("");
    setAbrindo(true);
    parar();
    dormir.current?.();
    mesa.current?.fechar();
    mesa.current = null;
    try {
      const m = await abrirMesa(qual, () => setErro("Microfonia! Abaixei a sua voz por um instante. Afaste o celular da caixa."));
      mesa.current = m;
      eu.current ||= Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
      dormir.current = manterAcordado(m.contexto);
      m.volume((prefs.volume / 100) * 2.5);
      m.eco(prefs.eco / 100);
      m.sairAqui(prefs.saida !== "voz_na_tv");
      m.mudo(mudo);
      if (prefs.atraso == null && m.contexto.outputLatency > ATRASO_LIMITE / 1000) mudar({ guia: true });
      setAparelhos(await microfones().catch(() => []));
      setAberto(true);
      setRobo(await iniciar(m.contexto, m.voz));
      avisarTodos();
      void atualizar();
    } catch {
      fechar();
      setErro("Não consegui usar o microfone. Libere o microfone para este site no navegador e tente de novo.");
    }
    setAbrindo(false);
  }

  async function desligar() {
    enviar("tchau", { id: eu.current });
    fechar();
    await supabase.rpc("karaoke_parar_de_ouvir");
    avisarTodos();
    await atualizar();
  }

  async function medir() {
    const m = mesa.current;
    if (!m) return;
    setMedida("medindo");
    const ms = await m.medirAtraso();
    if (mesa.current !== m) return;
    setMedida(ms == null ? "falhou" : "");
    if (ms == null) return;
    mudar({ atraso: ms, guia: ms > ATRASO_LIMITE });
  }

  // Conta para a TV que está aqui. Ao parar, a TV volta ao normal sozinha em poucos segundos.
  useEffect(() => {
    if (!canal) return;
    const contar = () => enviar("ola", { id: eu.current, nome, saida, tocando: musicaAqui, guia });
    const primeiro = setTimeout(contar, 300);
    const t = setInterval(contar, 2000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
    };
  }, [canal, enviar, nome, saida, musicaAqui, guia]);

  // Acerta o relógio com o da TV: várias perguntas no começo, depois de vez em quando.
  useEffect(() => {
    if (!canal || saida !== "tudo_na_caixa") return;
    let n = Date.now() % 1e9;
    let vez = 0;
    const perguntar = () => {
      if (++vez > 10 && vez % 15) return;
      pedidos.current.set(++n, Date.now());
      if (pedidos.current.size > 20) pedidos.current.delete(pedidos.current.keys().next().value!);
      enviar("hora", { id: eu.current, n });
    };
    const t = setInterval(perguntar, 700);
    return () => clearInterval(t);
  }, [canal, saida, enviar]);

  // Voz na TV: liga direto de um aparelho para o outro, e tenta de novo se cair.
  useEffect(() => {
    if (!canal || saida !== "voz_na_tv" || !mesa.current) return;
    let vivo = true;
    let ligacao: Awaited<ReturnType<typeof oferecerVoz>> | null = null;
    let relogio: ReturnType<typeof setTimeout>;
    const falhou = () => {
      if (!vivo) return;
      setVozNaTv("falhou");
      clearTimeout(relogio);
      relogio = setTimeout(() => vivo && setTentativa((n) => n + 1), 6000);
    };
    setVozNaTv("ligando");
    (async () => {
      await new Promise((r) => setTimeout(r, 800)); // o canal precisa estar aberto
      if (!vivo || !mesa.current) return;
      const l = await oferecerVoz(mesa.current.paraTv, (ligada) => {
        if (!vivo) return;
        if (!ligada) return falhou();
        clearTimeout(relogio);
        setVozNaTv("ligada");
      });
      if (!vivo) return l.fechar();
      ligacao = l;
      responder.current = (r) => (r.sdp ? l.aceitar(r.sdp).catch(falhou) : falhou());
      enviar("oferta", { id: eu.current, sdp: l.sdp });
      relogio = setTimeout(falhou, 9000);
    })().catch(falhou);
    return () => {
      vivo = false;
      clearTimeout(relogio);
      responder.current = null;
      ligacao?.fechar();
    };
  }, [canal, saida, enviar, tentativa, aparelho]);

  const atual = noite?.atual;
  const cantando = atual?.status === "cantando" ? atual : null;
  // A saída do aparelho vem do navegador; o que sobra do atraso medido é do microfone.
  const doMicrofone =
    atraso == null ? ATRASO_MICROFONE : Math.min(150, Math.max(20, atraso - (mesa.current?.contexto.outputLatency ?? 0) * 1000));

  return (
    <Card moldura="verde">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mic className="text-gold" aria-hidden />
          {!aberto ? "O microfone é este celular" : mudo ? "Microfone mudo" : "Pode cantar!"}
        </CardTitle>
        <CardDescription>
          {aberto
            ? "Fale perto da base do celular, a um palmo da boca. Deixe esta tela aberta."
            : saida === "voz_na_tv"
              ? "A sua voz sai no som da TV."
              : "Ligue a caixa neste celular antes de abrir. Sem caixa, o som apita."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {!aberto && comBotao && (
          <Button size="lg" className="min-h-14 text-lg" disabled={abrindo} onClick={() => abrir()}>
            <Mic aria-hidden /> {abrindo ? "Abrindo…" : "Abrir o microfone"}
          </Button>
        )}
        {erro && (
          <p role="alert" className="text-sm font-semibold text-alert">
            {erro}
          </p>
        )}
        {aberto && (
          <>
            {!mudo && <MedidorDeSom volume={volume} />}
            <Button
              size="lg"
              className="min-h-14 text-lg"
              variant="outline"
              aria-pressed={mudo}
              onClick={() => {
                mesa.current?.mudo(!mudo);
                setMudo(!mudo);
              }}
            >
              {mudo ? <Mic aria-hidden /> : <MicOff aria-hidden />} {mudo ? "Voltar a cantar" : "Ficar mudo"}
            </Button>
            {saida === "voz_na_tv" && (
              <p role="status" className="text-sm">
                {vozNaTv === "ligada"
                  ? "Ligado na TV. A sua voz sai no som dela."
                  : vozNaTv === "ligando"
                    ? "Ligando com a TV…"
                    : "A TV não recebeu a voz. Confira se os dois estão no mesmo Wi-Fi. Vou tentar de novo."}
              </p>
            )}
            {saida === "tudo_na_caixa" && (
              <MusicaDoCelular
                musica={cantando && { pedido: cantando.id, video_id: cantando.video_id }}
                receber={receber}
                diferenca={diferenca}
                desvio={desvioDaMusica(guia, doMicrofone, ajuste)}
                onTocando={setMusicaAqui}
              />
            )}
          </>
        )}
        <details className="rounded-xl border border-border bg-surface/60 p-3">
          <summary className="cursor-pointer font-bold">Ajustar o som</summary>
          <div className="mt-4 flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-bold">Onde o som sai</legend>
              {SAIDAS.map((s) => (
                <label key={s.valor} className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="radio"
                    name="saida"
                    className="size-5 shrink-0 accent-gold"
                    checked={saida === s.valor}
                    onChange={() => {
                      mudar({ saida: s.valor });
                      setMusicaAqui(false);
                      mesa.current?.sairAqui(s.valor !== "voz_na_tv");
                    }}
                  />
                  {s.nome}
                </label>
              ))}
            </fieldset>
            <Regulador
              id="volume-voz"
              nome="Volume da voz"
              valor={prefs.volume}
              onMudar={(v) => {
                mudar({ volume: v });
                mesa.current?.volume((v / 100) * 2.5);
              }}
            />
            <Regulador
              id="eco-voz"
              nome="Eco de salão"
              valor={prefs.eco}
              onMudar={(v) => {
                mudar({ eco: v });
                mesa.current?.eco(v / 100);
              }}
            />
            {aberto && saida !== "voz_na_tv" && (
              <div className="flex flex-col gap-2">
                <p className="text-sm">
                  <b>Atraso do som: </b>
                  {atraso == null
                    ? "a caixa apita, o celular escuta e o ritmo se ajusta sozinho. Basta uma vez por caixa."
                    : `${atraso} ms. ${avaliarAtraso(atraso).texto}`}
                </p>
                <Button variant="outline" disabled={medida === "medindo"} onClick={medir}>
                  {medida === "medindo" ? "Ouvindo os apitos…" : atraso == null ? "Medir o atraso" : "Medir de novo"}
                </Button>
                {medida === "falhou" && (
                  <p role="alert" className="text-sm font-semibold text-alert">
                    Não ouvi os apitos. Aumente o volume da caixa, chegue o celular mais perto dela e tente de novo.
                  </p>
                )}
              </div>
            )}
            {aberto && saida === "tudo_na_caixa" && (
              <>
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 size-5 shrink-0 accent-gold"
                    checked={guia}
                    onChange={(e) => mudar({ guia: e.target.checked })}
                  />
                  <span>
                    <b className="block">TV baixinha, de guia</b>
                    <span className="text-sm text-muted-foreground">Para bluetooth: cante com o som da TV. Sem isto, a TV fica muda.</span>
                  </span>
                </label>
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-bold">Ajuste fino da música: {ajuste > 0 ? `+${ajuste}` : ajuste} ms</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      className="h-auto min-h-11 whitespace-normal"
                      onClick={() => mudar({ ajuste: Math.max(-600, ajuste - 50) })}
                    >
                      Mais tarde
                    </Button>
                    <Button
                      variant="outline"
                      className="h-auto min-h-11 whitespace-normal"
                      onClick={() => mudar({ ajuste: Math.min(600, ajuste + 50) })}
                    >
                      Mais cedo
                    </Button>
                  </div>
                </div>
              </>
            )}
            {aberto && aparelhos.length > 1 && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qual-microfone">Qual microfone usar</Label>
                <select
                  id="qual-microfone"
                  value={aparelho}
                  disabled={abrindo}
                  onChange={(e) => {
                    setAparelho(e.target.value);
                    void abrir(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-lg border border-border bg-(--field) px-3 text-foreground"
                >
                  <option value="">Automático</option>
                  {aparelhos.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              <li>Fique atrás da caixa ou longe dela: é o que evita o apito.</li>
              <li>Com cabo, a voz sai quase na hora. No bluetooth ela atrasa, e nenhum site consegue tirar isso.</li>
              <li>{robo ? `Sem nota por este celular: ${robo}` : "O bardo ouve por aqui e dá a nota."} Nada é gravado.</li>
            </ul>
            <div className="flex flex-wrap gap-2">
              {aberto && (
                <Button variant="outline" onClick={desligar}>
                  <Square aria-hidden /> Fechar o microfone
                </Button>
              )}
              <Button
                variant="outline"
                onClick={async () => {
                  if (aberto) await desligar();
                  onOutro();
                }}
              >
                Usar outro microfone
              </Button>
            </div>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

function Regulador({ id, nome, valor, onMudar }: { id: string; nome: string; valor: number; onMudar: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="flex justify-between">
        {nome} <span>{valor}%</span>
      </Label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={valor}
        onChange={(e) => onMudar(Number(e.target.value))}
        className="h-11 w-full accent-gold"
      />
    </div>
  );
}
