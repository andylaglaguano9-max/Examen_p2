// NetflixDB no incluye imágenes. Cada portada se dibuja a partir del título:
// el mismo título produce siempre la misma ilustración.
const palettes = [
  ['#2b1320', '#c2413b', '#f3a45c'], ['#0f2a33', '#1f7a78', '#e8c468'], ['#1d1a3a', '#5b55b8', '#f08a7b'],
  ['#2a1f12', '#a8641f', '#f2d08b'], ['#12261c', '#3a7d54', '#d9dc8a'], ['#2c1430', '#94397c', '#f5b16d'],
  ['#14202e', '#3c6e9f', '#f0e2c4'], ['#301712', '#d1582f', '#8fc5c0'],
];

function hash(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
}

/** Generador pseudoaleatorio con semilla: no usa Math.random para que el dibujo sea estable. */
function generator(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function Art({ title, className }: { title: string; className?: string }) {
  const seed = hash(title);
  const next = generator(seed);
  const [dark, mid, light] = palettes[seed % palettes.length];
  const range = (a: number, b: number) => a + next() * (b - a);
  const x = range(50, 150);
  const y = range(70, 140);
  const r = range(38, 62);
  const motif = (seed >>> 8) % 6;

  return (
    <svg className={className} viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="200" height="300" fill={dark} />
      {motif === 0 && <>{/* Sol y cordillera */}
        <rect width="200" height="190" fill={mid} /><circle cx={x} cy={y} r={r} fill={light} />
        {[0, 1, 2].map((i) => <path key={i} fill={dark} opacity={0.45 + i * 0.27}
          d={`M0 300V${range(170, 200) + i * 25}L${range(30, 70)} ${range(120, 150) + i * 30}L${range(90, 120)} ${range(180, 200) + i * 20}L${range(140, 170)} ${range(130, 160) + i * 28}L200 ${range(180, 200) + i * 20}V300Z`} />)}</>}
      {motif === 1 && <>{/* Arcos concéntricos */}
        {[150, 122, 94, 66, 38].map((s, i) => <circle key={s} cx={x} cy={150} r={s} fill={[mid, dark, light, dark, mid][i]} />)}
        <rect y="150" width="200" height="150" fill={dark} /></>}
      {motif === 2 && <>{/* Haces de luz */}
        {Array.from({ length: 9 }, (_, i) => <path key={i} fill={i % 2 ? mid : light} opacity={i % 2 ? 1 : 0.85}
          d={`M${x} ${y}L${-260 + i * 80} 340L${-215 + i * 80} 340Z`} />)}
        <circle cx={x} cy={y} r={r * 0.55} fill={light} /></>}
      {motif === 3 && <>{/* Ciudad de noche */}
        <rect width="200" height="300" fill={mid} /><circle cx={x} cy={y - 20} r={r * 0.7} fill={light} />
        {Array.from({ length: 8 }, (_, i) => { const top = range(110, 215); return <g key={i}>
          <rect x={i * 26 - 4} y={top} width="26" height="300" fill={dark} />
          {[0, 1, 2].map((w) => next() > 0.35 && <rect key={w} x={i * 26 + 3 + (w % 2) * 9} y={top + 12 + w * 18} width="5" height="8" fill={light} />)}</g>; })}</>}
      {motif === 4 && <>{/* Olas */}
        <circle cx={x} cy={y} r={r} fill={light} />
        {[0, 1, 2, 3].map((i) => { const top = 130 + i * 32; return <path key={i} fill={i % 2 ? dark : mid}
          d={`M0 ${top}Q25 ${top - 24} 50 ${top}T100 ${top}T150 ${top}T200 ${top}V300H0Z`} />; })}</>}
      {motif === 5 && <>{/* Composición geométrica */}
        <rect width="100" height="150" fill={mid} /><rect x="100" y="150" width="100" height="150" fill={mid} />
        <path d="M100 0A100 100 0 0 1 200 100H100Z" fill={light} /><path d="M0 150H100A100 100 0 0 1 0 250Z" fill={light} />
        <circle cx="150" cy="200" r="32" fill={dark} /><circle cx="50" cy="75" r={r * 0.6} fill={dark} /></>}
    </svg>
  );
}
