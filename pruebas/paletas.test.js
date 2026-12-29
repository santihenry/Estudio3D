// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../web/js/imagen/motor.js';
import { PALETAS, repartirCapas, resolverPaleta } from '../web/js/imagen/paletas.js';
import { oklabDeHex } from '../web/js/imagen/color.js';

const CAT = JSON.parse(fs.readFileSync(new URL('../web/datos/filamentos.json', import.meta.url), 'utf8')).map((f) => ({ ...f, cob: M.coberturaEstimada(f.hex) }));
const p = { forma: 'rect', radio: 0, h: 0.08, mezcla: 'nitido', detalle: 0, marco: 0, modo: 'luz', brillo: 0, contraste: 0, saturacion: 0 };

test('todas las paletas existen en el catálogo, van de oscuro a claro y entran en un AMS', () => {
  assert.equal(new Set(PALETAS.map((q) => q.id)).size, PALETAS.length);
  for (const q of PALETAS) {
    const f = resolverPaleta(q, CAT);
    assert.ok(f, q.nombre);
    assert.ok(f.length <= 4);
    const L = f.map((x) => oklabDeHex(x.hex)[0]);
    L.forEach((v, i) => { if (i) assert.ok(v > L[i - 1] + 0.03, `${q.nombre}: ${f[i].en} no es más claro que ${f[i - 1].en}`); });
    const pila = repartirCapas(f, 0.08, 20);
    assert.ok(pila.reduce((s, x) => s + x.capas, 0) <= 20);
    assert.ok(pila.every((x, i) => !i || x.capas >= 1));
  }
});

test('por luz: un degradé usa toda la pila, en orden, sea del color que sea', () => {
  const W = 200, H = 4, pix = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { const t = (i % W) / (W - 1); pix.set([255 * t, 200 * t, 20 * t, 255], i * 4); }
  for (const q of PALETAS) {
    const pila = repartirCapas(resolverPaleta(q, CAT), 0.08, 20), total = pila.reduce((s, x) => s + x.capas, 0);
    const fila = (r) => [...r.cls.slice(0, W)];
    const a = fila(M.forjar({ pix, W, H, celda: 0.4, p, pila }));
    assert.equal(a[0], 0, q.nombre); assert.equal(a[W - 1], total, q.nombre);
    for (let x = 1; x < W; x++) assert.ok(a[x] >= a[x - 1], q.nombre);
    const inv = fila(M.forjar({ pix, W, H, celda: 0.4, p: { ...p, invertir: true }, pila }));
    assert.equal(inv[0], total); assert.equal(inv[W - 1], 0);
    // dada vuelta la pila, lo claro de la foto sigue saliendo claro
    const rev = [...pila].reverse().map((x, i) => ({ ...x, capas: i ? 5 : 0 }));
    assert.equal(fila(M.forjar({ pix, W, H, celda: 0.4, p, pila: rev }))[W - 1], 0);
  }
});

test('el brillo sigue funcionando al pintar por luz', () => {
  const W = 64, H = 4, pix = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { const v = (i % W) * 4; pix.set([v, v, v, 255], i * 4); }
  const pila = repartirCapas(resolverPaleta(PALETAS[0], CAT), 0.08, 20);
  const suma = (brillo) => M.forjar({ pix, W, H, celda: 0.4, p: { ...p, brillo }, pila }).cls.reduce((a, b) => a + b, 0);
  assert.ok(suma(40) > suma(0) && suma(0) > suma(-40));
});

test('sólo con los míos: usa el parecido y descarta la que no se puede armar', () => {
  const m = ['Charcoal', 'Nardo Gray', 'Ivory White'].map((en) => CAT.find((f) => f.en === en));
  assert.deepEqual(resolverPaleta(PALETAS.find((q) => q.id === 'byn'), CAT, m).map((f) => f.en), ['Charcoal', 'Ivory White']);
  assert.equal(resolverPaleta(PALETAS.find((q) => q.id === 'fuego'), CAT, m), null);
});

test('frente y fondo: cada parte usa sólo sus colores y el frente queda encima', () => {
  const W = 120, H = 40, pix = new Uint8ClampedArray(W * H * 4), mascara = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { const x = i % W, v = (x % 60) * 4.3; pix.set([v, v, v, 255], i * 4); mascara[i] = x >= 60 ? 1 : 0; }
  mascara[10 * W + 10] = 1; // un puntito suelto
  const de = (id) => ({ modo: 'luz', invertir: false, pila: repartirCapas(resolverPaleta(PALETAS.find((q) => q.id === id), CAT), 0.08, 20) });
  const partes = [de('azul'), de('fuego')], { pila, rangos } = M.apilar(partes, 0.08);
  assert.equal(pila.length, 8);
  assert.ok(rangos[1][0] > rangos[0][1]);
  const r = M.forjar({ pix, W, H, celda: 0.4, p, partes, mascara });
  r.cls.forEach((k, i) => { const [a, b] = rangos[i % W >= 60 ? 1 : 0]; assert.ok(k >= a && k <= b, `celda ${i}: ${k}`); });
  assert.equal(r.cls[0], 0); assert.equal(r.cls[W - 1], rangos[1][1]);
  // el primer color del frente tapa de verdad lo de abajo
  const c = M.coloresPila(pila, 0.08)[rangos[1][0]];
  assert.ok(Math.max(...c) < 0.06);
  const m = M.muestras({ pix, W, H, celda: 0.4, p, partes, mascara, region: 1, pilas: [de('grises'), de('azul')] });
  assert.equal(m.length, 2); assert.deepEqual([...m[0].slice(0, 4)], [...m[1].slice(0, 4)]);
});

test('el borde mezclado no deja un hilo de color alrededor del frente', () => {
  const W = 60, H = 20, pix = new Uint8ClampedArray(W * H * 4), mascara = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { const x = i % W, v = x < 28 ? (x < 5 ? 0 : 30) : x < 30 ? 150 : 230; pix.set([v, v, v, 255], i * 4); mascara[i] = x >= 30 ? 1 : 0; }
  const de = (id) => ({ modo: 'luz', invertir: false, pila: repartirCapas(resolverPaleta(PALETAS.find((q) => q.id === id), CAT), 0.08, 20) });
  const { cls } = M.forjar({ pix, W, H, celda: 0.4, p, partes: [de('azul'), de('fuego')], mascara });
  assert.equal(cls[5 * W + 29], cls[5 * W + 15]);
  assert.equal(cls[5 * W + 28], cls[5 * W + 15]);
});
