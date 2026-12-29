// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../web/js/imagen/laminas.js';

const W = 240, H = 200, celda = 0.5; // 120 x 100 mm
const p = { modo: 'paspartu', marco: 15, escalon: 0, h: 0.2, lamina: 1.2, aire: 3, vuelo: 2, pernos: true, colgar: true, suave: 0, pieza: 2, detalle: 0.8 };
/** Fondo 0, disco 1, cuadrado chico 2 adentro, isla 2 que pisa el marco y una mota. */
function dibujo() {
  const c = new Int16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.hypot(x - 120, y - 100) < 60) c[y * W + x] = 1;
    if (Math.abs(x - 120) < 12 && Math.abs(y - 100) < 12) c[y * W + x] = 2;
    if (Math.abs(x - 20) < 14 && Math.abs(y - 100) < 14) c[y * W + x] = 2;
    if (Math.abs(x - 90) < 2 && Math.abs(y - 100) < 2) c[y * W + x] = 2;
  }
  return c;
}
function estanca({ vert, tri }) {
  const s = new Set(), N = vert.length / 3;
  for (let i = 0; i < tri.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const k = tri[i + a] * N + tri[i + b];
    if (s.has(k)) return false;
    s.add(k);
  }
  for (const k of s) if (!s.has((k % N) * N + Math.floor(k / N))) return false;
  return true;
}
const armar = (q = {}, extra = {}) => {
  // láminas: 0 fondo, 1 disco, 2 marco, 3 lo de adelante
  const e = { cls: dibujo(), W, H, celda, p: { ...p, ...q }, niveles: [0, 1, 3], n: 4, nivelMarco: (q.modo || p.modo) === 'paspartu' ? 2 : -1, ...extra };
  const nivel = L.nivelar(e);
  return { nivel, ...L.construir({ ...e, nivel }) };
};

test('distancia: exacta contra fuerza bruta', () => {
  const w = 17, h = 13, m = Uint8Array.from({ length: w * h }, (_, i) => ((i * 7919) % 11 ? 1 : 0)), d = L.distancia(m, w, h);
  for (let i = 0; i < m.length; i++) {
    const x = i % w, y = Math.floor(i / w);
    let v = Math.min(x + 1, y + 1, w - x, h - y);
    for (let j = 0; j < m.length; j++) if (!m[j]) v = Math.min(v, Math.hypot(x - (j % w), y - Math.floor(j / w)));
    assert.ok(Math.abs(d[i] - v) < 1e-4);
  }
});

test('lo que está delante del marco se sale y lo de atrás queda tapado', () => {
  const { nivel } = armar();
  assert.equal(nivel[100 * W + 10], 3);
  assert.equal(nivel[5 * W + 5], 2);
  assert.equal(nivel[100 * W + 70], 1);
});

test('cada pieza apoya entera en la de atrás y los pernos encastran', () => {
  const { piezas, sueltas } = armar();
  assert.equal(piezas.length, 4);
  assert.equal(sueltas, 2); // la mota de 2 mm y su apoyo no tienen lugar para un perno
  for (let k = 1; k < piezas.length; k++) {
    let pernos = 0;
    for (let i = 0; i < W * H; i++) {
      const c = piezas[k].cls[i], a = piezas[k - 1].cls[i];
      if (c === 2) { pernos++; assert.ok(a === 3 || a === -1, 'perno sin agujero'); }
      else if (c === 1) assert.ok(a >= 0 || cercaDePerno(piezas[k].cls, i) || k === 1, 'separador en el aire');
      // Los agujeros nunca quedan a la vista
      if (c < 0 && k > 1) assert.notEqual(a, 3);
    }
    assert.ok(pernos > 0);
  }
  function cercaDePerno(cls, i) { for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (cls[i + y * W + x] === 2) return true; return false; }
});

test('las alturas del armado encajan una sobre otra', () => {
  const { piezas, total } = armar();
  assert.deepEqual(piezas.map((q) => q.z), [0, 1.2, 5.4, 9.6]);
  assert.equal(total, 13.8);
});

for (const [nombre, q] of [['paspartú', {}], ['caja', { modo: 'caja', marco: 12 }], ['sin marco', { modo: 'sin' }], ['sin aire', { aire: 0 }], ['con escalón', { escalon: 1.5 }]]) {
  test('mallas estancas y dentro de medida: ' + nombre, () => {
    const r = armar(q);
    for (const m of L.mallasCuadro(r.piezas, W, H, celda)) {
      assert.ok(m.tri.length && estanca(m));
      for (let i = 0; i < m.vert.length; i += 3) assert.ok(Math.abs(m.vert[i]) <= 60 && Math.abs(m.vert[i + 1]) <= 50 && m.vert[i + 2] >= 0);
    }
    if (nombre === 'caja') assert.ok(r.total >= r.piezas.at(-2).z + r.piezas.at(-2).alto + 2);
  });
}

test('una zona movida a mano cambia sólo esa zona', () => {
  const { nivel } = armar({}, { puntos: [{ x: 120 / W, y: 100 / H, nivel: 0 }] });
  assert.equal(nivel[100 * W + 120], 0);
  assert.equal(nivel[100 * W + 10], 3);
});
