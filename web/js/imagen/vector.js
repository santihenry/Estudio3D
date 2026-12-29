// De una imagen a un SVG de formas rellenas. Va en este orden:
//   mejorar   saca el ruido del JPG y agranda sin escalones
//   separar   cada punto a un color plano; los bordes borrosos no crean colores
//   trazar    contornos con curvas
// Los contornos se trazan por tramos compartidos: el borde entre dos colores es
// una sola curva, usada por los dos, así que no quedan huecos ni encimados.

import { linealDeByte, oklab, linealDeOklab, hexDeLineal } from './color.js';
import { paleta, limpiar } from './motor.js';

// ---------------------------------------------------------------- mejorar

/** Filtro bilateral: aplana el ruido y respeta los bordes. `fuerza` de 0 a 100. */
export function sacarRuido(pix, W, H, fuerza) {
  if (fuerza <= 0) return pix;
  const r = fuerza > 60 ? 3 : 2, s = 6 + fuerza * 0.55, lado = 2 * r + 1;
  const tono = new Float32Array(1024), lugar = new Float32Array(lado * lado);
  for (let i = 0; i < 1024; i++) tono[i] = Math.exp(-((i * 0.75) ** 2) / (2 * s * s));
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) lugar[(y + r) * lado + x + r] = Math.exp(-(x * x + y * y) / (r * r));
  const out = new Uint8ClampedArray(pix.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    out[i + 3] = pix[i + 3];
    let a = 0, b = 0, c = 0, t = 0;
    for (let v = -r; v <= r; v++) {
      const yy = y + v;
      if (yy < 0 || yy >= H) continue;
      for (let u = -r; u <= r; u++) {
        const xx = x + u;
        if (xx < 0 || xx >= W) continue;
        const j = (yy * W + xx) * 4;
        if (pix[j + 3] < 8) continue;
        const d = Math.abs(pix[j] - pix[i]) + Math.abs(pix[j + 1] - pix[i + 1]) + Math.abs(pix[j + 2] - pix[i + 2]);
        const w = tono[d] * lugar[(v + r) * lado + u + r];
        a += pix[j] * w; b += pix[j + 1] * w; c += pix[j + 2] * w; t += w;
      }
    }
    if (t > 0) { out[i] = a / t; out[i + 1] = b / t; out[i + 2] = c / t; }
  }
  return out;
}

const lanczos = (x) => { if (x === 0) return 1; if (Math.abs(x) >= 3) return 0; const p = Math.PI * x; return (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p); };

/** Agranda con Lanczos, un eje por vez. */
export function agrandar(pix, W, H, W2, H2) {
  if (W2 === W && H2 === H) return pix;
  const pesos = (n, m) => Array.from({ length: m }, (_, i) => {
    const c = ((i + 0.5) * n) / m - 0.5, a = Math.floor(c) - 2, w = [];
    let s = 0;
    for (let k = 0; k < 6; k++) s += w[k] = lanczos(c - a - k);
    return { j: w.map((_, k) => Math.max(0, Math.min(n - 1, a + k))), w: w.map((v) => v / s) };
  });
  // Con la transparencia multiplicada, el color de lo invisible no ensucia el borde
  const m = new Float32Array(W2 * H * 4), px = pesos(W, W2), py = pesos(H, H2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W2; x++) {
    const { j, w } = px[x], o = (y * W2 + x) * 4;
    for (let k = 0; k < 6; k++) {
      const i = (y * W + j[k]) * 4, al = pix[i + 3] / 255, v = w[k] * al;
      m[o] += pix[i] * v; m[o + 1] += pix[i + 1] * v; m[o + 2] += pix[i + 2] * v; m[o + 3] += w[k] * al;
    }
    // Lanczos rebota al lado de los bordes: no puede pasarse de los dos de al lado
    const p = (y * W + j[2]) * 4, q = (y * W + j[3]) * 4, ap = pix[p + 3] / 255, aq = pix[q + 3] / 255;
    for (let c = 0; c < 4; c++) {
      const u = c < 3 ? pix[p + c] * ap : ap, v = c < 3 ? pix[q + c] * aq : aq;
      m[o + c] = Math.max(Math.min(u, v), Math.min(Math.max(u, v), m[o + c]));
    }
  }
  const out = new Uint8ClampedArray(W2 * H2 * 4), s = [0, 0, 0, 0];
  for (let y = 0; y < H2; y++) {
    const { j, w } = py[y];
    for (let x = 0; x < W2; x++) {
      const o = (y * W2 + x) * 4, p = (j[2] * W2 + x) * 4, q = (j[3] * W2 + x) * 4;
      for (let c = 0; c < 4; c++) {
        let v = 0;
        for (let k = 0; k < 6; k++) v += m[(j[k] * W2 + x) * 4 + c] * w[k];
        s[c] = Math.max(Math.min(m[p + c], m[q + c]), Math.min(Math.max(m[p + c], m[q + c]), v));
      }
      if (s[3] > 0.004) { out[o] = s[0] / s[3]; out[o + 1] = s[1] / s[3]; out[o + 2] = s[2] / s[3]; }
      out[o + 3] = s[3] * 255;
    }
  }
  return out;
}

/** Afirma los bordes sin pasarse de los tonos que ya hay al lado: no deja halo. */
export function enfocar(pix, W, H, paso, fuerza) {
  if (fuerza <= 0) return pix;
  const r = Math.max(1, Math.round(paso * 0.9)), k = (fuerza / 100) * 3;
  const out = new Uint8ClampedArray(pix);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const x0 = Math.max(0, x - r), x1 = Math.min(W - 1, x + r), y0 = Math.max(0, y - r) * W, y1 = Math.min(H - 1, y + r) * W, yy = y * W;
    const v = [y0 + x0, y0 + x, y0 + x1, yy + x0, yy + x1, y1 + x0, y1 + x, y1 + x1];
    for (let c = 0; c < 3; c++) {
      let s = 0, lo = pix[i + c], hi = lo;
      for (const j of v) { const q = pix[j * 4 + c]; s += q; if (q < lo) lo = q; if (q > hi) hi = q; }
      out[i + c] = Math.max(lo, Math.min(hi, pix[i + c] + k * (pix[i + c] - s / 8)));
    }
  }
  return out;
}

/** Estira los tonos para que lo más claro sea blanco y lo más oscuro, negro. */
export function estirarTonos(pix) {
  const h = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < pix.length; i += 4) if (pix[i + 3] > 127) { h[Math.round(pix[i] * 0.2126 + pix[i + 1] * 0.7152 + pix[i + 2] * 0.0722)]++; n++; }
  const en = (q) => { let s = 0, i = 0; while (i < 255 && (s += h[i]) <= n * q) i++; return i; };
  const lo = en(0.01), hi = en(0.99);
  if (hi - lo < 30) return pix;
  const out = new Uint8ClampedArray(pix);
  for (let i = 0; i < pix.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = ((pix[i + c] - lo) * 255) / (hi - lo);
  return out;
}

// ---------------------------------------------------------------- separar

// OKLab exagera las diferencias entre oscuros: esta curva (Ottosson) lo corrige
const claridad = (L) => { const x = 1.17087 * L - 0.206; return 0.5 * (x + Math.sqrt(x * x + 0.140505 * L)); };
const sinClaridad = (l) => (l * (l + 0.206)) / (1.17087 * (l + 0.03));

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** El color de la lista que corresponde a `lab`, o -1 si ya no está. */
export function masCerca(col, lab) {
  let m = -1, dm = 0.05;
  col.forEach((c, k) => { const d = dist(c, lab); if (d < dm) { dm = d; m = k; } });
  return m;
}

/** Cuántos colores tiene de verdad: junta los parecidos y descarta los ínfimos. */
function paletaAuto(lab, peso) {
  let c = paleta(lab, peso, 20).map(({ lab: l, peso: p }) => ({ lab: l, peso: p }));
  for (;;) {
    let m = null, dm = 0.11;
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
      const d = dist(c[i].lab, c[j].lab);
      if (d < dm) { dm = d; m = [i, j]; }
    }
    if (!m) break;
    const [a, b] = [c[m[0]], c[m[1]]], t = a.peso + b.peso;
    // Queda el del que más ocupa, casi sin correrse
    const lab2 = a.lab.map((v, k) => (v * a.peso + b.lab[k] * b.peso) / t);
    c = c.filter((_, k) => k !== m[0] && k !== m[1]).concat({ lab: lab2, peso: t });
  }
  // A un color poco usado se le exige menos cuanto más distinto es: un texto
  // finito negro cuenta, una sombra apenas distinta no
  c.sort((a, b) => b.peso - a.peso);
  const buenos = [];
  for (const q of c) {
    const d = Math.min(...buenos.map((b) => dist(b.lab, q.lab)));
    if (!buenos.length || q.peso > Math.min(0.002, 0.000004 / d ** 3)) buenos.push(q);
  }
  return buenos;
}

/** Marca en `b` lo que está a menos de R de la clase k (en cuadrado); con `no`, de lo que no es k. */
function ensanchar(cls, k, a, b, W, H, R, no = false) {
  const N = W * H;
  for (let y = 0; y < N; y += W) {
    let ultimo = -1e9;
    for (let i = y; i < y + W; i++) { if ((cls[i] === k) !== no) ultimo = i; a[i] = i - ultimo <= R ? 1 : 0; }
    ultimo = 1e9;
    for (let i = y + W - 1; i >= y; i--) { if ((cls[i] === k) !== no) ultimo = i; if (ultimo - i <= R) a[i] = 1; }
  }
  // Por filas y no por columnas: la memoria se lee de corrido
  const u = new Int32Array(W).fill(-1e9);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { if (a[i]) u[x] = y; b[i] = y - u[x] <= R ? 1 : 0; }
  u.fill(1e9);
  for (let y = H - 1, i = N - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--, i--) { if (a[i]) u[x] = y; if (u[x] - y <= R) b[i] = 1; }
}

/**
 * En un trazo de un píxel el color sale mezclado con el fondo. Se busca con qué
 * color de la paleta la mezcla da justo ese tono. -1 si es más fondo que trazo.
 */
function deTrazo(lab, i, f, col) {
  let m = -1, dm = Infinity;
  const p = [0, 1, 2].map((k) => lab[i * 3 + k] - lab[f * 3 + k]);
  for (let c = 0; c < col.length; c++) {
    const v = [0, 1, 2].map((k) => col[c][k] - lab[f * 3 + k]), l = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
    if (l < 0.006) continue;
    const t = (p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) / l, u = Math.min(1, t);
    if (t < 0.3) continue;
    const d = Math.hypot(p[0] - v[0] * u, p[1] - v[1] * u, p[2] - v[2] * u) + 0.12 * (1 - u) * Math.sqrt(l);
    if (d < dm) { dm = d; m = c; }
  }
  return m;
}

function etiquetar(lab, vacio, W, H, paso, n) {
  const N = W * H, d = Math.max(1, Math.round(paso));
  const peso = new Float32Array(N), plano = new Uint8Array(N), rampa = new Uint8Array(N), fondo = new Int32Array(N), w = Math.round(paso * 2.2);
  const d2p = (i, j) => { const a = lab[i * 3] - lab[j * 3], b = lab[i * 3 + 1] - lab[j * 3 + 1], c = lab[i * 3 + 2] - lab[j * 3 + 2]; return a * a + b * b + c * c; };
  const sep = (i, j) => Math.sqrt(d2p(i, j)), orillas = [0, 0, 0, 0];
  const entre = (i, a, b) => { const ab = sep(a, b), pa = sep(i, a), pb = sep(i, b); return ab > 0.05 && pa + pb < ab * 1.15 && Math.min(pa, pb) > ab * 0.12; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (vacio[i]) continue;
    // Los vecinos se miran a un píxel de la imagen original, no de la agrandada
    const v = orillas;
    v[0] = y * W + Math.max(0, x - d); v[1] = y * W + Math.min(W - 1, x + d); v[2] = Math.max(0, y - d) * W + x; v[3] = Math.min(H - 1, y + d) * W + x;
    for (let k = 0; k < 4; k++) if (vacio[v[k]]) v[k] = i;
    plano[i] = d2p(v[0], v[1]) + d2p(v[2], v[3]) < 0.0025 ? 1 : 0;
    if (!plano[i]) rampa[i] = entre(i, v[0], v[1]) || entre(i, v[2], v[3]) ? 1 : 0;
    // Un trazo finito: a los dos lados hay lo mismo y en el medio otra cosa
    for (let k = 0; k < 4 && !fondo[i]; k++) {
      const dx = k === 1 ? 0 : w, dy = k === 0 ? 0 : k === 3 ? -w : w;
      if (x < dx || x + dx >= W || y < Math.abs(dy) || y + Math.abs(dy) >= H) continue;
      const p = i - dy * W - dx, q = i + dy * W + dx;
      if (d2p(i, p) < 0.01 || d2p(i, q) < 0.01 || d2p(p, q) > 0.0036 || vacio[p] || vacio[q]) continue;
      fondo[i] = p + 1;
    }
    peso[i] = fondo[i] ? (plano[i] ? 1 : 0.002) : plano[i] ? 1 : rampa[i] ? 0.0005 : 0.03;
  }
  const col = (n ? paleta(lab, peso, n) : paletaAuto(lab, peso)).map((c) => c.lab);
  const cls = new Int16Array(N).fill(-1);
  const d2 = (i, k) => (lab[i * 3] - col[k][0]) ** 2 + (lab[i * 3 + 1] - col[k][1]) ** 2 + (lab[i * 3 + 2] - col[k][2]) ** 2;
  for (let i = 0; i < N; i++) {
    if (vacio[i]) continue;
    if (fondo[i]) { cls[i] = deTrazo(lab, i, fondo[i] - 1, col); if (cls[i] >= 0) continue; }
    let m = 0, dm = Infinity;
    for (let k = 0; k < col.length; k++) { const v = d2(i, k); if (v < dm) { dm = v; m = k; } }
    if (plano[i] || (dm < 0.004 && !rampa[i])) cls[i] = m;
  }
  // En un borde sólo compiten los colores que hay cerca: así el corte cae justo
  // en la mitad de la transición, y ahí no aparece un tercer color
  const pend = new Int16Array(N), cerca = new Uint8Array(N), a = new Uint8Array(N), mejor = new Float32Array(N).fill(Infinity);
  const R = Math.max(2, Math.round(d * 1.8));
  for (let k = 0; k < col.length; k++) {
    ensanchar(cls, k, a, cerca, W, H, R);
    for (let i = 0; i < N; i++) if (cerca[i] && !vacio[i] && cls[i] < 0) { const v = d2(i, k); if (v < mejor[i]) { mejor[i] = v; pend[i] = k; } }
  }
  for (let i = 0; i < N; i++) if (mejor[i] < Infinity) cls[i] = pend[i];
  // Lo que haya quedado lejos de todo toma el color más parecido
  for (let i = 0; i < N; i++) if (!vacio[i] && cls[i] < 0) {
    let m = 0, dm = Infinity;
    for (let k = 0; k < col.length; k++) { const v = d2(i, k); if (v < dm) { dm = v; m = k; } }
    cls[i] = m;
  }
  quitarHalos(lab, cls, col, W, H, d, fondo);
  return { cls, col };
}

/**
 * Un borde muy borroso puede dejar una cinta de un color intermedio (un marrón
 * entre el rojo y el blanco). Si una franja angosta está entre dos colores y es
 * mezcla de los dos, se reparte entre ellos.
 */
function quitarHalos(lab, cls, col, W, H, d, fondo) {
  const N = W * H, K = Math.min(31, col.length), fino = new Uint8Array(N), cerca = new Uint32Array(N);
  const a = new Uint8Array(N), b = new Uint8Array(N), hondo = new Uint8Array(N);
  const r = Math.max(1, Math.round(d * 1.4));
  for (let k = 0; k < K; k++) {
    // Lo que queda después de achicar y volver a agrandar es lo ancho
    ensanchar(cls, k, a, b, W, H, r, true);
    for (let i = 0; i < N; i++) hondo[i] = cls[i] === k && !b[i] ? 1 : 0;
    ensanchar(hondo, 1, a, b, W, H, r);
    for (let i = 0; i < N; i++) if (cls[i] === k && !b[i]) fino[i] = 1;
    ensanchar(hondo, 1, a, b, W, H, r + Math.round(d * 3.2));
    for (let i = 0; i < N; i++) if (b[i]) cerca[i] |= 1 << k;
  }
  // Entre qué dos colores puede caer cada uno
  const mezcla = col.map((c, k) => {
    const l = [];
    for (let i = 0; i < K; i++) for (let j = i + 1; j < K; j++) {
      if (i === k || j === k) continue;
      const ab = dist(col[i], col[j]), pa = dist(c, col[i]), pb = dist(c, col[j]);
      if (pa + pb < ab * 1.25) l.push([(1 << i) | (1 << j), i, j]);
    }
    return l;
  });
  for (let i = 0; i < N; i++) {
    if (!fino[i]) continue;
    let m = -1, dm = Infinity;
    for (const [bits, p, q] of mezcla[cls[i]]) {
      if ((cerca[i] & bits) !== bits) continue;
      for (const k of [p, q]) { const v = (lab[i * 3] - col[k][0]) ** 2 + (lab[i * 3 + 1] - col[k][1]) ** 2 + (lab[i * 3 + 2] - col[k][2]) ** 2; if (v < dm) { dm = v; m = k; } }
    }
    if (m >= 0) cls[i] = m;
  }
}

/** Redondea los contornos: cada punto toma el color que domina a su alrededor. */
function suavizar(cls, W, H, r, K) {
  if (r < 1) return cls;
  const N = W * H, res = Int16Array.from(cls), mejor = new Int32Array(N), a = new Int32Array(N), b = new Int32Array(N), col = new Int32Array(W);
  const filas = (de, a_) => {
    for (let f = 0; f < N; f += W) {
      let s = de[f] * (r + 1);
      for (let x = 1; x <= r; x++) s += de[f + Math.min(W - 1, x)];
      for (let x = 0; x < W; x++) {
        a_[f + x] = s;
        s += de[f + (x + r + 1 < W ? x + r + 1 : W - 1)] - de[f + (x > r ? x - r : 0)];
      }
    }
  };
  const columnas = (de, a_) => {
    for (let x = 0; x < W; x++) col[x] = de[x] * (r + 1);
    for (let y = 1; y <= r; y++) { const f = Math.min(H - 1, y) * W; for (let x = 0; x < W; x++) col[x] += de[f + x]; }
    for (let y = 0; y < H; y++) {
      const f = y * W, entra = Math.min(H - 1, y + r + 1) * W, sale = Math.max(0, y - r) * W;
      for (let x = 0; x < W; x++) { a_[f + x] = col[x]; col[x] += de[entra + x] - de[sale + x]; }
    }
  };
  for (let k = 0; k < K; k++) {
    for (let i = 0; i < N; i++) a[i] = cls[i] === k ? 1 : 0;
    // Dos pasadas por eje se acercan a un desenfoque redondo
    filas(a, b); filas(b, a); columnas(a, b); columnas(b, a);
    for (let i = 0; i < N; i++) if (cls[i] >= 0 && a[i] > mejor[i]) { mejor[i] = a[i]; res[i] = k; }
  }
  return res;
}

/** Vacía el color que rodea el dibujo. Con `huecos`, también donde quedó encerrado. */
function quitarFondo(cls, W, H, K, huecos) {
  const cuenta = new Float64Array(K), orilla = [];
  for (let x = 0; x < W; x++) orilla.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) orilla.push(y * W, y * W + W - 1);
  for (const i of orilla) if (cls[i] >= 0) cuenta[cls[i]]++;
  const f = cuenta.indexOf(Math.max(...cuenta));
  if (!(cuenta[f] > 0)) return;
  if (huecos) { for (let i = 0; i < cls.length; i++) if (cls[i] === f) cls[i] = -1; return; }
  const pila = [];
  const ver = (i) => { if (cls[i] === f) { cls[i] = -1; pila.push(i); } };
  orilla.forEach(ver);
  while (pila.length) {
    const i = pila.pop(), x = i % W;
    if (x > 0) ver(i - 1);
    if (x < W - 1) ver(i + 1);
    if (i >= W) ver(i - W);
    if (i < cls.length - W) ver(i + W);
  }
}

/** Corte entre claro y oscuro que mejor separa los dos grupos (Otsu). */
function corteAuto(lab, vacio) {
  const h = new Float64Array(256);
  let n = 0, s = 0;
  for (let i = 0; i < vacio.length; i++) if (!vacio[i]) { const v = Math.max(0, Math.min(255, Math.round(lab[i * 3] * 255))); h[v]++; n++; s += v; }
  let a = 0, sa = 0, mejor = -1, lo = 127, hi = 127;
  for (let t = 0; t < 255; t++) {
    a += h[t]; sa += t * h[t];
    if (!a || a === n) continue;
    const v = a * (n - a) * (sa / a - (s - sa) / (n - a)) ** 2;
    if (v > mejor * 1.000001) { mejor = v; lo = hi = t; } else if (v >= mejor * 0.999999) hi = t;
  }
  return mejor > 0 ? (lo + hi) / 2 / 255 : 1;
}

// ---------------------------------------------------------------- trazar

const X = 0, Y = 1;
const suma = (a, b, k = 1) => [a[X] + b[X] * k, a[Y] + b[Y] * k];
const punto = (a, b) => a[X] * b[X] + a[Y] * b[Y];
const versor = (a) => { const l = Math.hypot(a[X], a[Y]) || 1; return [a[X] / l, a[Y] / l]; };

/** Bordes entre clases, cortados en los puntos donde se juntan tres o más. */
function tramos(cls, W, H) {
  const V = W + 1, en = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : cls[y * W + x]);
  // Lado h: de (x,y) a (x+1,y). Lado v: de (x,y) a (x,y+1)
  const hz = new Uint8Array(V * (H + 1)), vt = new Uint8Array(V * (H + 1)), grado = new Uint8Array(V * (H + 1));
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const i = y * V + x;
    if (x < W && en(x, y - 1) !== en(x, y)) { hz[i] = 1; grado[i]++; grado[i + 1]++; }
    if (y < H && en(x - 1, y) !== en(x, y)) { vt[i] = 1; grado[i]++; grado[i + V]++; }
  }
  const salida = [];
  const seguir = (ini, dir) => {
    const pts = [[ini % V, Math.floor(ini / V)]];
    let i = ini, d = dir, izq, der;
    for (;;) {
      const x = i % V, y = Math.floor(i / V);
      if (izq === undefined) {
        [izq, der] = d === 0 ? [en(x, y - 1), en(x, y)] : d === 1 ? [en(x, y), en(x - 1, y)] : d === 2 ? [en(x - 1, y), en(x - 1, y - 1)] : [en(x - 1, y - 1), en(x, y - 1)];
      }
      if (d === 0) { hz[i] = 0; i += 1; } else if (d === 1) { vt[i] = 0; i += V; } else if (d === 2) { i -= 1; hz[i] = 0; } else { i -= V; vt[i] = 0; }
      pts.push([i % V, Math.floor(i / V)]);
      if (i === ini || grado[i] !== 2) break;
      const sig = hz[i] ? 0 : vt[i] ? 1 : i % V > 0 && hz[i - 1] ? 2 : i >= V && vt[i - V] ? 3 : -1;
      if (sig < 0) break;
      d = sig;
    }
    salida.push({ pts, izq, der, a: ini, b: i, lazo: i === ini && grado[i] === 2 });
  };
  for (const nudos of [true, false]) for (let i = 0; i < grado.length; i++) {
    if (!grado[i] || (grado[i] !== 2) !== nudos) continue;
    if (hz[i]) seguir(i, 0);
    if (vt[i]) seguir(i, 1);
    if (nudos && i % V > 0 && hz[i - 1]) seguir(i, 2);
    if (nudos && i >= V && vt[i - V]) seguir(i, 3);
  }
  return salida;
}

/** Curva de Bézier que pasa cerca de los puntos (Schneider). */
function ajustar(p, a, b, t1, t2, tol, sale, hondo = 0) {
  const n = b - a, P0 = p[a], P3 = p[b];
  const cuerda = Math.hypot(P3[X] - P0[X], P3[Y] - P0[Y]);
  // Casi recta: una línea
  let desvio = 0;
  const u0 = versor(suma(P3, P0, -1));
  for (let i = a + 1; i < b; i++) desvio = Math.max(desvio, Math.abs((p[i][X] - P0[X]) * u0[Y] - (p[i][Y] - P0[Y]) * u0[X]));
  if (n < 2 || (cuerda > 0 && desvio < tol * 0.55 && punto(t1, u0) > 0.9 && punto(t2, u0) < -0.9)) { sale.push(['L', P3]); return; }
  let u = [0];
  for (let i = a + 1; i <= b; i++) u.push(u[u.length - 1] + Math.hypot(p[i][X] - p[i - 1][X], p[i][Y] - p[i - 1][Y]));
  const largo = u[n];
  u = u.map((v) => v / largo);
  let peor = 0, corte = a + (n >> 1);
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let i = 0; i <= n; i++) {
      const t = u[i], m = 1 - t, b0 = m * m * m, b1 = 3 * t * m * m, b2 = 3 * t * t * m, b3 = t * t * t;
      const A1 = [t1[X] * b1, t1[Y] * b1], A2 = [t2[X] * b2, t2[Y] * b2];
      const q = [p[a + i][X] - P0[X] * (b0 + b1) - P3[X] * (b2 + b3), p[a + i][Y] - P0[Y] * (b0 + b1) - P3[Y] * (b2 + b3)];
      c00 += punto(A1, A1); c01 += punto(A1, A2); c11 += punto(A2, A2); x0 += punto(A1, q); x1 += punto(A2, q);
    }
    const det = c00 * c11 - c01 * c01;
    let l1 = det ? (x0 * c11 - x1 * c01) / det : 0, l2 = det ? (c00 * x1 - c01 * x0) / det : 0;
    // Manijas al revés o larguísimas harían un rulo
    if (!(l1 > cuerda * 1e-3 && l2 > cuerda * 1e-3) || l1 > largo || l2 > largo) l1 = l2 = Math.min(largo, cuerda || largo) / 3;
    const P1 = suma(P0, t1, l1), P2 = suma(P3, t2, l2);
    const B = (t) => { const m = 1 - t; return [0, 1].map((k) => m * m * m * P0[k] + 3 * t * m * m * P1[k] + 3 * t * t * m * P2[k] + t * t * t * P3[k]); };
    peor = 0;
    for (let i = 1; i < n; i++) { const q = B(u[i]), e = Math.hypot(q[X] - p[a + i][X], q[Y] - p[a + i][Y]); if (e > peor) { peor = e; corte = a + i; } }
    if (peor <= tol) { sale.push(['C', P1, P2, P3]); return; }
    if (peor > tol * 5) break;
    // Newton: acercar cada parámetro a su punto
    u = u.map((t, i) => {
      if (!i || i === n) return t;
      const q = B(t), m = 1 - t;
      const d = [0, 1].map((k) => 3 * m * m * (P1[k] - P0[k]) + 6 * m * t * (P2[k] - P1[k]) + 3 * t * t * (P3[k] - P2[k]));
      const s = [0, 1].map((k) => 6 * m * (P2[k] - 2 * P1[k] + P0[k]) + 6 * t * (P3[k] - 2 * P2[k] + P1[k]));
      const e = [q[X] - p[a + i][X], q[Y] - p[a + i][Y]], den = punto(d, d) + punto(e, s);
      return den ? Math.max(0, Math.min(1, t - punto(e, d) / den)) : t;
    });
  }
  if (hondo > 40) { sale.push(['L', P3]); return; }
  const k = 3, tm = versor(suma(p[Math.max(a, corte - k)], p[Math.min(b, corte + k)], -1));
  ajustar(p, a, corte, t1, tm, tol, sale, hondo + 1);
  ajustar(p, corte, b, [-tm[X], -tm[Y]], t2, tol, sale, hondo + 1);
}

/** Un tramo escalonado a curvas. Devuelve [inicio, comandos]. */
function curvar({ pts, lazo }, { redondeo, tol, brazo }) {
  // Puntos medios de cada lado: sacan el escalón. Las puntas quedan fijas
  let q = [];
  for (let i = 1; i < pts.length; i++) q.push([(pts[i][X] + pts[i - 1][X]) / 2, (pts[i][Y] + pts[i - 1][Y]) / 2]);
  if (!lazo) q = [pts[0], ...q, pts[pts.length - 1]];
  const n = q.length;
  if (n < 5) return [q[0], q.slice(1).concat(lazo ? [q[0]] : []).map((p) => ['L', p])];
  const en = (i) => (lazo ? q[((i % n) + n) % n] : q[Math.max(0, Math.min(n - 1, i))]);

  // Esquinas: donde la dirección cambia de golpe
  const b = Math.min(brazo, Math.floor(n / (lazo ? 4 : 3))), giro = new Float32Array(n);
  if (b >= 2) for (let i = lazo ? 0 : b; i < (lazo ? n : n - b); i++) {
    giro[i] = Math.acos(Math.max(-1, Math.min(1, punto(versor(suma(en(i), en(i - b), -1)), versor(suma(en(i + b), en(i), -1))))));
  }
  const esquinas = [];
  for (let i = 0; i < n; i++) {
    if (giro[i] < 0.87) continue;   // 50°
    let max = true;
    for (let k = -b; k <= b && max; k++) { const j = lazo ? (((i + k) % n) + n) % n : i + k; if (k && j >= 0 && j < n && (giro[j] > giro[i] || (giro[j] === giro[i] && k < 0))) max = false; }
    if (!max) continue;
    // En una curva cerrada el giro es parejo; en una esquina se concentra
    const c = Math.max(1, b >> 1);
    const corto = Math.acos(Math.max(-1, Math.min(1, punto(versor(suma(en(i), en(i - c), -1)), versor(suma(en(i + c), en(i), -1))))));
    if (corto > giro[i] * 0.62) esquinas.push(i);
  }

  // Una esquina entre dos lados rectos va al vértice justo, no al medio del lado
  const np = pts.length - 1, vert = (j) => pts[lazo ? ((j % np) + np) % np : Math.max(0, Math.min(np, j))];
  for (const i of esquinas) for (const j of lazo ? [i, i + 1] : [i - 1, i]) {
    const c = vert(j), a = vert(j - 3), z = vert(j + 3), ha = a[Y] === c[Y], hz = z[Y] === c[Y];
    if ((ha || a[X] === c[X]) && (hz || z[X] === c[X]) && ha !== hz) q[i] = c;
  }

  // Las demás se afilan: si los dos brazos son rectos, la esquina va donde se
  // cruzan, y se descartan los puntos que el suavizado había redondeado
  const saca = new Set();
  if (b >= 5) for (const i of esquinas) {
    if (!lazo && (i < 2 * b || i + 2 * b >= n)) continue;
    if (esquinas.some((j) => { const d = Math.abs(j - i); return j !== i && Math.min(d, lazo ? n - d : d) < 2 * b; })) continue;
    const c = b >> 1, p1 = en(i - 2 * b), p2 = en(i - c), q1 = en(i + 2 * b), q2 = en(i + c);
    const u = versor(suma(p2, p1, -1)), v = versor(suma(q2, q1, -1)), z = u[X] * v[Y] - u[Y] * v[X];
    let torcido = 0;
    for (let k = c; k < 2 * b; k++) {
      const s = suma(en(i - k), p1, -1), t = suma(en(i + k), q1, -1);
      torcido = Math.max(torcido, Math.abs(s[X] * u[Y] - s[Y] * u[X]), Math.abs(t[X] * v[Y] - t[Y] * v[X]));
    }
    if (torcido > tol || Math.abs(z) < 0.5) continue;
    const w = suma(q1, p1, -1), punta = suma(p1, u, (w[X] * v[Y] - w[Y] * v[X]) / z);
    if (Math.hypot(...suma(punta, q[i], -1)) > b) continue;
    q[i] = punta;
    for (let k = 1; k < c; k++) { saca.add((i + k) % n); saca.add((i - k + n) % n); }
  }

  let partes;
  if (lazo) {
    const cortes = esquinas.length ? esquinas : [0];
    partes = cortes.map((c, k) => { const f = k + 1 < cortes.length ? cortes[k + 1] : cortes[0] + n, r = []; for (let i = c; i <= f; i++) if (!saca.has(i % n)) r.push(en(i)); return r; });
  } else {
    const cortes = [0, ...esquinas, n - 1];
    partes = cortes.slice(1).map((f, k) => q.slice(cortes[k], f + 1).filter((_, j) => !saca.has(cortes[k] + j)));
  }
  const liso = lazo && !esquinas.length;
  const sale = [];
  let inicio = null;
  for (let p of partes) {
    const m = p.length;
    for (let v = 0; v < redondeo; v++) {
      p = p.map((c, i) => {
        // Cerca de una punta fija se suaviza menos, si no queda una orejita
        if (!liso && v >= Math.min(i, m - 1 - i) ** 2 / 3) return c;
        const a = i ? p[i - 1] : p[m - 2], d = i < m - 1 ? p[i + 1] : p[1];
        return [(a[X] + 2 * c[X] + d[X]) / 4, (a[Y] + 2 * c[Y] + d[Y]) / 4];
      });
    }
    const k = Math.min(4, m - 1);
    let t1 = versor(suma(p[k], p[0], -1)), t2 = versor(suma(p[m - 1 - k], p[m - 1], -1));
    if (liso) { t1 = versor(suma(p[Math.min(3, m - 1)], p[Math.max(0, m - 4)], -1)); t2 = [-t1[X], -t1[Y]]; }
    inicio = inicio || p[0];
    ajustar(p, 0, m - 1, t1, t2, tol, sale);
  }
  return [inicio, sale];
}

function alReves([ini, cmds]) {
  const r = [];
  for (let i = cmds.length - 1; i >= 0; i--) {
    const c = cmds[i], hasta = i ? cmds[i - 1][cmds[i - 1].length - 1] : ini;
    r.push(c[0] === 'L' ? ['L', hasta] : ['C', c[2], c[1], hasta]);
  }
  return [cmds.length ? cmds[cmds.length - 1][cmds[cmds.length - 1].length - 1] : ini, r];
}

const num = (v) => String(Math.round(v * 100) / 100);

/** Un atributo `d` por clase. */
export function trazar(cls, W, H, K, op) {
  const lista = tramos(cls, W, H), salen = Array.from({ length: K }, () => new Map());
  let curvas = 0;
  for (const t of lista) {
    const ida = curvar(t, op);
    curvas += ida[1].length;
    // Cada clase recorre su borde dejándose siempre del mismo lado
    const anotar = (k, a, b, c) => { if (k < 0) return; const m = salen[k]; if (!m.has(a)) m.set(a, []); m.get(a).push({ b, c, lazo: t.lazo }); };
    anotar(t.der, t.a, t.b, ida);
    anotar(t.izq, t.b, t.a, alReves(ida));
  }
  const d = salen.map((m) => {
    let s = '';
    const pon = ([, cmds]) => { for (const c of cmds) s += c[0] + c.slice(1).map((p) => num(p[X]) + ' ' + num(p[Y])).join(' '); };
    for (const [a, l] of m) while (l.length) {
      let t = l.pop();
      s += `M${num(t.c[0][X])} ${num(t.c[0][Y])}`;
      pon(t.c);
      let en = t.b;
      while (!t.lazo && en !== a) {
        const sig = m.get(en);
        if (!sig || !sig.length) break;
        t = sig.pop(); pon(t.c); en = t.b;
      }
      s += 'Z';
    }
    return s;
  });
  return { d, curvas };
}

// ---------------------------------------------------------------- todo junto

/**
 * @param e {pix, W, H, lado, p}  `lado`: tamaño de trabajo del lado mayor
 * @returns {W, H, pix, caja, colores: [{lab, hex, parte, d}], curvas}
 */
export function vectorizar({ pix, W: W0, H: H0, lado, p }) {
  const f = Math.max(1, Math.min(8, lado / Math.max(W0, H0)));
  const W = Math.round(W0 * f), H = Math.round(H0 * f), N = W * H;
  const limpio = agrandar(sacarRuido(p.niveles ? estirarTonos(pix) : pix, W0, H0, p.ruido), W0, H0, W, H);
  const lab = new Float32Array(N * 3), vacio = new Uint8Array(N);
  let hayVacio = false;
  for (let i = 0; i < N; i++) {
    if (limpio[i * 4 + 3] < 128) { vacio[i] = 1; hayVacio = true; continue; }
    const c = oklab(linealDeByte(limpio[i * 4]), linealDeByte(limpio[i * 4 + 1]), linealDeByte(limpio[i * 4 + 2]));
    lab[i * 3] = claridad(c[0]); lab[i * 3 + 1] = c[1]; lab[i * 3 + 2] = c[2];
  }

  let cls, col;
  if (p.modo === 'uno') {
    const corte = corteAuto(lab, vacio) + (p.corte - 50) / 125;
    cls = new Int16Array(N).fill(-1);
    for (let i = 0; i < N; i++) if (!vacio[i] && (lab[i * 3] <= corte) !== !!p.invertir) cls[i] = 0;
    // -1 no se limpia: se le presta un número para sacar también los puntos claros
    for (let i = 0; i < N; i++) if (cls[i] < 0) cls[i] = 1;
    col = [[0, 0, 0], [1, 0, 0]];
  } else {
    ({ cls, col } = etiquetar(lab, vacio, W, H, f, p.n));
    // Colores que se juntaron a mano: { de: lab, a: lab }
    for (const u of p.juntar || []) {
      const de = masCerca(col, u.de), a = masCerca(col, u.a);
      if (de < 0 || a < 0 || de === a) continue;
      for (let i = 0; i < N; i++) if (cls[i] === de) cls[i] = a;
    }
  }
  const r = Math.round((p.suave / 100) * f * 1.2);   // en píxeles de la original
  cls = suavizar(cls, W, H, r, col.length);
  limpiar(cls, W, H, Math.round((p.mota * Math.max(W, H) / 1000) ** 2));
  if (p.modo === 'uno') { for (let i = 0; i < N; i++) if (cls[i] === 1) cls[i] = -1; col = [[0, 0, 0]]; }
  else if (p.fondo && !hayVacio) quitarFondo(cls, W, H, col.length, p.huecos);
  const fuera = p.modo === 'uno' ? [] : (p.quitar || []).map((l) => masCerca(col, l)).filter((k) => k >= 0);
  if (fuera.length) for (let i = 0; i < N; i++) if (fuera.includes(cls[i])) cls[i] = -1;

  const cuenta = new Float64Array(col.length);
  let total = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < N; i++) if (cls[i] >= 0) {
    cuenta[cls[i]]++; total++;
    const x = i % W, y = (i - x) / W;
    if (x < x0) x0 = x;
    if (x >= x1) x1 = x + 1;
    if (y < y0) y0 = y;
    y1 = y + 1;
  }
  const { d, curvas } = trazar(cls, W, H, col.length, {
    // Cuanto más se agrandó, más anchos son los escalones que quedaron de la original
    redondeo: 2 + Math.round(p.suave / 20 + 0.6 * f * f), tol: 0.4 + p.suave / 100 + f * 0.05,
    brazo: Math.max(5, Math.round(Math.max(W, H) / 170), Math.round(f * 2.4)),
  });

  const nitida = enfocar(limpio, W, H, f, p.nitidez);
  const mejor = nitida === pix ? new Uint8ClampedArray(pix) : nitida;
  if (p.modo !== 'uno' && ((p.fondo && !hayVacio) || fuera.length)) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, n = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(H - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(W - 1, x + 1); u++) { n++; if (cls[v * W + u] >= 0) s++; }
      mejor[(y * W + x) * 4 + 3] = (255 * s) / n;
    }
  }
  const colores = col.map((c, k) => ({ lab: c, hex: hexDeLineal(linealDeOklab(sinClaridad(c[0]), c[1], c[2])), parte: total ? cuenta[k] / total : 0, d: d[k] }))
    .filter((c) => c.d).sort((a, b) => b.parte - a.parte);
  return { W, H, factor: f, pix: mejor, colores, curvas, caja: total ? [x0, y0, x1 - x0, y1 - y0] : [0, 0, W, H] };
}

/** @param op {caja: [x, y, ancho, alto], colores: [{hex, d}], ancho: mm, costura: sólo para mirarlo} */
export function armarSVG({ caja, colores, ancho, costura = false }) {
  const alto = Math.round(((ancho * caja[3]) / caja[2]) * 100) / 100;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}mm" height="${alto}mm" viewBox="${caja.join(' ')}">\n`
    + colores.map((c) => `<path fill="${c.hex}" fill-rule="evenodd"${costura ? ` stroke="${c.hex}" stroke-width="0.8"` : ''} d="${c.d}"/>`).join('\n')
    + '\n</svg>\n';
}
