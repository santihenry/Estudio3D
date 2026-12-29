// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { vectorizar, trazar, armarSVG } from '../web/js/imagen/vector.js';

const P = { modo: 'colores', n: 0, ruido: 30, nitidez: 40, suave: 40, mota: 6, corte: 50, fondo: true, huecos: false };
/** Dibuja con antialias (4 × 4 muestras por píxel). */
function dibujar(W, H, color) {
  const p = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = [0, 0, 0];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) color(x + (a + 0.5) / 4, y + (b + 0.5) / 4).forEach((v, k) => { s[k] += v / 16; });
    p.set([...s, 255], (y * W + x) * 4);
  }
  return p;
}
const numeros = (d) => d.match(/-?[\d.]+/g).map(Number);
/** Área con signo del camino, siguiendo las curvas. */
function area(d) {
  let s = 0, p = [0, 0], ini = p;
  const linea = (q) => { s += (p[0] * q[1] - q[0] * p[1]) / 2; p = q; };
  for (const [, c, r] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const v = c === 'Z' ? [] : numeros(r);
    if (c === 'M') { p = ini = v; } else if (c === 'L') linea(v); else if (c === 'Z') linea(ini);
    else { const a = p; for (let i = 1; i <= 20; i++) { const t = i / 20, m = 1 - t; linea([0, 1].map((k) => m ** 3 * a[k] + 3 * t * m * m * v[k] + 3 * t * t * m * v[2 + k] + t ** 3 * v[4 + k])); } }
  }
  return Math.abs(s);
}

test('un círculo chico y borroso sale redondo, de un solo color y sin fondo', () => {
  const W = 80, pix = dibujar(W, W, (x, y) => (Math.hypot(x - 40, y - 40) < 28 ? [200, 20, 40] : [255, 255, 255]));
  const r = vectorizar({ pix, W, H: W, lado: 640, p: P });
  assert.equal(r.colores.length, 1);
  assert.equal(r.W, 640);
  const esperada = Math.PI * (28 * 8) ** 2;
  assert.ok(Math.abs(area(r.colores[0].d) / esperada - 1) < 0.02, 'área ' + area(r.colores[0].d) / esperada);
  assert.ok(r.curvas < 16, r.curvas + ' curvas');
});

test('un cuadrado conserva sus cuatro esquinas', () => {
  const W = 100, pix = dibujar(W, W, (x, y) => (x > 20 && x < 80 && y > 20 && y < 80 ? [10, 60, 160] : [255, 255, 255]));
  const { colores: [c] } = vectorizar({ pix, W, H: W, lado: 800, p: P });
  const n = numeros(c.d), pts = [];
  for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]);
  for (const e of [[160, 160], [640, 160], [640, 640], [160, 640]]) assert.ok(Math.min(...pts.map((p) => Math.hypot(p[0] - e[0], p[1] - e[1]))) < 2, 'falta ' + e);
  assert.ok(Math.abs(area(c.d) / 480 ** 2 - 1) < 0.015);
});

test('el borde entre dos colores no inventa un tercero ni deja huecos', () => {
  const W = 120, pix = dibujar(W, W, (x, y) => (y < 60 + 12 * Math.sin(x / 12) ? [250, 210, 20] : [20, 40, 120]));
  const r = vectorizar({ pix, W, H: W, lado: 720, p: { ...P, fondo: false } });
  assert.equal(r.colores.length, 2);
  assert.ok(Math.abs(r.colores.reduce((s, c) => s + area(c.d), 0) - 720 * 720) < 4, 'cubre todo');
});

test('los agujeros quedan abiertos y un color cerrado no se toca', () => {
  const W = 100, pix = dibujar(W, W, (x, y) => { const d = Math.hypot(x - 50, y - 50); return d < 40 && d > 20 ? [0, 0, 0] : [255, 255, 255]; });
  const con = vectorizar({ pix, W, H: W, lado: 800, p: P }), sin = vectorizar({ pix, W, H: W, lado: 800, p: { ...P, huecos: true } });
  assert.equal(con.colores.length, 2);
  assert.equal(sin.colores.length, 1);
  assert.ok(Math.abs(area(sin.colores[0].d) / (Math.PI * 1200 * 64) - 1) < 0.02);
  const uno = vectorizar({ pix, W, H: W, lado: 800, p: { ...P, modo: 'uno' } });
  assert.ok(Math.abs(area(uno.colores[0].d) / (Math.PI * 1200 * 64) - 1) < 0.02);
});

test('caminos cerrados con uniones de tres colores y puntas que se tocan', () => {
  const W = 40, cls = Int16Array.from({ length: W * W }, (_, i) => { const x = i % W, y = (i / W) | 0; return y < 20 ? (x < 20 ? 0 : 1) : x < 20 ? 1 : x < 30 ? 2 : -1; });
  const { d } = trazar(cls, W, W, 3, { redondeo: 2, tol: 0.5, brazo: 4 });
  assert.deepEqual(d.map((s) => Math.round(area(s))), [400, 800, 200]);
  assert.match(armarSVG({ caja: [0, 0, W, W], ancho: 50, colores: d.map((x) => ({ hex: '#000000', d: x })) }), /width="50mm" height="50mm"/);
});

test('juntar y quitar colores a mano', () => {
  const W = 90, pix = dibujar(W, W, (x) => (x < 30 ? [220, 30, 30] : x < 60 ? [30, 30, 220] : [30, 160, 60]));
  const p = { ...P, fondo: false }, r = vectorizar({ pix, W, H: W, lado: 450, p });
  assert.equal(r.colores.length, 3);
  const de = (h) => r.colores.find((c) => c.hex.startsWith(h)).lab;
  const j = vectorizar({ pix, W, H: W, lado: 450, p: { ...p, juntar: [{ de: de('#DC'), a: de('#1E1E') }], quitar: [de('#1EA')] } });
  assert.equal(j.colores.length, 1);
  assert.deepEqual(j.caja, [0, 0, 300, 450]);
});

test('3MF de varias piezas: bobinas compartidas, hueco negativo y torre sólo si hace falta', async () => {
  const { objeto3mf } = await import('../web/js/imagen/exportar.js');
  const fs = await import('node:fs'), zlib = await import('node:zlib');
  const impresora = JSON.parse(fs.readFileSync(new URL('../web/datos/perfiles.json', import.meta.url), 'utf8')).impresoras.p2s;
  const cubo = (x, z0, z1) => ({ vert: Float32Array.from([0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [x + (i & 1) * 10, ((i >> 1) & 1) * 10, i & 4 ? z1 : z0])),
    tri: Uint32Array.from([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]) });
  const armar = (piezas) => objeto3mf({ titulo: 'x', piezas, h: 0.2, impresora, miniatura: new Uint8Array(4) });
  const apilado = await armar([{ nombre: 'a', hex: '#FF0000', ...cubo(0, 0, 5) }, { nombre: 'b', hex: '#00FF00', ...cubo(0, 5, 9) },
    { nombre: 'c', hex: '#ff0000', ...cubo(0, 9, 12) }, { nombre: 'h', hex: '#000000', tipo: 'negativa', ...cubo(0, 3, 20) }]);
  assert.equal(apilado.bobinas, 2);
  assert.equal(apilado.torre, false);
  assert.equal((await armar([{ nombre: 'a', hex: '#FF0000', ...cubo(0, 0, 5) }, { nombre: 'b', hex: '#00FF00', ...cubo(10, 0, 5) }])).torre, true);
  // Se lee el archivo de ajustes desde el zip
  const b = Buffer.from(await apilado.blob.arrayBuffer()), n = b.indexOf('Metadata/model_settings.config');
  const s = zlib.inflateRawSync(b.subarray(n + 30, n + 30 + b.readUInt32LE(n - 12))).toString();
  assert.equal(s.match(/negative_part/g).length, 1);
  assert.equal(s.match(/normal_part/g).length, 3);
});
