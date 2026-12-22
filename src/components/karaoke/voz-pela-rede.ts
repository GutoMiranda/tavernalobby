/**
 * Voz do celular para a TV, direto de um aparelho para o outro (WebRTC). O tempo real só combina a ligação; o som
 * não passa por servidor nenhum. O STUN do Google (grátis) só diz a cada aparelho qual é o seu endereço.
 */
const CONFIG: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

/** Espera os endereços: uma mensagem só, em vez de várias que podem se perder. */
function comEnderecos(pc: RTCPeerConnection): Promise<string> {
  return new Promise((resolver) => {
    const fim = () => {
      clearTimeout(t);
      resolver(pc.localDescription?.sdp ?? "");
    };
    const t = setTimeout(fim, 1500);
    if (pc.iceGatheringState === "complete") return fim();
    pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && fim());
  });
}

/** Pacotes de 10 ms: menos atraso. */
const semDemora = (sdp: string) => sdp.replace(/(a=fmtp:\d+ [^\r\n]*useinbandfec=1)/g, "$1;ptime=10;maxptime=10;maxaveragebitrate=96000");

/** Celular: prepara a ligação. `aceitar` recebe a resposta da TV. */
export async function oferecerVoz(voz: MediaStream, onEstado: (ligada: boolean) => void) {
  const pc = new RTCPeerConnection(CONFIG);
  voz.getAudioTracks().forEach((f) => {
    f.contentHint = "music";
    pc.addTrack(f, voz);
  });
  pc.addEventListener("connectionstatechange", () => {
    if (pc.connectionState === "connected") onEstado(true);
    if (pc.connectionState === "failed" || pc.connectionState === "disconnected") onEstado(false);
  });
  await pc.setLocalDescription(await pc.createOffer());
  return {
    sdp: await comEnderecos(pc),
    aceitar: (sdp: string) => pc.setRemoteDescription({ type: "answer", sdp: semDemora(sdp) }),
    fechar: () => pc.close(),
  };
}

/** TV: atende a ligação e toca a voz. */
export async function aceitarVoz(oferta: string) {
  const pc = new RTCPeerConnection(CONFIG);
  const som = new Audio();
  som.autoplay = true;
  pc.addEventListener("track", (e) => {
    const r = e.receiver as RTCRtpReceiver & { jitterBufferTarget?: number | null; playoutDelayHint?: number };
    // Guardar o mínimo de som antes de tocar: aqui, atraso é pior que um estalo.
    if ("jitterBufferTarget" in r) r.jitterBufferTarget = 0;
    else if ("playoutDelayHint" in r) (r as { playoutDelayHint: number }).playoutDelayHint = 0;
    som.srcObject = e.streams[0] ?? new MediaStream([e.track]);
    void som.play().catch(() => {});
  });
  try {
    await pc.setRemoteDescription({ type: "offer", sdp: oferta });
    await pc.setLocalDescription(await pc.createAnswer());
    return {
      sdp: await comEnderecos(pc),
      fechar: () => {
        som.pause();
        som.srcObject = null;
        pc.close();
      },
    };
  } catch (e) {
    pc.close();
    throw e;
  }
}
