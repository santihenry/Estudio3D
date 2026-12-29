// Motor de imagen: de píxeles a una grilla de "clases". No toca el DOM, corre
// en el worker y también en Node (ver pruebas/).
//
// Cada celda de la grilla guarda un número de clase, o -1 si ahí no hay pieza.
// En ImageForge la clase es cuántas capas de color lleva esa celda; en
// Posavasos es el índice del color.

import { byteDeLineal, linealDeByte, linealDeHex, linealDeOklab, oklab, hexDeLineal } from './color.js';

export const PRIMERA_CAPA = 0.2;
const OPACO = 0.05; // luz que todavía pasa cuando decimos que un filamento "cubre"

/** Lleva una altura al múltiplo de capa más cercano (la primera mide 0,2). */
export function ajustarAltura(mm, h) {
  return redondear(PRIMERA_CAPA + Math.max(0, Math.round((mm - PRIMERA_CAPA) / h)) * h);
}
export const redondear = (v) => Math.round(v * 1e4) / 1e4;

/** Cobertura estimada en mm: los oscuros tapan enseguida, los claros no. */
export function coberturaEstimada(hex) {
  const L = oklab(...linealDeHex(hex))[0];
  return Math.round((0.08 + 0.42 * L) * 100) / 100;
}

// ---------------------------------------------------------------- píxeles

/** RGBA -> OKLab con los ajustes de imagen. `vacio` marca lo transparente. */
export function prepararPixeles(pix, W, H, p) {
  const n = W * H;
  const lab = new Float32Array(n * 3);
  const vacio = new Uint8Array(n);
  const fondo = p.fondoHex ? linealDeHex(p.fondoHex) : [1, 1, 1];
  const br = (p.brillo || 0) / 200, co = 1 + (p.contraste || 0) / 100, sa = 1 + (p.saturacion || 0) / 100;
  for (let i = 0; i < n; i++) {
    const al = pix[i * 4 + 3] / 255;
    if (al < 0.5 && !p.rellenar) vacio[i] = 1;
    const c = oklab(
      linealDeByte(pix[i * 4]) * al + fondo[0] * (1 - al),
      linealDeByte(pix[i * 4 + 1]) * al + fondo[1] * (1 - al),
      linealDeByte(pix[i * 4 + 2]) * al + fondo[2] * (1 - al),
    );
    lab[i * 3] = Math.max(0, Math.min(1, (c[0] - 0.5) * co + 0.5 + br));
    lab[i * 3 + 1] = c[1] * sa;
    lab[i * 3 + 2] = c[2] * sa;
  }
  if (p.quitarFondo) borrarFondo(lab, vacio, W, H, (p.tolerancia ?? 12) / 100);
  return { lab, vacio };
}

/** Relleno desde los bordes: vacía lo que se parece al color del borde. */
function borrarFondo(lab, vacio, W, H, tol) {
  const pila = [];
  const visto = new Uint8Array(W * H);
  const orillas = [];
  for (let x = 0; x < W; x++) orillas.push(x, (H - 1) * W + x);
  for (let y = 1; y < H - 1; y++) orillas.push(y * W, y * W + W - 1);
  // Color de referencia: la mediana del borde
  const ref = [0, 1, 2].map((k) => {
    const v = orillas.map((i) => lab[i * 3 + k]).sort((a, b) => a - b);
    return v[v.length >> 1];
  });
  const cerca = (i) =>
    (lab[i * 3] - ref[0]) ** 2 + (lab[i * 3 + 1] - ref[1]) ** 2 + (lab[i * 3 + 2] - ref[2]) ** 2 < tol * tol;
  const mirar = (i) => {
    if (visto[i]) return;
    visto[i] = 1;
    if (vacio[i] || cerca(i)) { vacio[i] = 1; pila.push(i); }
  };
  orillas.forEach(mirar);
  while (pila.length) {
    const i = pila.pop(), x = i % W;
    if (x > 0) mirar(i - 1);
    if (x < W - 1) mirar(i + 1);
    if (i >= W) mirar(i - W);
    if (i < (H - 1) * W) mirar(i + W);
  }
}

/** Máscara de contorno. Devuelve distancia al borde en mm (negativa = afuera). */
export function distanciaBorde(forma, W, H, celda, radio) {
  const d = new Float32Array(W * H);
  const cx = W / 2, cy = H / 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = Math.abs(x + 0.5 - cx), py = Math.abs(y + 0.5 - cy);
      let v;
      if (forma === 'circulo') {
        v = (Math.min(cx, cy) - Math.hypot(px, py)) * celda;
      } else if (forma === 'hexagono') {
        const R = Math.min(cx, cy / 0.8660254); // vértices a izquierda y derecha
        v = Math.min(R * 0.8660254 - py, R * 0.8660254 - (px * 0.8660254 + py * 0.5)) * celda;
      } else {
        const r = forma === 'redondeado' ? Math.min(radio / celda, cx, cy) : 0;
        const qx = px - (cx - r), qy = py - (cy - r);
        v = (r - (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0))) * celda;
      }
      d[y * W + x] = v;
    }
  }
  return d;
}

// ---------------------------------------------------------------- paleta

/** Agrupa los colores de la imagen. `peso` permite ignorar celdas. */
export function paleta(lab, peso, n, exponente = 1) {
  const cubos = new Map();
  for (let i = 0; i < peso.length; i++) {
    if (!peso[i]) continue;
    const L = lab[i * 3], a = lab[i * 3 + 1], b = lab[i * 3 + 2];
    const k = Math.round(L * 40) * 10000 + Math.round((a + 0.5) * 60) * 100 + Math.round((b + 0.5) * 60);
    let c = cubos.get(k);
    if (!c) cubos.set(k, (c = [0, 0, 0, 0]));
    const w = peso[i];
    c[0] += L * w; c[1] += a * w; c[2] += b * w; c[3] += w;
  }
  const pts = [...cubos.values()].map((c) => [c[0] / c[3], c[1] / c[3], c[2] / c[3], c[3]]);
  if (!pts.length) return [];
  pts.sort((p, q) => q[3] - p[3]);
  const total = pts.reduce((s, p) => s + p[3], 0);
  const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

  // Arranque: el más frecuente y después el más lejano, pesado por cantidad
  const centros = [pts[0].slice(0, 3)];
  const dist = pts.map((p) => d2(p, centros[0]));
  while (centros.length < Math.min(n, pts.length)) {
    let m = -1, mv = 1e-7;
    pts.forEach((p, i) => { const v = dist[i] * Math.sqrt(p[3] / total); if (v > mv) { mv = v; m = i; } });
    if (m < 0) break;
    centros.push(pts[m].slice(0, 3));
    pts.forEach((p, i) => { dist[i] = Math.min(dist[i], d2(p, pts[m])); });
  }
  let suma;
  for (let it = 0; it < 24; it++) {
    suma = centros.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let m = 0, dm = Infinity;
      for (let c = 0; c < centros.length; c++) { const d = d2(p, centros[c]); if (d < dm) { dm = d; m = c; } }
      const s = suma[m];
      s[0] += p[0] * p[3]; s[1] += p[1] * p[3]; s[2] += p[2] * p[3]; s[3] += p[3];
    }
    suma.forEach((s, c) => { if (s[3]) centros[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  const res = centros.map((lab_, c) => ({ lab: lab_, peso: suma[c][3] / total })).filter((c) => c.peso > 0);
  const norma = res.reduce((s, c) => s + c.peso ** exponente, 0);
  for (const c of res) c.valor = c.peso ** exponente / norma;
  return res;
}

// ---------------------------------------------------------------- óptica

/**
 * Color que se ve con 0, 1, 2... capas de color impresas (RGB lineal).
 * El primer filamento es la base, que se toma como opaca.
 */
export function coloresPila(pila, h) {
  let c = linealDeHex(pila[0].hex);
  const res = [c];
  for (const f of pila) {
    const F = linealDeHex(f.hex);
    const t = OPACO ** (h / Math.max(0.02, f.cob));
    for (let i = 0; i < f.capas; i++) {
      c = [c[0] * t + F[0] * (1 - t), c[1] * t + F[1] * (1 - t), c[2] * t + F[2] * (1 - t)];
      res.push(c);
    }
  }
  return res;
}

function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Busca qué filamentos, en qué orden y con cuántas capas reproducen mejor la
 * paleta. Recocido simulado: se prueban cambios chicos y al principio se
 * aceptan algunos que empeoran, para no quedar atrapado.
 *
 * @param soloCapas  si es true no cambia filamentos ni orden
 */
export function optimizarPila(colores, candidatos, { n, h, maxCapas, inicial = null, soloCapas = false, pasos = 14000 }) {
  const cand = candidatos.map((f) => ({ ...f, lin: linealDeHex(f.hex), t: OPACO ** (h / Math.max(0.02, f.cob)) }));
  const M = colores.length;
  const cL = Float64Array.from(colores, (c) => c.lab[0]);
  const ca = Float64Array.from(colores, (c) => c.lab[1]);
  const cb = Float64Array.from(colores, (c) => c.lab[2]);
  const cw = Float64Array.from(colores, (c) => c.valor);
  const mejorD = new Float64Array(M);

  const costo = (fs, ks) => {
    mejorD.fill(Infinity);
    let [r, g, b] = cand[fs[0]].lin, capas = 0;
    const probar = () => {
      const q = oklab(r, g, b);
      for (let i = 0; i < M; i++) {
        const d = (q[0] - cL[i]) ** 2 + (q[1] - ca[i]) ** 2 + (q[2] - cb[i]) ** 2;
        if (d < mejorD[i]) mejorD[i] = d;
      }
    };
    probar();
    for (let j = 0; j < fs.length; j++) {
      const { lin, t } = cand[fs[j]];
      for (let i = 0; i < ks[j]; i++) {
        r = r * t + lin[0] * (1 - t); g = g * t + lin[1] * (1 - t); b = b * t + lin[2] * (1 - t);
        // Capas extra de la base sobre sí misma no cambian el color
        if (j > 0) probar();
        capas++;
      }
    }
    let e = 0;
    for (let i = 0; i < M; i++) e += cw[i] * mejorD[i];
    return e + capas * 6e-6;
  };

  const rnd = azar(12345 + n * 7);
  const entero = (m) => Math.floor(rnd() * m);
  let gFs = null, gKs = null, gC = Infinity;
  const vueltas = soloCapas ? 2 : 4;

  for (let v = 0; v < vueltas; v++) {
    let fs, ks;
    if (inicial && (soloCapas || v === 0)) {
      fs = inicial.map((f) => candidatos.indexOf(f));
      ks = inicial.map((f, i) => (i ? Math.max(1, f.capas) : 0));
    } else {
      fs = [];
      while (fs.length < n) { const f = entero(cand.length); if (!fs.includes(f)) fs.push(f); }
      const lum = (f) => cand[f].lin[0] * 0.2126 + cand[f].lin[1] * 0.7152 + cand[f].lin[2] * 0.0722;
      fs.sort((a, b) => lum(a) - lum(b));
      if (v === 3) fs.reverse();
      ks = fs.map((_, i) => (i ? Math.max(1, Math.floor(maxCapas / n)) : 0));
    }
    let total = ks.reduce((a, b) => a + b, 0);
    while (total > maxCapas) { const i = ks.indexOf(Math.max(...ks)); if (ks[i] <= 1) break; ks[i]--; total--; }
    let c = costo(fs, ks);
    if (c < gC) { gC = c; gFs = fs.slice(); gKs = ks.slice(); }

    for (let p = 0; p < pasos; p++) {
      const T = 0.004 * (1 - p / pasos) ** 3 + 1e-7;
      const f2 = fs.slice(), k2 = ks.slice();
      const m = soloCapas ? 0.9 : rnd();
      if (m < 0.35) {
        const f = entero(cand.length);
        if (f2.includes(f)) continue;
        f2[entero(f2.length)] = f;
      } else if (m < 0.5 && f2.length > 1) {
        const i = entero(f2.length), j = entero(f2.length);
        [f2[i], f2[j]] = [f2[j], f2[i]];
      } else if (f2.length > 1) {
        const i = 1 + entero(f2.length - 1);
        k2[i] = Math.max(1, k2[i] + (rnd() < 0.5 ? -1 : 1) * (1 + entero(2)));
        if (rnd() < 0.4) { const j = 1 + entero(f2.length - 1); k2[j] = Math.max(1, k2[j] + (rnd() < 0.5 ? -1 : 1)); }
        if (k2.reduce((a, b) => a + b, 0) > Math.max(maxCapas, f2.length - 1)) continue;
      }
      const c2 = costo(f2, k2);
      if (c2 < c || rnd() < Math.exp((c - c2) / T)) {
        fs = f2; ks = k2; c = c2;
        if (c < gC) { gC = c; gFs = fs.slice(); gKs = ks.slice(); }
      }
    }
  }
  return { costo: gC, pila: gFs.map((f, i) => ({ ...candidatos[f], capas: gKs[i] })) };
}

/** Elige sola la cantidad: la menor que ya no mejora demasiado agregando más. */
export function optimizarAuto(colores, candidatos, op) {
  const max = Math.min(op.tope || 8, candidatos.length), min = Math.min(2, max);
  const res = [];
  for (let n = min; n <= max; n++) res.push(optimizarPila(colores, candidatos, { ...op, n, pasos: 7000 }));
  const mejor = Math.min(...res.map((r) => r.costo));
  return res.find((r) => Math.sqrt(r.costo) <= Math.sqrt(mejor) * 1.25 + 0.005);
}

// ---------------------------------------------------------------- asignación

/** Celda -> cantidad de capas cuyo color se parece más. */
export function asignar(lab, vacio, W, H, tabla, difusion) {
  const K = tabla.length;
  const cls = new Int16Array(W * H);
  const buscar = (L, a, b) => {
    let m = 0, dm = Infinity;
    for (let k = 0; k < K; k++) {
      const q = tabla[k];
      const d = (q[0] - L) ** 2 + (q[1] - a) ** 2 + (q[2] - b) ** 2;
      if (d < dm) { dm = d; m = k; }
    }
    return m;
  };
  if (!difusion) {
    for (let i = 0; i < cls.length; i++) {
      cls[i] = vacio[i] ? -1 : buscar(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
    }
    return cls;
  }
  // Floyd–Steinberg en zigzag
  const t = Float32Array.from(lab);
  const pasar = (x, y, e, f) => {
    if (x < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    t[i] += e[0] * f; t[i + 1] += e[1] * f; t[i + 2] += e[2] * f;
  };
  for (let y = 0; y < H; y++) {
    const s = y % 2 ? -1 : 1;
    for (let j = 0; j < W; j++) {
      const x = s > 0 ? j : W - 1 - j, i = y * W + x;
      if (vacio[i]) { cls[i] = -1; continue; }
      const k = buscar(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]);
      cls[i] = k;
      const e = [0, 1, 2].map((c) => Math.max(-0.2, Math.min(0.2, t[i * 3 + c] - tabla[k][c])) * difusion);
      pasar(x + s, y, e, 7 / 16);
      pasar(x - s, y + 1, e, 3 / 16);
      pasar(x, y + 1, e, 5 / 16);
      pasar(x + s, y + 1, e, 1 / 16);
    }
  }
  return cls;
}

/** Zonas conectadas de igual clase. */
export function zonas(cls, W, H, iguales = (a, b) => a === b) {
  const id = new Int32Array(W * H).fill(-1);
  const celdas = [];
  const cola = new Int32Array(W * H);
  for (let s = 0; s < cls.length; s++) {
    if (id[s] >= 0 || cls[s] < 0) continue;
    const z = celdas.length;
    let a = 0, b = 0;
    cola[b++] = s; id[s] = z;
    while (a < b) {
      const i = cola[a++], x = i % W;
      const v = (j) => { if (id[j] < 0 && cls[j] >= 0 && iguales(cls[j], cls[i])) { id[j] = z; cola[b++] = j; } };
      if (x > 0) v(i - 1);
      if (x < W - 1) v(i + 1);
      if (i >= W) v(i - W);
      if (i < W * (H - 1)) v(i + W);
    }
    celdas.push(cola.slice(0, b));
  }
  return celdas;
}

/**
 * Borra tramos más angostos que `min` celdas, a lo ancho y a lo alto: cada
 * celda pasa al vecino de la punta que más se parece a la imagen. Saca las
 * astillas que deja el antialias en los bordes, que la boquilla no puede hacer.
 */
export function quitarAstillas(cls, W, H, min, lab, tabla) {
  if (min < 2) return cls;
  const dist = (i, k) => (lab[i * 3] - tabla[k][0]) ** 2 + (lab[i * 3 + 1] - tabla[k][1]) ** 2 + (lab[i * 3 + 2] - tabla[k][2]) ** 2;
  const barrer = (lineas, largo, paso, salto) => {
    for (let l = 0; l < lineas; l++) {
      const ini = l * salto;
      for (let a = 0; a < largo;) {
        const c = cls[ini + a * paso];
        let b = a;
        while (b < largo && cls[ini + b * paso] === c) b++;
        const izq = a > 0 ? cls[ini + (a - 1) * paso] : -1, der = b < largo ? cls[ini + b * paso] : -1;
        // Sólo si tiene material de los dos lados: no se toca la silueta
        if (c >= 0 && b - a < min && izq >= 0 && der >= 0) {
          for (let j = a; j < b; j++) { const i = ini + j * paso; cls[i] = dist(i, izq) <= dist(i, der) ? izq : der; }
        }
        a = b;
      }
    }
  };
  barrer(H, W, 1, W);
  barrer(W, H, W, 1);
  return cls;
}

/** Funde las manchas más chicas que lo imprimible con el vecino dominante. */
export function limpiar(cls, W, H, minCeldas) {
  if (minCeldas <= 1) return cls;
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const chicas = zonas(cls, W, H).filter((z) => z.length < minCeldas);
    if (!chicas.length) break;
    chicas.sort((a, b) => a.length - b.length);
    for (const z of chicas) {
      const propia = cls[z[0]], cuenta = new Map();
      for (const i of z) {
        const x = i % W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
          if (j < 0 || j >= cls.length || cls[j] < 0 || cls[j] === propia) continue;
          cuenta.set(cls[j], (cuenta.get(cls[j]) || 0) + 1);
        }
      }
      let m = propia, mv = 0;
      for (const [k, v] of cuenta) if (v > mv) { mv = v; m = k; }
      for (const i of z) cls[i] = m;
    }
  }
  return cls;
}

// ---------------------------------------------------------------- ImageForge

function areaPieza(e) {
  const { W, H, celda, p } = e;
  const { lab, vacio } = prepararPixeles(e.pix, W, H, p);
  const d = distanciaBorde(p.forma, W, H, celda, p.radio);
  for (let i = 0; i < vacio.length; i++) if (d[i] <= 0) vacio[i] = 1;
  return { lab, vacio, d };
}

export function recomendar(e) {
  const { lab, vacio } = areaPieza(e);
  const { W, H } = e;
  if (e.mascara) for (let i = 0; i < vacio.length; i++) if ((e.mascara[i] ? 1 : 0) !== e.region) vacio[i] = 1;
  const peso = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      // El centro de la foto suele importar más que las esquinas
      if (!vacio[i]) peso[i] = 1.4 - 0.8 * Math.hypot((x / W - 0.5), (y / H - 0.5));
    }
  }
  const col = paleta(lab, peso, 48, 0.75);
  if (!col.length) return null;
  const op = { h: e.p.h, maxCapas: e.maxCapas, tope: e.tope };
  if (e.fijos) return optimizarPila(col, e.fijos, { ...op, n: e.fijos.length, inicial: e.fijos, soloCapas: true });
  const n = Math.min(e.n || 0, e.candidatos.length);
  return n ? optimizarPila(col, e.candidatos, { ...op, n }) : optimizarAuto(col, e.candidatos, op);
}

/** Entre qué claridades se mueve la imagen, sin contar los extremos sueltos. */
function rangoDeLuz(lab, vacio) {
  const cuenta = new Uint32Array(512);
  let n = 0;
  for (let i = 0; i < vacio.length; i++) if (!vacio[i]) { cuenta[Math.min(511, Math.max(0, Math.round(lab[i * 3] * 511)))]++; n++; }
  const corte = (q) => { let s = 0, k = 0; while (k < 511 && (s += cuenta[k]) < n * q) k++; return k / 511; };
  const a = corte(0.01), b = corte(0.99);
  return b - a > 0.02 ? [a, b] : [a - 0.01, a + 0.01];
}

/**
 * Pintar por luz: en vez del color más parecido, a cada celda le toca un
 * escalón de la pila según lo clara que es. Devuelve la imagen y la tabla
 * pasadas a una sola medida, de 0 (la base) a 1 (la última capa), para que el
 * resto del motor siga igual.
 */
function porLuz(lab, tabla, [a, b], invertir) {
  // cuánto avanza cada capa: sobre todo claridad, y algo de tono para que dos
  // colores igual de claros no compartan escalón
  const s = [0];
  for (let k = 1; k < tabla.length; k++) {
    const p = tabla[k - 1], q = tabla[k];
    s.push(s[k - 1] + Math.abs(q[0] - p[0]) + 0.25 * Math.hypot(q[1] - p[1], q[2] - p[2]));
  }
  const total = s[s.length - 1] || 1;
  // si la pila termina más oscura que la base, lo claro va abajo
  const alReves = (tabla[tabla.length - 1][0] < tabla[0][0]) !== !!invertir;
  const luz = new Float32Array(lab.length);
  for (let i = 0; i < lab.length; i += 3) {
    const t = Math.max(0, Math.min(1, (lab[i] - a) / (b - a)));
    luz[i] = alReves ? 1 - t : t;
  }
  return { lab: luz, tabla: s.map((v) => [v / total, 0, 0]) };
}

/**
 * Una pila o dos: el frente se imprime encima del fondo, así cada capa sigue
 * siendo de un solo filamento. Su primer color tapa lo de abajo.
 * @param partes [{pila}]  fondo y, si está separado, frente
 * @returns {pila, rangos}  la pila entera y qué clases puede usar cada parte
 */
export function apilar([fondo, frente], h) {
  const capas = (pila) => pila.reduce((s, f) => s + f.capas, 0), kb = capas(fondo.pila);
  if (!frente) return { pila: fondo.pila, rangos: [[0, kb]] };
  const [base, ...resto] = frente.pila, tapa = base.capas || capasQueTapan(base, h);
  const pila = [...fondo.pila, { ...base, capas: tapa }, ...resto];
  return { pila, rangos: [[0, kb], [kb + tapa, capas(pila)]] };
}
// Con margen y nunca una sola: abajo puede haber un color muy distinto.
export const capasQueTapan = (f, h) => Math.max(2, Math.min(40, Math.ceil((f.cob * 1.3) / h)));

/**
 * En el borde entre frente y fondo la foto mezcla los dos y queda un hilo de
 * otro color. Esas celdas copian a la vecina limpia de su misma parte.
 */
function limpiarBorde(lab, vacio, mascara, W, H, r) {
  const parte = (i) => (vacio[i] ? -1 : mascara[i] ? 1 : 0), n = W * H, sucia = new Uint8Array(n);
  const vecinas = (i) => { const x = i % W; return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W < n ? i + W : -1].filter((j) => j >= 0); };
  let frente = [];
  for (let i = 0; i < n; i++) if (!vacio[i] && vecinas(i).some((j) => !vacio[j] && parte(j) !== parte(i))) { sucia[i] = 1; frente.push(i); }
  for (let k = 1; k < r; k++) {
    const otras = [];
    for (const i of frente) for (const j of vecinas(i)) if (!sucia[j] && parte(j) === parte(i)) { sucia[j] = 1; otras.push(j); }
    frente = otras;
  }
  // de afuera hacia el borde, una vuelta por vez
  let cola = [];
  for (let i = 0; i < n; i++) if (!sucia[i] && !vacio[i] && vecinas(i).some((j) => sucia[j])) cola.push(i);
  while (cola.length) {
    const sigue = [];
    for (const i of cola) for (const j of vecinas(i)) if (sucia[j] && parte(j) === parte(i)) {
      sucia[j] = 0; for (let c = 0; c < 3; c++) lab[j * 3 + c] = lab[i * 3 + c];
      sigue.push(j);
    }
    cola = sigue;
  }
}

/** Lo que no depende de los colores: píxeles, a qué parte va cada uno y su luz. */
function preparar(e, conLuz) {
  const { W, H, p } = e, area = areaPieza(e), n = e.mascara ? 2 : 1;
  if (e.mascara) limpiarBorde(area.lab, area.vacio, e.mascara, W, H, Math.max(1, Math.round(0.8 / e.celda)));
  // El rango se mide sin brillo ni contraste: si no, los anularía
  const base = conLuz && (p.brillo || p.contraste) ? areaPieza({ ...e, p: { ...p, brillo: 0, contraste: 0 } }) : area;
  const partes = Array.from({ length: n }, (_, r) => {
    const vacio = n === 1 ? area.vacio : area.vacio.map((v, i) => v || (e.mascara[i] ? 1 : 0) !== r);
    return { vacio, rango: conLuz ? rangoDeLuz(base.lab, vacio) : null };
  });
  return { ...area, partes, W, H };
}

/** Le da a cada celda su clase. `terminar` limpia lo que no se puede imprimir. */
function pintar(area, partes, p, terminar) {
  const { W, H, lab } = area, { pila, rangos } = apilar(partes, p.h);
  const lineal = coloresPila(pila, p.h), real = lineal.map((c) => oklab(...c));
  const cls = new Int16Array(W * H).fill(-1);
  partes.forEach((q, r) => {
    const [k0, k1] = rangos[r], { vacio, rango } = area.partes[r], tablaReal = real.slice(k0, k1 + 1);
    const m = q.modo === 'luz' ? porLuz(lab, tablaReal, rango, q.invertir) : { lab, tabla: tablaReal };
    const c = asignar(m.lab, vacio, W, H, m.tabla, terminar ? terminar.difusion : 0);
    if (terminar && !terminar.difusion) {
      quitarAstillas(c, W, H, Math.round(p.detalle / terminar.celda), m.lab, m.tabla);
      limpiar(c, W, H, Math.round((p.detalle / terminar.celda) ** 2));
    }
    for (let i = 0; i < c.length; i++) if (c[i] >= 0) cls[i] = c[i] + k0;
  });
  return { cls, pila, lineal, real };
}

/**
 * Miniaturas: la misma imagen con cada pila en la parte que se está editando.
 * Devuelve un RGBA por pila.
 */
export function muestras(e) {
  const area = preparar(e, true);
  return e.pilas.map((q) => {
    const partes = e.partes.map((x, r) => (r === e.region ? { ...x, ...q } : x));
    const { cls, lineal } = pintar(area, partes, e.p);
    const rgb = lineal.map((c) => c.map(byteDeLineal)), px = new Uint8ClampedArray(cls.length * 4);
    cls.forEach((k, i) => { if (k >= 0) { px.set(rgb[k], i * 4); px[i * 4 + 3] = 255; } });
    return px;
  });
}

export function forjar(e) {
  const { W, H, celda, p } = e;
  const partes = e.partes || [{ pila: e.pila, modo: p.modo, invertir: p.invertir }];
  if (e.mascara) {
    // un frente con puntitos sueltos no se puede imprimir
    const m = Int16Array.from(e.mascara, (v) => (v ? 1 : 0));
    limpiar(m, W, H, Math.round((Math.max(0.8, p.detalle) / celda) ** 2));
    e = { ...e, mascara: m };
  }
  const area = preparar(e, partes.some((q) => q.modo === 'luz')), { lab, d } = area;
  const difusion = { nitido: 0, ligero: 0.55, estandar: 0.9 }[p.mezcla] || 0;
  const { cls, pila, real } = pintar(area, partes, p, { celda, difusion });

  // Sólo tiene sentido comparar con la foto donde se buscó el mismo color
  let error = 0, cuantas = 0;
  partes.forEach((q, r) => {
    if (q.modo === 'luz') return;
    const { vacio } = area.partes[r];
    for (let i = 0; i < cls.length; i++) {
      if (cls[i] < 0 || vacio[i]) continue;
      const t = real[cls[i]];
      error += Math.hypot(t[0] - lab[i * 3], t[1] - lab[i * 3 + 1], t[2] - lab[i * 3 + 2]);
      cuantas++;
    }
  });
  if (p.marco > 0) {
    let tope = 0;
    const cual = Math.min(p.marcoFil, pila.length - 1);
    for (let i = 0; i <= cual; i++) tope += pila[i].capas;
    for (let i = 0; i < cls.length; i++) if (cls[i] >= 0 && d[i] < p.marco) cls[i] = tope;
  }
  return { cls, pila, error: cuantas ? error / cuantas : null, piezas: zonas(cls, W, H, () => true).length };
}

/** Columnas de material por clase: qué filamento ocupa cada tramo de altura. */
export function columnasRelieve(pila, zBase, h) {
  const total = pila.reduce((s, f) => s + f.capas, 0);
  const res = [];
  for (let k = 0; k <= total; k++) {
    const col = [{ z0: 0, z1: redondear(zBase + Math.min(k, pila[0].capas) * h), parte: 0 }];
    let desde = pila[0].capas;
    for (let f = 1; f < pila.length; f++) {
      const hasta = Math.min(k, desde + pila[f].capas);
      if (hasta > desde) col.push({ z0: redondear(zBase + desde * h), z1: redondear(zBase + hasta * h), parte: f });
      desde += pila[f].capas;
    }
    res.push(col);
  }
  return res;
}

// ---------------------------------------------------------------- Posavasos y Cuadros

/**
 * Separa la imagen en n colores planos. Los píxeles intermedios del
 * antialias no eligen por color (darían un halo de un tercer tono): se
 * pegan a la zona segura que tienen al lado.
 */
export function separarColores({ pix, W, H, celda, p, n }, dentro) {
  const { lab } = prepararPixeles(pix, W, H, p);
  const N = W * H;
  const peso = new Float32Array(N), plano = new Uint8Array(N);
  const enRampa = new Uint8Array(N);
  const sep = (i, j) => Math.hypot(lab[i * 3] - lab[j * 3], lab[i * 3 + 1] - lab[j * 3 + 1], lab[i * 3 + 2] - lab[j * 3 + 2]);
  // Está a mitad de camino entre dos vecinos opuestos: es transición, no color
  const entre = (i, a, b) => {
    const ab = sep(a, b), pa = sep(i, a), pb = sep(i, b);
    return ab > 0.05 && pa + pb < ab * 1.15 && Math.min(pa, pb) > ab * 0.15;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!dentro(i)) continue;
      const x0 = Math.max(0, x - 1), x1 = Math.min(W - 1, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(H - 1, y + 1);
      let g = 0;
      for (let k = 0; k < 3; k++) {
        g += (lab[(y * W + x1) * 3 + k] - lab[(y * W + x0) * 3 + k]) ** 2
           + (lab[(y1 * W + x) * 3 + k] - lab[(y0 * W + x) * 3 + k]) ** 2;
      }
      plano[i] = g < 0.0025 ? 1 : 0;
      peso[i] = plano[i] ? 1 : 0.02;
      if (!plano[i]) enRampa[i] = entre(i, y * W + x0, y * W + x1) || entre(i, y0 * W + x, y1 * W + x) ? 1 : 0;
    }
  }
  const col = paleta(lab, peso, n, 1).sort((a, b) => a.lab[0] - b.lab[0]);
  const cls = new Int16Array(N).fill(-1);
  const dist = (i, k) =>
    (lab[i * 3] - col[k].lab[0]) ** 2 + (lab[i * 3 + 1] - col[k].lab[1]) ** 2 + (lab[i * 3 + 2] - col[k].lab[2]) ** 2;
  let frente = [];
  const dudosa = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!dentro(i)) continue;
    let m = 0, dm = Infinity;
    for (let k = 0; k < col.length; k++) { const v = dist(i, k); if (v < dm) { dm = v; m = k; } }
    if (plano[i] || (dm < 0.004 && !enRampa[i])) { cls[i] = m; frente.push(i); } else dudosa[i] = 1;
  }
  const vecinos = (i) => {
    const x = i % W, r = [];
    if (x > 0) r.push(i - 1);
    if (x < W - 1) r.push(i + 1);
    if (i >= W) r.push(i - W);
    if (i < N - W) r.push(i + W);
    return r;
  };
  while (frente.length) {
    const nuevos = new Map();
    for (const i of frente) {
      for (const j of vecinos(i)) {
        if (!dudosa[j] || cls[j] >= 0) continue;
        const v = dist(j, cls[i]), a = nuevos.get(j);
        if (a === undefined || v < a[1]) nuevos.set(j, [cls[i], v]);
      }
    }
    frente = [];
    for (const [j, [k]] of nuevos) { cls[j] = k; frente.push(j); }
  }
  for (let i = 0; i < N; i++) if (dentro(i) && cls[i] < 0) cls[i] = 0;
  quitarAstillas(cls, W, H, Math.round(p.detalle / celda), lab, col.map((c) => c.lab));
  return { cls, col: col.map((c) => ({ lab: c.lab, hex: hexDeLineal(linealDeOklab(...c.lab)) })) };
}

export function segmentar(e) {
  const { W, H, celda, p } = e, N = W * H;
  const d = distanciaBorde('circulo', W, H, celda, 0);
  const dentro = (i) => d[i] > p.aro;
  const { cls, col } = separarColores(e, dentro);
  limpiar(cls, W, H, Math.round((p.detalle / celda) ** 2));

  const usados = new Float64Array(col.length);
  let total = 0;
  for (let i = 0; i < N; i++) if (cls[i] >= 0) { usados[cls[i]]++; total++; }
  // Clases fijas al final: el aro y el texto del aro
  const ARO = col.length, TEXTO = ARO + 1;
  for (let i = 0; i < N; i++) {
    if (d[i] <= 0) cls[i] = -1;
    else if (!dentro(i)) cls[i] = p.texto && p.texto[i] > 127 ? TEXTO : ARO;
  }
  return {
    cls,
    colores: col.map((c, k) => ({ ...c, parte: usados[k] / (total || 1) })),
  };
}
