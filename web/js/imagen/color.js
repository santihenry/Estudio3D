// Conversiones de color. Las mezclas se hacen en RGB lineal (es luz) y las
// comparaciones en OKLab (es percepción).

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export const linealDeByte = (b) => LIN[b];

export function byteDeLineal(c) {
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

export function linealDeHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [LIN[(n >> 16) & 255], LIN[(n >> 8) & 255], LIN[n & 255]];
}

export const hexDeLineal = (c) =>
  '#' + c.map((v) => byteDeLineal(v).toString(16).padStart(2, '0')).join('').toUpperCase();

export function oklab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function linealDeOklab(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.max(0, Math.min(1, v)));
}

export const oklabDeHex = (hex) => oklab(...linealDeHex(hex));

export function luminancia(hex) {
  const [r, g, b] = linealDeHex(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Filamento de la lista más parecido a un color OKLab. El tono pesa más que
 * la claridad: un gris casi negro tiene que ir a negro y no a azul marino.
 */
export function masParecido(lab, lista) {
  // OKLab exagera las diferencias entre oscuros; esta curva (Ottosson) lo corrige
  const claridad = (L) => { const x = 1.17087 * L - 0.206; return 0.5 * (x + Math.sqrt(x * x + 0.140505 * L)); };
  let mejor = null, dm = Infinity;
  for (const f of lista) {
    const q = oklabDeHex(f.hex);
    const d = (claridad(q[0]) - claridad(lab[0])) ** 2 + 3 * ((q[1] - lab[1]) ** 2 + (q[2] - lab[2]) ** 2);
    if (d < dm) { dm = d; mejor = f; }
  }
  return mejor;
}
