// Prueba de punta a punta: exporta piezas difíciles y las lamina con el
// Bambu Studio instalado.   node pruebas/laminar.mjs <carpeta de salida>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as M from '../web/js/imagen/motor.js';
import { mallasPorParte } from '../web/js/imagen/malla.js';
import { proyecto3mf, armarZip, stl } from '../web/js/imagen/exportar.js';

const sal = path.resolve(process.argv[2] || 'salida');
fs.mkdirSync(sal, { recursive: true });
const leer = (n) => JSON.parse(fs.readFileSync(new URL(`../web/datos/${n}.json`, import.meta.url), 'utf8'));
const cat = leer('filamentos').map((f) => ({ ...f, cob: M.coberturaEstimada(f.hex) }));
const imps = leer('perfiles').impresoras;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Algo parecido a una foto: degradados, texturas y ruido. */
function foto(W, H) {
  const p = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, t = Math.sin(u * 40 + Math.sin(v * 25) * 3) * Math.cos(v * 33 + u * 9), r = (Math.random() - 0.5) * 22;
    p.set([140 + 110 * Math.sin(u * 5) + 40 * t + r, 120 + 90 * Math.cos(v * 6 + u) + 35 * t + r, 110 + 100 * Math.sin(v * 4 - u * 3) - 30 * t + r, 255], (y * W + x) * 4);
  }
  return p;
}

const casos = [];
{
  const celda = 0.25, W = 640, H = 480;
  const p = { h: 0.08, forma: 'redondeado', radio: 8, mezcla: 'nitido', detalle: 0.4, marco: 3, marcoFil: 1 };
  const c = 120 / 160;
  const chico = { pix: foto(180, 180 * c), W: 180, H: 180 * c, celda: 160 / 180, p, maxCapas: 20, n: 0, candidatos: cat };
  let t = performance.now();
  const { pila } = M.recomendar(chico);
  console.log('recomendar', Math.round(performance.now() - t), 'ms:', pila.map((f) => `${f.nombre} ${f.capas}`).join(', '));
  for (const mezcla of ['nitido', 'estandar']) {
    const cd = mezcla === 'nitido' ? celda : 0.6, w = Math.round(160 / cd), hh = Math.round(120 / cd);
    t = performance.now();
    const r = M.forjar({ pix: foto(w, hh), W: w, H: hh, celda: cd, p: { ...p, mezcla }, pila });
    console.log('forjar', mezcla, Math.round(performance.now() - t), 'ms, error', r.error.toFixed(3));
    const columnas = M.columnasRelieve(pila, M.ajustarAltura(1, 0.08), 0.08);
    casos.push({ nombre: 'relieve_' + mezcla, imp: 'p2s', h: 0.08, cls: r.cls, W: w, H: hh, celda: cd, columnas, fil: pila, ancho: 160, alto: 120 });
  }
}
{
  const celda = 0.15, W = Math.round(95 / celda), texto = new Uint8Array(W * W);
  for (let i = 0; i < texto.length; i++) texto[i] = ((i % W) % 40 < 8 ? 255 : 0);
  const r = M.segmentar({ pix: foto(W, W), W, H: W, celda, n: 5, p: { aro: 6, detalle: 0.4, texto } });
  const fil = [cat.find((f) => f.id === '10101'), ...r.colores.map((c, i) => ({ nombre: 'Color ' + i, hex: c.hex })), cat.find((f) => f.id === '10300'), cat.find((f) => f.id === '10100')];
  const columnas = fil.slice(1).map((_, i) => [{ z0: 0, z1: 2.4, parte: 0 }, { z0: 2.4, z1: i > 4 ? 3.4 : 3, parte: i + 1 }]);
  for (const imp of Object.keys(imps)) casos.push({ nombre: 'posavasos_' + imp, imp, h: 0.2, cls: r.cls, W, H: W, celda, columnas, fil, ancho: 95, alto: 95 });
}

// Pieza que casi llena la cama y piezas con la torre al costado
casos.push({ ...casos[0], nombre: 'relieve_grande', celda: 0.39, ancho: 249.6, alto: 187.2 });
casos.push({ ...casos[0], nombre: 'relieve_a1mini', imp: 'a1mini' });

let mal = 0;
for (const c of casos) {
  let t = performance.now();
  const mallas = mallasPorParte(c.cls, c.W, c.H, c.celda, c.columnas, c.fil.length);
  const partes = c.fil.map((f, i) => ({ nombre: f.nombre, hex: f.hex, ...mallas[i] })).filter((p) => p.tri.length);
  const blob = await proyecto3mf({ titulo: c.nombre, partes, h: c.h, impresora: imps[c.imp], ancho: c.ancho, alto: c.alto, miniatura: png, columnas: c.columnas });
  const f = path.join(sal, c.nombre + '.3mf');
  fs.writeFileSync(f, Buffer.from(await blob.arrayBuffer()));
  if (c.nombre === 'relieve_nitido') {
    fs.writeFileSync(path.join(sal, 'relieve.stl'), stl(partes));
    const z = await armarZip([{ nombre: 'ñandú.txt', trozos: [new TextEncoder().encode('hola')] }]);
    fs.writeFileSync(path.join(sal, 'prueba.zip'), Buffer.from(await z.arrayBuffer()));
  }
  console.log(`\n${c.nombre}: ${partes.reduce((s, p) => s + p.tri.length / 3, 0)} triángulos, ${(blob.size / 1048576).toFixed(1)} MB, ${Math.round(performance.now() - t)} ms`);
  t = performance.now();
  const dir = path.join(sal, c.nombre);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const r = spawnSync('C:/Program Files/Bambu Studio/bambu-studio.exe', ['--slice', '0', '--debug', '2', '--outputdir', dir, '--export-3mf', 'laminado.gcode.3mf', f], { encoding: 'utf8', timeout: 540000 });
  const res = fs.existsSync(path.join(dir, 'result.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')) : {};
  const ok = r.status === 0 && fs.existsSync(path.join(dir, 'laminado.gcode.3mf'));
  if (!ok) mal++;
  console.log(ok ? '  laminado OK' : '  FALLÓ', `(${Math.round((performance.now() - t) / 1000)} s)`, res.error_string || '', ok ? '' : (r.stdout + r.stderr).slice(-1500));
}
process.exit(mal ? 1 : 0);
