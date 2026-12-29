// Exporta cuadros y los lamina con el Bambu Studio instalado.
//   node pruebas/laminar-cuadro.mjs <carpeta de salida>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as L from '../web/js/imagen/laminas.js';
import { proyectoCamas } from '../web/js/imagen/exportar.js';

const sal = path.resolve(process.argv[2] || 'salida');
fs.mkdirSync(sal, { recursive: true });
const imps = JSON.parse(fs.readFileSync(new URL('../web/datos/perfiles.json', import.meta.url), 'utf8')).impresoras;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const HEX = ['#F7D959', '#F99963', '#F55A74', '#5E43B7', '#482960', '#042F56', '#FFFFFF'];

function paisaje(W, H) {
  const p = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;
    let k = Math.hypot(u - 0.6, (v - 0.3) * 1.25) < 0.17 ? 0 : 1;
    for (let j = 2; j < 6; j++) if (v > 0.25 + j * 0.11 + 0.05 * Math.sin(u * 9 + j * 2) + 0.03 * Math.abs(((u * (10 + j)) % 1) - 0.5)) k = j;
    const n = parseInt(HEX[k].slice(1), 16);
    p.set([n >> 16, (n >> 8) & 255, n & 255, 255], (y * W + x) * 4);
  }
  return p;
}

const BASE = { modo: 'paspartu', marco: 15, colgar: true, aire: 3, lamina: 1.2, vuelo: 2, escalon: 0, suave: 1, pieza: 4, detalle: 0.8, pernos: true, h: 0.2, rellenar: true };
const casos = [
  ...Object.keys(imps).map((imp) => ({ nombre: 'cuadro_' + imp, imp })),
  { nombre: 'cuadro_caja', imp: 'p2s', p: { modo: 'caja' } },
  { nombre: 'cuadro_sin_marco', imp: 'p2s', p: { modo: 'sin', aire: 0, h: 0.12 } },
  { nombre: 'cuadro_escalon', imp: 'p2s', p: { escalon: 2, aire: 6 } },
];
let mal = 0;
for (const c of casos) {
  const p = { ...BASE, ...c.p }, celda = 0.25, W = 640, H = c.imp === 'a1mini' ? 690 : 800, n = 6;
  const { cls, colores } = L.colorearCuadro({ pix: paisaje(W, H), W, H, celda, n, p });
  // De claro a oscuro, con el marco anteúltimo
  const orden = colores.map((_, i) => i).sort((a, b) => colores[b].lab[0] - colores[a].lab[0]), marco = p.modo === 'paspartu' ? 5 : -1;
  const niveles = [];
  orden.forEach((col, k) => { niveles[col] = marco >= 0 && k >= marco ? k + 1 : k; });
  const hexes = orden.map((col) => colores[col].hex);
  if (marco >= 0) hexes.splice(marco, 0, '#FFFFFF');
  const r = L.armarCuadro({ cls, W, H, celda, p, niveles, n: hexes.length, nivelMarco: marco });
  const piezas = r.piezas.map((q, i) => ({ ...q, nombre: 'Lámina ' + (i + 1), hex: q.lamina < 0 ? '#000000' : hexes[q.lamina] }));
  const blob = await proyectoCamas({ titulo: c.nombre, piezas, h: p.h, impresora: imps[c.imp], miniatura: png });
  const f = path.join(sal, c.nombre + '.3mf'), dir = path.join(sal, c.nombre);
  fs.writeFileSync(f, Buffer.from(await blob.arrayBuffer()));
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const s = spawnSync('C:/Program Files/Bambu Studio/bambu-studio.exe', ['--slice', '0', '--debug', '2', '--outputdir', dir, '--export-3mf', 'laminado.gcode.3mf', f], { encoding: 'utf8', timeout: 540000 });
  const res = fs.existsSync(path.join(dir, 'result.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')) : {};
  const camas = res.sliced_plates || [];
  const ok = s.status === 0 && camas.length === piezas.length;
  if (!ok) mal++;
  const g = camas.reduce((a, q) => a + (q.filaments || []).reduce((b, x) => b + x.total_used_g, 0), 0), min = camas.reduce((a, q) => a + q.total_predication, 0) / 60;
  console.log(ok ? 'OK   ' : 'FALLÓ', c.nombre, `${camas.length}/${piezas.length} camas,`, `filamentos por cama ${camas.map((q) => (q.filaments || []).length)},`,
    `${g.toFixed(0)} g (estimado ${r.piezas.reduce((a, q) => a + q.gramos, 0).toFixed(0)}), ${(min / 60).toFixed(1)} h`, res.error_string || '', ok ? '' : (s.stdout + s.stderr).slice(-1500));
}
process.exit(mal ? 1 : 0);
