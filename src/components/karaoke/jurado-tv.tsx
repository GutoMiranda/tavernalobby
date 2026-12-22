export type Humor = "tambores" | "lenda" | "bom" | "medio" | "ruim" | "surdo";

/** Humor do jurado conforme a nota final. */
export function humorDaNota(final: number | null): Humor {
  if (final == null) return "surdo";
  return final >= 90 ? "lenda" : final >= 70 ? "bom" : final >= 40 ? "medio" : "ruim";
}

const TRACO = "#1b130d";

/** Braço de armadura, desenhado a partir do ombro (0,0) e pendurado para baixo. */
function Braco() {
  return (
    <g stroke={TRACO} strokeWidth="3" strokeLinejoin="round">
      <path d="M-11 0 L-9 34 Q0 40 9 34 L11 0Z" fill="url(#jurado-aco)" />
      <circle cx="0" cy="37" r="10" fill="url(#jurado-ouro)" />
      <path d="M-9 41 L-8 68 L8 68 L9 41Z" fill="url(#jurado-aco)" />
      <path d="M-12 66 L12 66 L10 76 L-10 76Z" fill="url(#jurado-ouro)" />
      <path d="M-10 76 H10 V88 Q0 97 -10 88Z" fill="#8d8a86" />
      <path d="M-4 80v9M3 80v9" strokeWidth="2" />
    </g>
  );
}

/**
 * O jurado do karaokê: uma armadura encantada, vazia por dentro, com fogo no lugar dos olhos. As animações
 * ficam em tv.css (".jurado"), uma para cada humor. Para trocar por outra arte, basta mudar este componente.
 */
export function Jurado({ humor }: { humor: Humor }) {
  const tambor = humor === "tambores";
  const brinda = humor === "lenda" || humor === "bom";
  return (
    <svg className={`jurado jurado-${humor}`} viewBox="0 0 260 280" role="img" aria-label="Jurado da taverna, uma armadura encantada">
      <defs>
        <linearGradient id="jurado-aco" x1="0" x2="1" y1="0" y2="0.25">
          <stop offset="0" stopColor="#5f6067" />
          <stop offset="0.35" stopColor="#d9d6cf" />
          <stop offset="0.6" stopColor="#a5a39f" />
          <stop offset="1" stopColor="#4c4b50" />
        </linearGradient>
        <linearGradient id="jurado-ouro" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ffdf94" />
          <stop offset="0.5" stopColor="#dd9632" />
          <stop offset="1" stopColor="#8a4e16" />
        </linearGradient>
        <linearGradient id="jurado-capa" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#a32f2a" />
          <stop offset="1" stopColor="#4d1113" />
        </linearGradient>
        <radialGradient id="jurado-fogo">
          <stop offset="0" stopColor="#fff6cf" />
          <stop offset="0.45" stopColor="#ffb13d" />
          <stop offset="1" stopColor="#d4501a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className="jurado-corpo">
        <path
          className="jurado-capa"
          d="M78 132 Q34 190 40 270 L66 260 L88 272 L130 262 L172 272 L194 260 L220 270 Q226 190 182 132Z"
          fill="url(#jurado-capa)"
          stroke={TRACO}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Peito, com a caneca da casa gravada */}
        <g stroke={TRACO} strokeWidth="3" strokeLinejoin="round">
          <path d="M94 206 L86 262 H128 V210 H132 V262 H174 L166 206Z" fill="#6b6a6d" />
          <path d="M82 140 Q130 122 178 140 L180 186 Q160 220 130 222 Q100 220 80 186Z" fill="url(#jurado-aco)" />
          <path d="M130 131 V221" stroke="#6d6b6b" strokeWidth="2" />
          <path d="M84 200 Q130 226 176 200 L174 214 Q130 240 86 214Z" fill="#6e3b1a" />
          <rect x="119" y="209" width="22" height="18" rx="3" fill="url(#jurado-ouro)" />
        </g>
        <g fill="url(#jurado-ouro)" stroke="#6b3c10" strokeWidth="2" strokeLinejoin="round">
          <path d="M116 160 H140 V186 Q128 192 116 186Z" />
          <path d="M140 165 H147 Q151 173 147 181 H140" fill="none" strokeWidth="4" />
          <path d="M113 161 Q114 151 121 154 Q128 146 134 154 Q143 151 143 161Z" fill="#fff3d3" />
        </g>

        {/* Elmo: por dentro só há escuridão e fogo */}
        <g className="jurado-cabeca">
          <path
            className="jurado-pluma"
            d="M130 40 Q120 4 150 6 Q196 2 210 46 Q218 72 204 92 Q204 66 186 54 Q190 66 184 74 Q174 48 150 44Z"
            fill="#b8322c"
            stroke={TRACO}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M104 124 H156 L164 142 Q130 154 96 142Z" fill="url(#jurado-aco)" stroke={TRACO} strokeWidth="3" />
          <path d="M86 90 Q84 34 130 32 Q176 34 174 90 L168 122 Q130 138 92 122Z" fill="url(#jurado-aco)" stroke={TRACO} strokeWidth="3" />
          <path d="M96 74 H164 V104 Q130 126 96 104Z" fill="#0d0806" />
          <g className="jurado-olhos">
            <ellipse cx="114" cy="88" rx="15" ry="13" fill="url(#jurado-fogo)" />
            <ellipse cx="146" cy="88" rx="15" ry="13" fill="url(#jurado-fogo)" />
            <path d="M114 74 Q123 86 114 96 Q105 86 114 74Z" fill="#ffd873" />
            <path d="M146 74 Q155 86 146 96 Q137 86 146 74Z" fill="#ffd873" />
          </g>
          <path d="M124 32 H136 V72 H124Z" fill="url(#jurado-ouro)" stroke={TRACO} strokeWidth="2.5" />
          {/* Viseira: gira pelos parafusos do lado do elmo */}
          <g className="jurado-viseira" stroke={TRACO} strokeWidth="3" strokeLinejoin="round">
            <path d="M88 76 H172 L170 100 Q152 128 130 136 Q108 128 90 100Z" fill="url(#jurado-aco)" />
            <path d="M98 86 L125 90 V97 L99 94Z M162 86 L135 90 V97 L161 94Z" fill="#0d0806" strokeWidth="2" />
            <path d="M130 78 V134" stroke="#6d6b6b" strokeWidth="2" />
            <path d="M108 108v8M116 111v9M144 111v9M152 108v8" strokeWidth="3.5" strokeLinecap="round" />
          </g>
          <g className="jurado-brilho">
            <ellipse cx="112" cy="91" rx="9" ry="3" fill="#ffb13d" />
            <ellipse cx="148" cy="91" rx="9" ry="3" fill="#ffb13d" />
          </g>
          <circle cx="88" cy="80" r="6" fill="url(#jurado-ouro)" stroke={TRACO} strokeWidth="2.5" />
          <circle cx="172" cy="80" r="6" fill="url(#jurado-ouro)" stroke={TRACO} strokeWidth="2.5" />
          {humor === "surdo" && (
            <g stroke="#e8e0d0" strokeWidth="1.5" fill="none" opacity="0.9">
              <path d="M172 60 L206 40 M172 60 L212 66 M172 60 L198 90 M184 53 Q190 60 187 63 Q188 72 181 71 M195 47 Q203 58 199 64 Q200 78 189 79" />
            </g>
          )}
        </g>

        {tambor && (
          <g stroke={TRACO} strokeWidth="3" strokeLinejoin="round">
            <path d="M74 214 V258 Q130 286 186 258 V214Z" fill="#8b2e2e" />
            <path d="M76 226 L98 268 L120 232 L142 274 L164 232 L184 260" fill="none" stroke="#f0c877" strokeWidth="3" />
            <ellipse cx="130" cy="214" rx="56" ry="16" fill="#f3e2bd" />
            <path d="M74 214 A56 16 0 0 0 186 214 V223 A56 16 0 0 1 74 223Z" fill="url(#jurado-ouro)" />
          </g>
        )}

        <g transform="translate(72 150)">
          <g className="jurado-braco jurado-braco-e">
            <Braco />
            {tambor && (
              <g stroke={TRACO} strokeWidth="2.5">
                <path d="M-3 84 L-3 132 L3 132 L3 84Z" fill="#a9713c" />
                <circle cx="0" cy="134" r="7" fill="#e8c48a" />
              </g>
            )}
          </g>
        </g>
        <g transform="translate(188 150)">
          <g className="jurado-braco jurado-braco-d">
            <Braco />
            {tambor && (
              <g stroke={TRACO} strokeWidth="2.5">
                <path d="M-3 84 L-3 132 L3 132 L3 84Z" fill="#a9713c" />
                <circle cx="0" cy="134" r="7" fill="#e8c48a" />
              </g>
            )}
            {brinda && (
              // De cabeça para baixo aqui, porque o braço sobe no brinde.
              <g transform="translate(0 88) rotate(180)" stroke={TRACO} strokeWidth="3" strokeLinejoin="round">
                <path d="M17 -14 H28 Q34 0 28 14 H17" fill="none" stroke="#c98a35" strokeWidth="6" />
                <path d="M-18 -22 H18 V20 Q0 28 -18 20Z" fill="#9a5f2c" />
                <path d="M-18 -10 H18 M-18 10 H18" stroke="#e0a647" strokeWidth="5" />
                <path className="jurado-espuma" d="M-22 -20 Q-24 -34 -11 -32 Q-2 -44 8 -33 Q24 -35 22 -20 Q14 -14 8 -20 Q0 -12 -8 -20 Q-16 -14 -22 -20Z" fill="#fff6dd" />
              </g>
            )}
          </g>
        </g>
        {/* Ombreiras por cima dos braços */}
        <g stroke={TRACO} strokeWidth="3" strokeLinejoin="round">
          <path d="M50 162 Q48 128 84 130 Q98 136 94 160 Q72 150 50 162Z" fill="url(#jurado-aco)" />
          <path d="M210 162 Q212 128 176 130 Q162 136 166 160 Q188 150 210 162Z" fill="url(#jurado-aco)" />
          <path d="M50 162 Q72 150 94 160 L93 167 Q72 158 51 169Z M210 162 Q188 150 166 160 L167 167 Q188 158 209 169Z" fill="url(#jurado-ouro)" />
        </g>
      </g>
      {humor === "lenda" && (
        <g className="jurado-faiscas" fill="#ffd873">
          <path d="M30 60 l5 12 12 5 -12 5 -5 12 -5 -12 -12 -5 12 -5z" />
          <path d="M60 18 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4z" />
          <path d="M30 124 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" />
        </g>
      )}
    </svg>
  );
}
