import { acharApito, apito, atrasoMedido, pareceMicrofonia } from "./voz";

/** Mesa de som no celular (decisão 152): microfone → limpeza → eco → caixa ligada no celular ou TV. */
export type Mesa = {
  contexto: AudioContext;
  /** Voz antes dos efeitos, para o bardo ouvir. */
  voz: AudioNode;
  /** Voz pronta, para mandar à TV. */
  paraTv: MediaStream;
  volume(v: number): void;
  eco(v: number): void;
  mudo(sim: boolean): void;
  /** true: a voz sai neste celular (ou na caixa ligada nele). false: só vai para a TV. */
  sairAqui(sim: boolean): void;
  /** Apita três vezes e mede quanto o som demora para sair e voltar, em ms. Null se não ouviu. */
  medirAtraso(): Promise<number | null>;
  fechar(): void;
};

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Salão de pedra: barulho que some aos poucos. */
function salao(contexto: AudioContext) {
  const n = Math.round(contexto.sampleRate * 1.6);
  const som = contexto.createBuffer(2, n, contexto.sampleRate);
  for (let c = 0; c < 2; c++) {
    const canal = som.getChannelData(c);
    for (let i = 0; i < n; i++) canal[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  }
  return som;
}

export async function microfones(): Promise<{ id: string; nome: string }[]> {
  const todos = await navigator.mediaDevices.enumerateDevices();
  return todos.filter((d) => d.kind === "audioinput" && d.deviceId).map((d, i) => ({ id: d.deviceId, nome: d.label || `Microfone ${i + 1}` }));
}

/** Precisa ser chamada a partir de um toque: é o que libera o som e o microfone. */
export async function abrirMesa(aparelho: string, onMicrofonia: () => void): Promise<Mesa> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("sem microfone");
  const fluxo = await navigator.mediaDevices.getUserMedia({
    // Os filtros de ligação cortam o canto e põem o bluetooth em qualidade de telefone.
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
      ...(aparelho ? { deviceId: { exact: aparelho } } : {}),
    },
  });
  // iPhone: pede para tocar e gravar ao mesmo tempo. Sem isto o som pode ir para o alto-falante de ligação.
  const sessao = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (sessao) sessao.type = "play-and-record";

  const contexto = new AudioContext({ latencyHint: "interactive" });
  await contexto.resume();
  const fonte = contexto.createMediaStreamSource(fluxo);

  const grave = contexto.createBiquadFilter();
  grave.type = "highpass";
  grave.frequency.value = 100;
  const comprime = contexto.createDynamicsCompressor();
  comprime.threshold.value = -26;
  comprime.ratio.value = 4;
  comprime.attack.value = 0.004;
  comprime.release.value = 0.2;
  // Porta: com ninguém cantando, o microfone fecha e a caixa não realimenta.
  const porta = contexto.createGain();
  porta.gain.value = 0;
  const ganho = contexto.createGain();
  const freio = contexto.createGain();
  const chave = contexto.createGain();

  const repete = contexto.createDelay(1);
  repete.delayTime.value = 0.19;
  const volta = contexto.createGain();
  volta.gain.value = 0.32;
  const pedra = contexto.createConvolver();
  pedra.buffer = salao(contexto);
  const molhado = contexto.createGain();

  const limite = contexto.createDynamicsCompressor();
  limite.threshold.value = -6;
  limite.knee.value = 0;
  limite.ratio.value = 20;
  limite.attack.value = 0.001;
  limite.release.value = 0.1;
  const aqui = contexto.createGain();
  const tv = contexto.createMediaStreamDestination();
  tv.channelCount = 1;

  fonte.connect(grave).connect(porta).connect(comprime).connect(ganho).connect(freio).connect(chave);
  chave.connect(limite);
  chave.connect(repete);
  repete.connect(volta).connect(repete);
  repete.connect(molhado);
  chave.connect(pedra).connect(molhado);
  molhado.connect(limite);
  limite.connect(aqui).connect(contexto.destination);
  limite.connect(tv);

  const escuta = contexto.createAnalyser();
  escuta.fftSize = 512;
  escuta.smoothingTimeConstant = 0;
  grave.connect(escuta);
  const agudos = contexto.createAnalyser();
  agudos.fftSize = 2048;
  agudos.smoothingTimeConstant = 0;
  grave.connect(agudos);
  const som = new Float32Array(escuta.fftSize);
  const espectro = new Float32Array(agudos.frequencyBinCount);

  let fundo = 0.004;
  let ultimaVoz = 0;
  let seguidas = 0;
  let medindo = false;
  const vigia = setInterval(() => {
    if (medindo) return;
    escuta.getFloatTimeDomainData(som);
    let soma = 0;
    for (const v of som) soma += v * v;
    const nivel = Math.sqrt(soma / som.length);
    // O fundo sobe devagar e desce depressa: acompanha a música da sala sem engolir a voz.
    fundo = nivel < fundo ? nivel * 0.2 + fundo * 0.8 : Math.min(0.03, fundo * 1.002);
    const agora = contexto.currentTime;
    if (nivel > Math.max(0.006, fundo * 2)) ultimaVoz = agora;
    const aberta = agora - ultimaVoz < 0.45;
    porta.gain.setTargetAtTime(aberta ? 1 : 0.02, agora, aberta ? 0.005 : 0.12);

    agudos.getFloatFrequencyData(espectro);
    seguidas = aberta && pareceMicrofonia(espectro) ? seguidas + 1 : 0;
    if (seguidas >= 20) {
      seguidas = 0;
      freio.gain.cancelScheduledValues(agora);
      freio.gain.setTargetAtTime(0.15, agora, 0.02);
      freio.gain.setTargetAtTime(1, agora + 1.5, 1);
      onMicrofonia();
    }
  }, 20);

  return {
    contexto,
    voz: grave,
    paraTv: tv.stream,
    volume: (v) => ganho.gain.setTargetAtTime(v, contexto.currentTime, 0.03),
    eco: (v) => molhado.gain.setTargetAtTime(v * 0.6, contexto.currentTime, 0.03),
    mudo: (sim) => chave.gain.setTargetAtTime(sim ? 0 : 1, contexto.currentTime, 0.01),
    sairAqui: (sim) => aqui.gain.setTargetAtTime(sim ? 1 : 0, contexto.currentTime, 0.02),
    async medirAtraso() {
      medindo = true;
      porta.gain.cancelScheduledValues(contexto.currentTime);
      porta.gain.value = 0;
      const modelo = apito(contexto.sampleRate);
      const amostra = contexto.createBuffer(1, modelo.length, contexto.sampleRate);
      amostra.getChannelData(0).set(modelo);
      const grava = contexto.createAnalyser();
      grava.fftSize = 32768;
      fonte.connect(grava);
      const gravado = new Float32Array(grava.fftSize);
      const janela = grava.fftSize / contexto.sampleRate;
      const medidas: (number | null)[] = [];
      try {
        await espera(400); // o eco de antes precisa sumir
        for (let i = 0; i < 4 && atrasoMedido(medidas) == null; i++) {
          const toca = contexto.createBufferSource();
          toca.buffer = amostra;
          toca.connect(contexto.destination);
          const quando = contexto.currentTime + 0.05;
          toca.start(quando);
          await espera((janela + 0.02) * 1000);
          grava.getFloatTimeDomainData(gravado);
          const comeco = contexto.currentTime - janela;
          const onde = acharApito(gravado, modelo);
          medidas.push(onde == null ? null : (comeco + onde / contexto.sampleRate - quando) * 1000);
          await espera(150);
        }
      } finally {
        fonte.disconnect(grava);
        medindo = false;
      }
      return atrasoMedido(medidas);
    },
    fechar() {
      clearInterval(vigia);
      fluxo.getTracks().forEach((f) => f.stop());
      contexto.close().catch(() => {});
      // Devolve o som normal do iPhone.
      if (sessao) sessao.type = "auto";
    },
  };
}
