// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../web/js/imagen/motor.js';
import { mallasPorParte } from '../web/js/imagen/malla.js';
import { masParecido, oklabDeHex } from '../web/js/imagen/color.js';

const CATALOGO = JSON.parse(fs.readFileSync(new URL('../web/datos/filamentos.json', import.meta.url), 'utf8'))
  .map((f) => ({ ...f, cob: M.coberturaEstimada(f.hex) }));
const fil = (en, capas) => ({ ...CATALOGO.find((f) => f.en === en), capas });

/** Cada arista dirigida una sola vez, y su opuesta también. */
function estanca({ vert, tri }) {
  const aristas = new Set(), N = vert.length / 3;
  for (let i = 0; i < tri.length; i += 3) {
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const k = tri[i + a] * N + tri[i + b];
      if (aristas.has(k)) return false;
      aristas.add(k);
    }
  }
  for (const k of aristas) if (!aristas.has((k % N) * N + Math.floor(k / N))) return false;
  return true;
}
function volumen({ vert: v, tri }) {
  let s = 0;
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3];
    s += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c])
      + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
  }
  return s / 6;
}

test('mallas: estancas y con el volumen exacto, aun con ruido puro', () => {
  const W = 41, H = 33, celda = 0.5, h = 0.08;
  const pila = [fil('Black', 1), fil('Red', 3), fil('Orange', 2), fil('Jade White', 4)];
  const col = M.columnasRelieve(pila, 1, h);
  let s = 7;
  const cls = Int16Array.from({ length: W * H }, () => { s = (s * 48271) % 2147483647; return (s % (col.length + 1)) - 1; });
  const mallas = mallasPorParte(cls, W, H, celda, col, pila.length);
  mallas.forEach((m, p) => {
    assert.ok(estanca(m), 'parte ' + p);
    let esperado = 0;
    for (const c of cls) if (c >= 0) for (const t of col[c]) if (t.parte === p) esperado += (t.z1 - t.z0) * celda * celda;
    assert.ok(Math.abs(volumen(m) - esperado) < esperado * 1e-4, `parte ${p}: ${volumen(m)} vs ${esperado}`);
  });
});

test('la imagen no sale espejada: la fila 0 queda arriba', () => {
  const cls = Int16Array.from([0, -1, -1, -1]);
  const [m] = mallasPorParte(cls, 2, 2, 1, [[{ z0: 0, z1: 1, parte: 0 }]], 1);
  assert.deepEqual([Math.min(...m.vert.filter((_, i) => i % 3 === 0)), Math.max(...m.vert.filter((_, i) => i % 3 === 1))], [-1, 1]);
  assert.equal(Math.max(...m.vert.filter((_, i) => i % 3 === 0)), 0);
});

test('óptica: al llegar a la cobertura queda 95 % del color nuevo', () => {
  const c = M.coloresPila([{ hex: '#000000', cob: 0.1, capas: 0 }, { hex: '#FFFFFF', cob: 0.4, capas: 5 }], 0.08);
  assert.equal(c.length, 6);
  assert.ok(Math.abs(c[5][0] - 0.95) < 1e-6);
});

test('recomendar: encuentra los colores de una imagen simple y respeta el tope de capas', () => {
  const W = 60, H = 40, pix = new Uint8ClampedArray(W * H * 4);
  const franjas = [[0, 0, 0], [193, 46, 31], [254, 198, 0], [255, 255, 255]];
  for (let i = 0; i < W * H; i++) pix.set([...franjas[Math.floor((i % W) / 15)], 255], i * 4);
  const e = { pix, W, H, celda: 1, p: { h: 0.08, forma: 'rect', mezcla: 'nitido', detalle: 0.4, marco: 0 }, maxCapas: 24, candidatos: CATALOGO, n: 4 };
  const r = M.recomendar(e);
  assert.equal(r.pila.length, 4);
  assert.ok(r.pila.reduce((s, f) => s + f.capas, 0) <= 24);
  const f = M.forjar({ ...e, pila: r.pila });
  assert.ok(f.error < 0.05, 'error ' + f.error);
  assert.equal(f.piezas, 1);
});

test('segmentar: el antialias no inventa un halo de otro color', () => {
  const W = 200, H = 200, pix = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const r = Math.hypot((i % W) - 99.5, Math.floor(i / W) - 99.5), m = Math.max(0, Math.min(1, (r - 50) / 3));
    // blanco adentro, negro afuera, y un punto gris medio que sí es un color
    const v = r < 15 ? 128 : 255 * (1 - m);
    pix.set([v, v, v, 255], i * 4);
  }
  const r = M.segmentar({ pix, W, H, celda: 0.2, n: 3, p: { aro: 2, detalle: 0.4 } });
  assert.equal(r.colores.length, 3);
  for (let i = 0; i < W * H; i++) {
    const d = Math.hypot((i % W) - 99.5, Math.floor(i / W) - 99.5);
    if (d > 20 && d < 85) assert.notEqual(r.cls[i], 1);
  }
});

test('alturas: siempre caen en un límite de capa', () => {
  for (const h of [0.08, 0.12, 0.2]) {
    const n = (M.ajustarAltura(1.2, h) - 0.2) / h;
    assert.ok(Math.abs(n - Math.round(n)) < 1e-6);
  }
});

test('masParecido: los casi negros van a negro', () => {
  for (const h of ['#101010', '#1A1A1A', '#050505']) assert.equal(masParecido(oklabDeHex(h), CATALOGO).hex, '#000000');
  assert.equal(masParecido(oklabDeHex('#F4F4F0'), CATALOGO).hex, '#FFFFFF');
});
