type Particle = {
  x: number;
  y: number;
  r: number;
  rot: number;
  color: string;
  kind: "shard" | "fiber" | "sphere";
};

/** Deterministic pseudo-random sequence so every render is stable. */
function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COLORS = ["#2fbf9e", "#c08a3e", "#c96a4e", "#7fd8c8", "#e0d6bd"];

function generate(seed: number, emphasis: Particle["kind"]): Particle[] {
  const rnd = mulberry(seed);
  return Array.from({ length: 34 }, (_, i) => {
    const roll = rnd();
    const kind: Particle["kind"] =
      i < 3 ? emphasis : roll < 0.45 ? "shard" : roll < 0.75 ? "fiber" : "sphere";
    return {
      x: rnd() * 400,
      y: rnd() * 300,
      r: kind === "fiber" ? 14 + rnd() * 22 : kind === "sphere" ? 2 + rnd() * 3.5 : 3 + rnd() * 9,
      rot: rnd() * 360,
      color: COLORS[Math.floor(rnd() * COLORS.length)],
      kind,
    };
  });
}

function shardPoints(r: number, sides: number, seed: number): string {
  const rnd = mulberry(seed);
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    const rr = r * (0.65 + rnd() * 0.5);
    return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
  }).join(" ");
}

function Micrograph({ seed, emphasis }: { seed: number; emphasis: Particle["kind"] }) {
  const particles = generate(seed, emphasis);
  return (
    <svg
      viewBox="0 0 400 300"
      role="img"
      aria-label="Micrografía simulada de partículas"
      className="block h-auto w-full bg-[#0a2622]"
    >
      {/* subtle field vignette */}
      <defs>
        <radialGradient id={`vg-${seed}`} cx="50%" cy="45%" r="75%">
          <stop offset="0%" stopColor="#11403a" />
          <stop offset="100%" stopColor="#081d1a" />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill={`url(#vg-${seed})`} />
      {particles.map((p, i) => {
        const key = `${seed}-${i}`;
        if (p.kind === "fiber") {
          return (
            <path
              key={key}
              d={`M ${-p.r / 2} 0 Q 0 ${p.r * 0.22} ${p.r / 2} 0`}
              stroke={p.color}
              strokeWidth={1.2}
              fill="none"
              opacity={0.85}
              transform={`translate(${p.x} ${p.y}) rotate(${p.rot})`}
            />
          );
        }
        if (p.kind === "sphere") {
          return (
            <circle
              key={key}
              cx={p.x}
              cy={p.y}
              r={p.r}
              fill={p.color}
              opacity={0.85}
            />
          );
        }
        return (
          <g key={key} transform={`translate(${p.x} ${p.y}) rotate(${p.rot})`}>
            <polygon
              points={shardPoints(p.r, 5 + ((i * 7) % 3), seed * 31 + i)}
              fill={p.color}
              fillOpacity={0.28}
              stroke={p.color}
              strokeWidth={1}
              opacity={0.9}
            />
          </g>
        );
      })}
      {/* scale bar + frame ticks */}
      <g stroke="#e0d6bd" strokeWidth={1} opacity={0.8}>
        <line x1="320" y1="278" x2="380" y2="278" />
        <line x1="320" y1="274" x2="320" y2="282" />
        <line x1="380" y1="274" x2="380" y2="282" />
      </g>
      <text
        x="350"
        y="268"
        textAnchor="middle"
        fill="#e0d6bd"
        opacity={0.8}
        fontSize="9"
        fontFamily="'Space Mono', monospace"
      >
        100 µm
      </text>
    </svg>
  );
}

const FIGURES = [
  {
    seed: 11,
    emphasis: "fiber" as const,
    fig: "FIG. 01",
    title: "Fibra",
    caption: "Filamentos sintéticos elongados · poliéster y nailon",
    size: "420 µm",
  },
  {
    seed: 29,
    emphasis: "shard" as const,
    fig: "FIG. 02",
    title: "Fragmento",
    caption: "Restos irregulares por degradación de plásticos rígidos",
    size: "310 µm",
  },
  {
    seed: 47,
    emphasis: "sphere" as const,
    fig: "FIG. 03",
    title: "Esfera",
    caption: "Microesferas de cosméticos y abrasivos industriales",
    size: "95 µm",
  },
];

export default function Specimens() {
  return (
    <section className="border-t border-[var(--line)] bg-[var(--paper-soft)]">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-32">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="reveal font-mono-sci text-[10px] uppercase tracking-[0.24em] text-[var(--petrol)]">
              Caracterización de imágenes
            </p>
            <h2 className="reveal font-display mt-4 text-[clamp(2rem,5vw,3.6rem)] leading-[1.05]">
              Lo que el modelo
              <br />
              aprende a ver.
            </h2>
          </div>
          <p className="reveal max-w-[38ch] text-sm leading-relaxed text-[var(--ink-soft)]">
            El sistema distingue fibras y fragmentos por criterios
            morfológicos, mide el tamaño en micrómetros y extrae el color RGB
            de los píxeles de cada partícula segmentada.
          </p>
        </div>

        <div className="mt-16 grid gap-10 md:grid-cols-3 md:gap-8">
          {FIGURES.map((f, i) => (
            <figure
              key={f.fig}
              className={`reveal group ${i === 1 ? "md:translate-y-10" : ""}`}
            >
              <div className="overflow-hidden border border-[var(--line-strong)]">
                <div className="transition-transform duration-500 ease-out group-hover:scale-[1.04]">
                  <Micrograph seed={f.seed} emphasis={f.emphasis} />
                </div>
              </div>
              <figcaption className="mt-4 flex items-baseline justify-between gap-4">
                <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--petrol)]">
                  {f.fig}
                </span>
                <span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">
                  {f.size}
                </span>
              </figcaption>
              <h3 className="font-display mt-2 text-2xl">{f.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--ink-soft)]">
                {f.caption}
              </p>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
