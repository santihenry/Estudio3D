// Motor de Cuadros: de una imagen a láminas de un color apiladas con aire entre
// medio. No toca el DOM: corre en el worker y en Node (ver pruebas/).
//
// Las láminas se numeran de atrás (0) hacia adelante. La lámina k ocupa todo lo
// que se ve en k o más adelante, así cada pieza siempre tiene otra detrás donde
// apoyarse. Se imprimen boca abajo: primero la cara, encima el separador (la
// misma forma, metida hacia adentro para que no se vea) y al final los pernos,
// que entran en agujeros ciegos de la lámina de atrás.

import { separarColores, limpiar, zonas, distanciaBorde, ajustarAltura, redondear } from './motor.js';
import { mallasPorParte } from './malla.js';

export const LABIO = 3;      // lo que la caja tapa del borde de las láminas, mm
const HOLGURA = 0.3;         // entre las láminas y la caja
const FRENTE = 2;            // espesor del frente de la caja
const PERNOS = [1.5, 0.9];   // radios posibles
const JUEGO = 0.2;           // radio de más en los agujeros

/** Distancia (en celdas) de cada celda a la más cercana con m = 0. */
export function distancia(m, W, H, bordeVacio = true) {
  const INF = 1e12, d = new Float64Array(W * H), n = Math.max(W, H) + 2;
  const f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  // Transformada exacta de Felzenszwalb y Huttenlocher, una pasada por eje
  const linea = (ini, paso, largo) => {
    const B = bordeVacio ? 1 : 0, L = largo + 2 * B;
    if (B) f[0] = f[L - 1] = 0;
    for (let i = 0; i < largo; i++) f[i + B] = d[ini + i * paso];
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < L; q++) {
      let s;
      while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--;
      v[++k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let i = 0; i < largo; i++) {
      const q = i + B;
      while (z[k + 1] < q) k++;
      d[ini + i * paso] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 1e9 : 0;
  for (let x = 0; x < W; x++) linea(x, W, H);
  for (let y = 0; y < H; y++) linea(y * W, 1, W);
  const r = new Float32Array(d.length);
  for (let i = 0; i < r.length; i++) r[i] = Math.sqrt(d[i]);
  return r;
}

/** Redondea contornos: cada celda toma la clase que domina a su alrededor. */
export function suavizar(cls, W, H, r, K) {
  if (r < 1) return cls;
  const mejor = new Float32Array(W * H), res = Int16Array.from(cls), a = new Float32Array(W * H), b = new Float32Array(W * H);
  const caja = (de, a_, lineas, largo, salto, paso) => {
    for (let l = 0; l < lineas; l++) {
      const ini = l * salto;
      let s = 0;
      // Afuera de la imagen se repite el borde
      const en = (i) => de[ini + Math.max(0, Math.min(largo - 1, i)) * paso];
      for (let i = -r; i <= r; i++) s += en(i);
      const lejos = largo - r - 1;
      for (let i = 0; i < largo; i++) {
        const j = ini + i * paso;
        a_[j] = s;
        s += i >= r && i < lejos ? de[j + (r + 1) * paso] - de[j - r * paso] : en(i + r + 1) - en(i - r);
      }
    }
  };
  for (let k = 0; k < K; k++) {
    for (let i = 0; i < a.length; i++) a[i] = cls[i] === k ? 1 : 0;
    // Dos cajas por eje se acercan a un desenfoque redondo
    for (let v = 0; v < 2; v++) { caja(a, b, H, W, W, 1); caja(b, a, W, H, 1, W); }
    for (let i = 0; i < a.length; i++) if (cls[i] >= 0 && a[i] > mejor[i]) { mejor[i] = a[i]; res[i] = k; }
  }
  return res;
}

/** Celdas que ocupan las láminas: con caja, la pared queda afuera. */
const pared = (p) => (p.modo === 'caja' ? p.marco - LABIO : 0);

/** Paso 1: separa la imagen en colores planos con formas recortables. */
export function colorearCuadro(e) {
  const { W, H, celda, p } = e;
  const d = distanciaBorde('rect', W, H, celda, 0), borde = pared(p) + (p.modo === 'caja' ? HOLGURA : 0);
  const { cls: cruda, col } = separarColores(e, (i) => d[i] > borde);
  const cls = limpiar(suavizar(cruda, W, H, Math.round(p.suave / celda / 2), col.length), W, H, Math.round((p.pieza / celda) ** 2));
  const cuenta = new Float64Array(col.length), centro = new Float64Array(col.length);
  let total = 0;
  for (let i = 0; i < cls.length; i++) if (cls[i] >= 0) { cuenta[cls[i]]++; centro[cls[i]] += d[i]; total++; }
  return { cls, colores: col.map((c, k) => ({ ...c, parte: cuenta[k] / (total || 1), centro: cuenta[k] ? centro[k] / cuenta[k] : 0 })) };
}

/** Pinta en `nivel` la zona de color que contiene la celda s. */
function mover(cls, nivel, W, H, s, k) {
  const c = cls[s];
  if (!(c >= 0)) return;
  const visto = new Uint8Array(cls.length), pila = [s];
  visto[s] = 1;
  const v = (j) => { if (!visto[j] && cls[j] === c) { visto[j] = 1; pila.push(j); } };
  while (pila.length) {
    const i = pila.pop(), x = i % W;
    nivel[i] = k;
    if (x > 0) v(i - 1);
    if (x < W - 1) v(i + 1);
    if (i >= W) v(i - W);
    if (i < W * (H - 1)) v(i + W);
  }
}

/**
 * Paso 2: qué lámina se ve en cada celda.
 * @param niveles color -> lámina; @param puntos zonas movidas a mano [{x, y, nivel}], x e y en 0..1
 * @param nivelMarco lámina que hace de paspartú, o -1
 */
export function nivelar({ cls, W, H, celda, p, niveles, n, puntos = [], nivelMarco = -1 }) {
  const nivel = Int16Array.from(cls, (c) => (c < 0 ? -1 : niveles[c]));
  for (const q of puntos) mover(cls, nivel, W, H, Math.min(H - 1, Math.floor(q.y * H)) * W + Math.min(W - 1, Math.floor(q.x * W)), q.nivel);
  if (nivelMarco >= 0) {
    const d = distanciaBorde('rect', W, H, celda, 0);
    // Lo que está más adelante que el marco se sale por encima
    for (let i = 0; i < nivel.length; i++) if (d[i] < p.marco && nivel[i] < nivelMarco) nivel[i] = nivelMarco;
  }
  if (p.escalon > 0) {
    // Cada lámina asoma un poco por detrás de la que tiene adelante
    for (let k = n - 2; k >= 1; k--) {
      const libre = Uint8Array.from(nivel, (v) => (v > k ? 0 : 1));
      if (!libre.includes(0)) continue;
      const d = distancia(libre, W, H, false);
      for (let i = 0; i < nivel.length; i++) if (nivel[i] >= 0 && nivel[i] < k && d[i] * celda <= p.escalon) nivel[i] = k;
    }
  }
  return nivel;
}

const CARA = 0, APOYO = 1, PERNO = 2, HUECO = 3;

/**
 * Paso 3: las piezas para imprimir. Devuelve también las medidas del armado.
 * Una lámina que quedó tapada por completo no se fabrica.
 */
export function construir({ nivel, W, H, celda, p, n, nivelMarco = -1 }) {
  const N = W * H, cuenta = new Float64Array(n);
  for (const v of nivel) if (v >= 0) cuenta[v]++;
  const usados = [...cuenta.keys()].filter((k) => cuenta[k]);
  const t = ajustarAltura(p.lamina, p.h), s = redondear(Math.round(p.aire / p.h) * p.h);
  const alto = redondear(t + s), alPerno = redondear(alto + Math.max(p.h, Math.floor((t - 0.2) / p.h + 1e-6) * p.h));
  const columnas = [[{ z0: 0, z1: t, parte: 0 }], [{ z0: 0, z1: alto, parte: 0 }], [{ z0: 0, z1: alPerno, parte: 0 }], [{ z0: t, z1: alto, parte: 0 }]];
  const disco = (cx, cy, r, hacer) => {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) if (Math.hypot(x - cx, y - cy) <= r) hacer(y * W + x);
    }
  };

  // Bocallave: entra la cabeza del clavo por la lámina de atrás y sube por la
  // ranura. El marco la tapa y el separador de la segunda lámina le deja lugar.
  const colgarAtras = p.colgar && p.modo === 'paspartu' && p.marco >= 14 && s >= 2.4 && usados.length > 1 && nivelMarco > usados[0];
  const llave = new Uint8Array(N), cavidad = new Uint8Array(N);
  if (colgarAtras) {
    const x = (W - 1) / 2, arriba = 4.4, abajo = 9.2;
    for (let mm = arriba; mm <= abajo; mm += celda / 2) {
      disco(x, mm / celda, 2.1 / celda, (i) => { llave[i] = 1; });
      disco(x, mm / celda, 4.3 / celda, (i) => { cavidad[i] = 1; });
    }
    disco(x, abajo / celda, 4 / celda, (i) => { llave[i] = 1; });
  }

  const piezas = [];
  let agujeros = [], sueltas = 0, total = 0;
  for (let q = usados.length - 1; q >= 0; q--) {
    const k = usados[q], fondo = q === 0;
    const forma = Uint8Array.from(nivel, (v) => (v >= k ? 1 : 0));
    const cls = Int16Array.from(forma, (v) => (v ? CARA : -1));
    const partes = zonas(cls, W, H, () => true);
    const pernos = [];
    let apoyo = 0, area = 0;
    for (const z of partes) area += z.length;
    if (!fondo) {
      if (q === 1 && colgarAtras) for (let i = 0; i < N; i++) if (cavidad[i]) forma[i] = 0;
      const d = distancia(forma, W, H);
      for (const z of partes) {
        let max = 0;
        for (const i of z) if (d[i] > max) max = d[i];
        // Las piezas finitas no llegan a tener el vuelo pedido: se achica
        const min = Math.min(p.vuelo / celda, max * 0.5, Math.max(0, max - 0.3 / celda));
        if (s > 0) for (const i of z) if (forma[i] && d[i] > min) { cls[i] = APOYO; apoyo++; }
        if (!p.pernos) continue;
        let puestos = [];
        for (const r of PERNOS) {
          const lejos = (i, lista, sep) => lista.every((a) => Math.hypot((i % W) - a.x, Math.floor(i / W) - a.y) * celda >= sep + (a.r || 0));
          const sirve = z.filter((i) => d[i] * celda >= r + 0.5 && (s === 0 || cls[i] === APOYO) && lejos(i, agujeros, r + 0.8));
          if (!sirve.length) continue;
          // Dos bien separados para que la pieza no gire; si no entran, uno al medio
          let cx = 0, cy = 0;
          for (const i of sirve) { cx += i % W; cy += Math.floor(i / W); }
          cx /= sirve.length; cy /= sirve.length;
          const masLejos = (x, y) => {
            let m = sirve[0], v = -1;
            for (const i of sirve) { const u = Math.hypot((i % W) - x, Math.floor(i / W) - y); if (u > v) { v = u; m = i; } }
            return { x: m % W, y: Math.floor(m / W), r };
          };
          const a = masLejos(cx, cy), b = masLejos(a.x, a.y);
          if (Math.hypot(a.x - b.x, a.y - b.y) * celda >= 4 * r) puestos = [a, b];
          else { let m = sirve[0]; for (const i of sirve) if (d[i] > d[m]) m = i; puestos = [{ x: m % W, y: Math.floor(m / W), r }]; }
          break;
        }
        if (!puestos.length) sueltas++;
        pernos.push(...puestos);
      }
    }
    for (const a of agujeros) disco(a.x, a.y, (a.r + JUEGO) / celda, (i) => { cls[i] = cls[i] === APOYO ? HUECO : -1; });
    for (const a of pernos) disco(a.x, a.y, a.r / celda, (i) => { cls[i] = PERNO; });
    if (fondo && colgarAtras) for (let i = 0; i < N; i++) if (llave[i]) cls[i] = -1;
    agujeros = pernos;
    const z = fondo ? 0 : redondear(t + (q - 1) * alto);
    total = Math.max(total, z + (fondo ? t : alto));
    piezas.unshift({ lamina: k, cls, columnas, z, alto: fondo ? t : alto, piezas: partes.length, gramos: (area * t + apoyo * s * 0.35) * celda * celda * 0.00124 });
  }

  let colgarCaja = false;
  if (p.modo === 'caja') {
    const d = distanciaBorde('rect', W, H, celda, 0), muro = pared(p);
    const h = ajustarAltura(total + FRENTE + 0.4, p.h), frente = ajustarAltura(FRENTE, p.h), hondo = redondear(h - Math.round(Math.min(10, h * 0.6) / p.h) * p.h);
    const cls = Int16Array.from(d, (v) => (v >= p.marco ? -1 : v >= muro ? 0 : 1));
    colgarCaja = p.colgar && muro >= 8;
    if (colgarCaja) disco((W - 1) / 2, muro / 2 / celda, 3 / celda, (i) => { cls[i] = 2; });
    let a = 0;
    for (const c of cls) a += c === 0 ? frente : c > 0 ? h * 0.5 : 0;
    piezas.push({ lamina: -1, cls, z: 0, alto: h, piezas: 1, gramos: a * celda * celda * 0.00124,
      columnas: [[{ z0: 0, z1: frente, parte: 0 }], [{ z0: 0, z1: h, parte: 0 }], [{ z0: 0, z1: hondo, parte: 0 }]] });
    total = h;
  }
  return { piezas, total: redondear(total), sueltas, cuelga: colgarAtras || colgarCaja, visibles: Array.from(cuenta, (c) => c / N) };
}

/** Malla de cada pieza en posición de impresión: boca abajo, o sea espejada. */
export function mallasCuadro(piezas, W, H, celda) {
  return piezas.map(({ cls, columnas, ...resto }) => {
    const m = new Int16Array(cls.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = cls[y * W + W - 1 - x];
    return { ...resto, ...mallasPorParte(m, W, H, celda, columnas, 1)[0] };
  });
}

export function armarCuadro(e) {
  const nivel = nivelar(e), { piezas, ...datos } = construir({ ...e, nivel });
  return { nivel, ...datos, piezas: mallasCuadro(piezas, e.W, e.H, e.celda) };
}
