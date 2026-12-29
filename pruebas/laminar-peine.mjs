// De punta a punta: exporta peines y los lamina con el Bambu Studio instalado.
//   node pruebas/laminar-peine.mjs <carpeta de salida>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import Module from '../web/lib/manifold/manifold.js';
import { acomodar, crearTaller, partes, pideSoportes, tramos } from '../web/js/peine/peine.js';
import { acostada, normalizar, separada } from '../web/js/peine/params.js';
import { PATRONES } from '../web/js/peine/patrones.js';
import { proyecto3mf } from '../web/js/peine/exportar.js';

const sal = path.resolve(process.argv[2] || 'salida');
fs.mkdirSync(sal, { recursive: true });
const wasm = await Module(); wasm.setup();
const taller = crearTaller(wasm);
const { impresoras } = JSON.parse(fs.readFileSync(new URL('../web/datos/perfiles-peine.json', import.meta.url), 'utf8'));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const CASOS = {
  inicio: {},
  largo_p1s: { largo: 700, impresora: 'p1s' },
  acostado_x1c_asa: { orientacion: 'acostado', lado: 'frente', impresora: 'x1c', material: 'asa' },
  dos_camas_mini: { largo: 900, montaje: 'plano', orientacion: 'acostado', patron: 'panal', hueco: 7, barra: 2.5, impresora: 'a1mini' },
  ele: { montaje: 'ele', lado: 'frente', vidrio: 10, pestana: 10, largo: 359, alto: 53, orientacion: 'acostado' },
  ele_parada: { montaje: 'ele', lado: 'dorso', vidrio: 10, pestana: 10, largo: 359, alto: 53 },
  dientes_p2s: { abierto: true, impresora: 'p2s' },
  contrafuertes: { patron: 'panal', hueco: 6, barra: 3, redondeo: 10, cortar: true, marcoSup: 2, marcoInf: 0, marcoLat: 4, vidrio: 10, holgura: 1, largo: 360, alto: 53, nervios: 1 },
  machihembrada: { largo: 360, alto: 53, vidrio: 10, espesor: 5, patron: 'panal', union: 'machihembrada' },
  solapada: { largo: 360, alto: 53, vidrio: 10, espesor: 5, patron: 'panal', marcoLat: 8, union: 'solapada' },
  solapada_acostada: { largo: 360, alto: 53, montaje: 'plano', orientacion: 'acostado', union: 'solapada' },
  separada: { cuerpo: 'separado' },
  separada_cliente: { cuerpo: 'separado', patron: 'panal', hueco: 6, barra: 3, redondeo: 10, cortar: true, marcoSup: 2, marcoInf: 0, marcoLat: 4, vidrio: 10, holgura: 1, largo: 360, alto: 53, espesor: 5, nervios: 1 },
  separada_machihembrada: { cuerpo: 'separado', union: 'machihembrada', largo: 360, alto: 53, vidrio: 10, espesor: 5, patron: 'panal' },
  separada_mini: { cuerpo: 'separado', largo: 600, alto: 80, lado: 'frente', impresora: 'a1mini' },
  // todos los patrones, parados y con sus medidas sugeridas
  ...Object.fromEntries(Object.entries(PATRONES).map(([patron, { hueco, barra, redondeo }]) => ['patron_' + patron, { patron, hueco, barra, redondeo, largo: 100 }])),
  h2s: { largo: 320, patron: 'ondas', impresora: 'h2s' },
};
let mal = 0;
for (const [nombre, a] of Object.entries(CASOS)) {
  const p = normalizar(a), imp = impresoras[p.impresora], t = tramos(p, imp);
  const mallas = partes(p, t).flatMap((v) => Array(v.n).fill({ ...acomodar(taller.pieza(p, v.largo, v), p, v.parte), nombre: separada(p) ? v.nombre : '' }));
  const blob = await proyecto3mf({ titulo: nombre, mallas, impresora: imp, material: p.material, hex: p.color, soportes: pideSoportes(p, t.n), borde: !acostada(p) || separada(p), miniatura: png });
  const f = path.join(sal, nombre + '.3mf'), dir = path.join(sal, nombre);
  fs.writeFileSync(f, Buffer.from(await blob.arrayBuffer()));
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const r = spawnSync('C:/Program Files/Bambu Studio/bambu-studio.exe', ['--slice', '0', '--debug', '2', '--outputdir', dir, '--export-3mf', 'laminado.gcode.3mf', f], { encoding: 'utf8', timeout: 540000 });
  const jr = path.join(dir, 'result.json'), res = fs.existsSync(jr) ? JSON.parse(fs.readFileSync(jr, 'utf8')) : {};
  const ok = r.status === 0 && fs.existsSync(path.join(dir, 'laminado.gcode.3mf'));
  if (!ok) mal++;
  const camas = (res.sliced_plates || []).map((c) => `cama ${c.id}: ${(c.total_predication / 3600).toFixed(1)} h${c.warning_message ? ' OJO ' + c.warning_message : ''}`);
  console.log(ok ? 'OK    ' : 'FALLÓ ', nombre, `(${mallas.length} partes)`, camas.join(', '), ok ? '' : (res.error_string || '') + (r.stdout + r.stderr).slice(-1200));
}
process.exit(mal ? 1 : 0);
