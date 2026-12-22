"use client";

import { Mic, MicOff, Square, Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { abrirMesa, type Mesa, microfones } from "@/lib/karaoke/mesa-de-som";
import { type Noite, nomesDosCantores } from "@/lib/karaoke/regras";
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
import { manterAcordado, useJulgar, useNoiteViva } from "./julgar";
import { MusicaDoCelular } from "./musica-do-celular";
import { oferecerVoz } from "./voz-pela-rede";

const SAIDAS: { valor: Saida; nome: string; ajuda: string }[] = [
  {
    valor: "tudo_na_caixa",
    nome: "Voz e música na caixa deste celular",
    ajuda: "Para caixa ligada no celular por cabo ou bluetooth. A TV fica com a letra e acompanha o ritmo.",
  },
  { valor: "voz_na_caixa", nome: "Só a voz na caixa deste celular", ajuda: "A música continua saindo na TV." },
  { valor: "voz_na_tv", nome: "Voz no som da TV", ajuda: "Sem caixa nenhuma. Celular e TV no mesmo Wi-Fi." },
];

type Preferencias = { saida: Saida; volume: number; eco: number };
const PADRAO: Preferencias = { saida: "tudo_na_caixa", volume: 60, eco: 35 };
const GUARDADO = "karaoke-microfone";

function lerPreferencias(): Preferencias {
  try {
    const p = JSON.parse(localStorage.getItem(GUARDADO) ?? "{}");
    const porcento = (v: unknown, padrao: number) => (typeof v === "number" && v >= 0 && v <= 100 ? v : padrao);
    return {
      saida: SAIDAS.some((s) => s.valor === p.saida) ? p.saida : PADRAO.saida,
      volume: porcento(p.volume, PADRAO.volume),
      eco: porcento(p.eco, PADRAO.eco),
    };
  } catch {
    return PADRAO;
  }
}

/** O celular no lugar do microfone: a voz sai na caixa ligada nele ou na TV, e o robô ouve por aqui (decisão 152). */
export function MicrofoneCelular({ noiteInicial, nome }: { noiteInicial: Noite | null; nome: string }) {
  const viva = useNoiteViva(noiteInicial);
  const { supabase, noite, atualizar, avisarTodos } = viva;
  const [prefs, setPrefs] = useState(PADRAO);
  const [aberto, setAberto] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [mudo, setMudo] = useState(false);
  const [erro, setErro] = useState("");
  const [robo, setRobo] = useState<string | null>(null);
  const [aparelhos, setAparelhos] = useState<{ id: string; nome: string }[]>([]);
  const [aparelho, setAparelho] = useState("");
  const [atraso, setAtraso] = useState<number | null>(null);
  const [medida, setMedida] = useState<"" | "medindo" | "falhou">("");
  const [guia, setGuia] = useState(false);
  const [ajuste, setAjuste] = useState(0);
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
      try {
        localStorage.setItem(GUARDADO, JSON.stringify(novo));
      } catch {
        // Navegação privada: vale só para agora.
      }
      return novo;
    });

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
  useEffect(
    () => () => {
      dormir.current?.();
      mesa.current?.fechar();
    },
    [],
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
      if (m.contexto.outputLatency > ATRASO_LIMITE / 1000) setGuia(true);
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
    setAtraso(ms);
    setGuia(ms > ATRASO_LIMITE);
  }

  // Conta para a TV que está aqui. Ao parar, a TV volta ao normal sozinha em poucos segundos.
  const { saida } = prefs;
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
  const nivel = Math.round(Math.min(1, volume * 4) * 100);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <header>
        <p className="text-sm font-extrabold tracking-[0.2em] text-gold uppercase">Karaokê · sem microfone avulso</p>
        <h1 className="font-display text-4xl leading-none font-bold text-wood">Celular de microfone</h1>
      </header>

      <Card moldura={aberto ? "verde" : undefined}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mic className="text-gold" aria-hidden />
            {!noite ? "O palco está fechado" : !aberto ? "Onde a voz vai sair?" : mudo ? "Microfone mudo" : "Microfone aberto"}
          </CardTitle>
          <CardDescription>
            {!noite
              ? "Libere a TV primeiro, na página do karaokê."
              : cantando
                ? `${nomesDosCantores(cantando.cantores)} · ${cantando.titulo}`
                : aberto
                  ? "Pronto, à espera da música. Deixe esta tela aberta."
                  : "Ligue a caixa no celular antes de abrir o microfone. Sem caixa, a voz sai no próprio celular e apita."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {noite && (
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">Onde saem a voz e a música</legend>
              {SAIDAS.map((s) => (
                <label
                  key={s.valor}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${saida === s.valor ? "border-gold bg-gold/15" : "border-border bg-surface"}`}
                >
                  <input
                    type="radio"
                    name="saida"
                    className="mt-1 size-4 shrink-0 accent-gold"
                    checked={saida === s.valor}
                    onChange={() => {
                      mudar({ saida: s.valor });
                      setMusicaAqui(false);
                      mesa.current?.sairAqui(s.valor !== "voz_na_tv");
                    }}
                  />
                  <span className="min-w-0">
                    <b className="block">{s.nome}</b>
                    <span className="text-sm text-muted-foreground">{s.ajuda}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          {aberto && (
            <>
              <div
                role="meter"
                aria-label="Volume da sua voz"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={nivel}
                className="h-5 overflow-hidden rounded-full border border-border bg-surface"
              >
                <div className="h-full bg-gold transition-[width] duration-150" style={{ width: `${nivel}%` }} />
              </div>
              <Button
                size="lg"
                className="min-h-16 text-lg"
                variant={mudo ? "outline" : "default"}
                aria-pressed={mudo}
                onClick={() => {
                  mesa.current?.mudo(!mudo);
                  setMudo(!mudo);
                }}
              >
                {mudo ? <MicOff aria-hidden /> : <Mic aria-hidden />} {mudo ? "Voltar a cantar" : "Ficar mudo"}
              </Button>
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
              {saida === "voz_na_tv" && (
                <p role="status" className="text-sm">
                  {vozNaTv === "ligada"
                    ? "Ligado na TV. A sua voz sai no som dela."
                    : vozNaTv === "ligando"
                      ? "Ligando com a TV…"
                      : "A TV não recebeu a voz. Confira se ela está com a página do karaokê aberta e no mesmo Wi-Fi. Vou tentar de novo."}
                </p>
              )}
            </>
          )}

          <p role="alert" className="min-h-5 text-sm font-semibold text-alert">
            {erro}
          </p>
          {noite && !aberto && (
            <Button size="lg" disabled={abrindo} onClick={() => abrir()}>
              <Mic aria-hidden /> {abrindo ? "Abrindo…" : "Abrir o microfone"}
            </Button>
          )}
          {aberto && (
            <Button size="lg" variant="outline" onClick={desligar}>
              <Square aria-hidden /> Fechar o microfone
            </Button>
          )}
          <Button asChild variant="ghost">
            <a href="/karaoke">Voltar ao karaokê{aberto ? " (fecha o microfone)" : ""}</a>
          </Button>
        </CardContent>
      </Card>

      {aberto && saida !== "voz_na_tv" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Timer className="text-gold" aria-hidden /> Ritmo · atraso do som
            </CardTitle>
            <CardDescription>
              {atraso == null
                ? "Meça uma vez, com a caixa ligada: ela apita, o celular escuta e o ritmo se ajusta sozinho."
                : `${atraso} ms. ${avaliarAtraso(atraso).texto}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Button variant="outline" size="lg" disabled={medida === "medindo"} onClick={medir}>
              {medida === "medindo" ? "Ouvindo os apitos…" : atraso == null ? "Medir o atraso" : "Medir de novo"}
            </Button>
            {medida === "falhou" && (
              <p role="alert" className="text-sm font-semibold text-alert">
                Não ouvi os apitos. Aumente o volume da caixa, chegue o celular mais perto dela e tente de novo.
              </p>
            )}
            {saida === "tudo_na_caixa" && (
              <>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" className="mt-1 size-4 shrink-0 accent-gold" checked={guia} onChange={(e) => setGuia(e.target.checked)} />
                  <span>
                    <b className="block">TV baixinha, de guia</b>
                    <span className="text-sm text-muted-foreground">
                      Para bluetooth: cante com o som da TV. Na caixa, música e voz saem juntas. Sem isto, a TV fica muda.
                    </span>
                  </span>
                </label>
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-bold">Ajuste fino da música: {ajuste > 0 ? `+${ajuste}` : ajuste} ms</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => setAjuste((a) => Math.max(-600, a - 50))}>
                      Música mais tarde
                    </Button>
                    <Button variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => setAjuste((a) => Math.min(600, a + 50))}>
                      Música mais cedo
                    </Button>
                  </div>
                </div>
                <MusicaDoCelular
                  musica={cantando && { pedido: cantando.id, video_id: cantando.video_id }}
                  receber={receber}
                  diferenca={diferenca}
                  desvio={desvioDaMusica(guia, doMicrofone, ajuste)}
                  onTocando={setMusicaAqui}
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {aberto && (
        <Card>
          <CardHeader>
            <CardTitle>Dicas de palco</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            {aparelhos.length > 1 && (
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
            <ul className="flex list-disc flex-col gap-1 pl-5">
              <li>Fale perto da base do celular, a um palmo, e fique atrás da caixa ou longe dela. É o que evita o apito.</li>
              <li>Com cabo, a voz sai quase na hora. No bluetooth ela atrasa, e nenhum site consegue tirar isso.</li>
              <li>Não troque de aplicativo nem apague a tela. Para dueto, outro celular pode abrir esta página.</li>
              <li>{robo ? `Sem nota por este celular: ${robo}` : "O robô ouve por aqui e dá a nota."} Nada é gravado.</li>
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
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
