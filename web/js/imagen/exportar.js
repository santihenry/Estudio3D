// Escritores de 3MF (proyecto de Bambu Studio), STL y ZIP, sin dependencias.

import { luminancia } from './color.js';

const enc = new TextEncoder();

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

async function comprimir(trozos) {
  let crc = 0xffffffff, largo = 0;
  for (const t of trozos) {
    largo += t.length;
    for (let i = 0; i < t.length; i++) crc = CRC[(crc ^ t[i]) & 255] ^ (crc >>> 8);
  }
  const flujo = new Blob(trozos).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const datos = new Uint8Array(await new Response(flujo).arrayBuffer());
  return { crc: (crc ^ 0xffffffff) >>> 0, largo, datos };
}

/** @param {{nombre:string, trozos:Uint8Array[]}[]} archivos */
export async function armarZip(archivos) {
  const partes = [], central = [];
  let pos = 0;
  const d = new Date();
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const fecha = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const a of archivos) {
    const nombre = enc.encode(a.nombre), c = await comprimir(a.trozos);
    // Los 26 bytes que comparten la cabecera local y la del directorio
    const comun = new DataView(new ArrayBuffer(26));
    [20, 0x0800, 8, hora, fecha].forEach((v, i) => comun.setUint16(i * 2, v, true));
    comun.setUint32(10, c.crc, true);
    comun.setUint32(14, c.datos.length, true);
    comun.setUint32(18, c.largo, true);
    comun.setUint16(22, nombre.length, true);
    const u = new Uint8Array(comun.buffer);
    partes.push(new Uint8Array([0x50, 0x4b, 3, 4]), u, nombre, c.datos);
    const cola = new DataView(new ArrayBuffer(14));
    cola.setUint32(10, pos, true);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), u, new Uint8Array(cola.buffer), nombre);
    pos += 30 + nombre.length + c.datos.length;
  }
  const largoCentral = central.reduce((s, x) => s + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, archivos.length, true);
  fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, largoCentral, true);
  fin.setUint32(16, pos, true);
  return new Blob([...partes, ...central, new Uint8Array(fin.buffer)], { type: 'application/octet-stream' });
}

export function stl(mallas) {
  const n = mallas.reduce((s, m) => s + m.tri.length / 3, 0);
  const buf = new ArrayBuffer(84 + n * 50), v = new DataView(buf);
  v.setUint32(80, n, true);
  let o = 84;
  for (const { vert, tri } of mallas) {
    for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3;
      const ux = vert[b] - vert[a], uy = vert[b + 1] - vert[a + 1], uz = vert[b + 2] - vert[a + 2];
      const wx = vert[c] - vert[a], wy = vert[c + 1] - vert[a + 1], wz = vert[c + 2] - vert[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
      v.setFloat32(o, nx / l, true); v.setFloat32(o + 4, ny / l, true); v.setFloat32(o + 8, nz / l, true);
      o += 12;
      for (const q of [a, b, c]) for (let k = 0; k < 3; k++) { v.setFloat32(o, vert[q + k], true); o += 4; }
      o += 2;
    }
  }
  return new Uint8Array(buf);
}

const xml = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const num = (v) => String(Math.round(v * 1000) / 1000);

/** Cuántos filamentos distintos aparecen, como mucho, en una misma capa. */
export function coloresPorCapa(columnas) {
  const z = [...new Set(columnas.flat().flatMap((t) => [t.z0, t.z1]))].sort((a, b) => a - b);
  let max = 1;
  for (let i = 0; i + 1 < z.length; i++) {
    const m = (z[i] + z[i + 1]) / 2;
    max = Math.max(max, new Set(columnas.flat().filter((t) => t.z0 < m && t.z1 > m).map((t) => t.parte)).size);
  }
  return max;
}

/**
 * Ubica pieza y torre de purga en la cama. Si se puede la pieza va centrada;
 * si no, se corre para que entren las dos, y si ni así entran va sin torre.
 * El lado de la torre sale de medir el G-code de Bambu Studio: 30 mm³ por
 * cambio, con 150 % de separación, más las costillas.
 */
export function ubicar(imp, ancho, alto, colores, h) {
  const lado = Math.max(40, Math.sqrt((1.5 * 30 * colores) / h) + 12), AIRE = 12, BORDE = 5;
  const probar = (cama, pieza) => {
    if ((cama - pieza) / 2 >= AIRE + lado + BORDE) return [cama / 2, cama / 2 + pieza / 2 + AIRE];
    const sobra = cama - pieza - AIRE - lado;
    return sobra >= 2 * BORDE ? [sobra / 2 + pieza / 2, sobra / 2 + pieza + AIRE] : null;
  };
  const r = { x: imp.ancho / 2, y: imp.fondo / 2, torre: true, torreX: (imp.ancho - lado) / 2 + 6, torreY: (imp.fondo - lado) / 2 + 6 };
  const enY = probar(imp.fondo, alto), enX = !enY && probar(imp.ancho, ancho);
  if (enY) [r.y, r.torreY] = enY;
  else if (enX) [r.x, r.torreX] = enX;
  else r.torre = false;
  return r;
}

function configProyecto(imp, partes, h, lugar, macizo = true, primera = 0.2) {
  const N = partes.length;
  const base = imp.config[h < 0.14 ? 'fino' : 'normal'];
  const c = { ...base.fijo };
  for (const [k, v] of Object.entries(base.porFilamento)) c[k] = Array.from({ length: N }, () => v).flat();
  c.filament_colour = partes.map((p) => p.hex);
  if (c.filament_multi_colour) c.filament_multi_colour = c.filament_colour;
  const lum = partes.map((p) => luminancia(p.hex) ** (1 / 2.2) * 255);
  const purga = [];
  // Pasar de oscuro a claro necesita purgar más
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) purga.push(a === b ? '0' : String(Math.round(170 + Math.max(0, lum[b] - lum[a]) * 1.6)));
  c.flush_volumes_matrix = Array.from({ length: base.matrices }, () => purga).flat();
  const cambios = {
    layer_height: String(h),
    initial_layer_print_height: String(primera),
    ...(macizo && { sparse_infill_density: '100%', sparse_infill_pattern: 'zig-zag' }),
    enable_prime_tower: lugar.torre ? '1' : '0',
  };
  const distintos = Object.keys(cambios).filter((k) => String(c[k]) !== cambios[k]);
  Object.assign(c, cambios);
  c.wipe_tower_x = [String(lugar.torreX)];
  c.wipe_tower_y = [String(lugar.torreY)];
  c.different_settings_to_system = [distintos.join(';'), ...Array(N + 1).fill('')];
  c.inherits_group = Array(N + 2).fill('');
  return c;
}

/**
 * @param partes [{nombre, hex, vert, tri}] una por bobina, en orden de AMS
 * @param miniatura Uint8Array PNG
 */
export async function proyecto3mf({ titulo, partes, h, impresora, ancho, alto, miniatura, columnas }) {
  const lugar = ubicar(impresora, ancho, alto, coloresPorCapa(columnas), h);
  const ob = partes.length + 1;
  return escribir3mf({
    titulo, mallas: partes, impresora, miniatura, config: configProyecto(impresora, partes, h, lugar),
    objetos: [{ id: ob, nombre: titulo, x: lugar.x, y: lugar.y, cama: 1, partes: partes.map((p, i) => ({ malla: i + 1, nombre: p.nombre, bobina: i + 1 })) }],
  });
}

/**
 * Proyecto con una cama por pieza, cada una de un solo color: no hay purga.
 * @param piezas [{nombre, hex, filamento, vert, tri}]
 */
export async function proyectoCamas({ titulo, piezas, h, impresora, miniatura }) {
  const bobinas = [];
  const cual = piezas.map((p) => {
    let i = bobinas.findIndex((b) => b.hex === p.hex);
    if (i < 0) i = bobinas.push({ hex: p.hex }) - 1;
    return i + 1;
  });
  // Bambu Studio acomoda las camas en una grilla, con un quinto de cama de aire
  const cols = Math.ceil(Math.sqrt(piezas.length)), { ancho, fondo } = impresora;
  return escribir3mf({
    titulo, mallas: piezas, impresora, miniatura,
    config: configProyecto(impresora, bobinas, h, { torre: false, torreX: 15, torreY: 15 }, false),
    objetos: piezas.map((p, i) => ({
      id: piezas.length + 1 + i, nombre: p.nombre, cama: i + 1,
      x: ancho / 2 + (i % cols) * ancho * 1.2, y: fondo / 2 - Math.floor(i / cols) * fondo * 1.2,
      partes: [{ malla: i + 1, nombre: p.nombre, bobina: cual[i] }],
    })),
  });
}

/**
 * Un objeto de varias piezas ya ubicadas (chopps, parches, dibujos en relieve).
 * Donde dos se pisan gana la última. Las del mismo color comparten bobina.
 * @param piezas [{nombre, hex, vert, tri, tipo}]  tipo: 'negativa' ahueca a las demás
 *   y 'aparte' no cuenta para la torre: es el asa, que se pinta en el laminador
 * @param sueltas [{nombre, hex, vert, tri, ancho, fondo}] piezas acostadas y centradas, que van en otra cama
 */
export async function objeto3mf({ titulo, piezas, h, primera = 0.2, impresora, miniatura, soportes = false, sueltas = [] }) {
  const bobinas = [], caja = [Infinity, Infinity, -Infinity, -Infinity], tramos = [];
  let piso = Infinity;
  const cual = piezas.map((p) => {
    if (p.tipo === 'negativa') return 1;
    let i = bobinas.findIndex((b) => b.hex === p.hex.toUpperCase()), z0 = Infinity, z1 = -Infinity;
    if (i < 0) i = bobinas.push({ hex: p.hex.toUpperCase() }) - 1;
    for (let k = 0; k < p.vert.length; k += 3) {
      caja[0] = Math.min(caja[0], p.vert[k]); caja[2] = Math.max(caja[2], p.vert[k]);
      caja[1] = Math.min(caja[1], p.vert[k + 1]); caja[3] = Math.max(caja[3], p.vert[k + 1]);
      z0 = Math.min(z0, p.vert[k + 2]); z1 = Math.max(z1, p.vert[k + 2]);
    }
    piso = Math.min(piso, z0);
    if (p.tipo !== 'aparte') tramos.push([{ z0, z1, parte: i }]);
    return i + 1;
  });
  const ancho = caja[2] - caja[0], alto = caja[3] - caja[1], cx = (caja[0] + caja[2]) / 2, cy = (caja[1] + caja[3]) / 2;
  const mallas = piezas.map((p) => ({ ...p, vert: Float32Array.from(p.vert, (v, k) => v - [cx, cy, piso][k % 3]) }));
  const porCapa = coloresPorCapa(tramos), lugar = ubicar(impresora, ancho, alto, porCapa, h);
  // Si cada capa es de un solo color no hace falta torre: va centrado y sin ella
  if (porCapa < 2) Object.assign(lugar, { torre: false, x: impresora.ancho / 2, y: impresora.fondo / 2 });
  const cualSuelta = sueltas.map(({ hex }) => {
    const i = bobinas.findIndex((b) => b.hex === hex.toUpperCase());
    return (i < 0 ? bobinas.push({ hex: hex.toUpperCase() }) - 1 : i) + 1;
  });
  const config = configProyecto(impresora, bobinas, h, lugar, false, primera);
  // sólo desde la cama: apoyados en la pieza dejarían marca
  if (soportes) Object.assign(config, { enable_support: '1', support_type: 'tree(auto)', support_on_build_plate_only: '1' });
  const total = piezas.length + sueltas.length, enCama = enFilas(sueltas, impresora);
  const blob = await escribir3mf({
    titulo, mallas: [...mallas, ...sueltas], impresora, miniatura, config,
    objetos: [{ id: total + 1, nombre: titulo, x: lugar.x, y: lugar.y, cama: 1, partes: piezas.map((p, i) => ({ malla: i + 1, nombre: p.nombre, bobina: cual[i], tipo: p.tipo })) },
    ...sueltas.map((p, i) => ({ id: total + 2 + i, nombre: p.nombre, ...enCama[i], partes: [{ malla: piezas.length + 1 + i, nombre: p.nombre, bobina: cualSuelta[i] }] }))],
  });
  return {
    blob, bobinas: bobinas.length, torre: lugar.torre, entra: ancho <= impresora.ancho && alto <= impresora.fondo,
    entranSueltas: sueltas.every((p) => p.ancho <= impresora.ancho - 10 && p.fondo <= impresora.fondo - 10),
  };
}

/** Acomoda piezas en filas desde la cama 2 en adelante. */
export function enFilas(piezas, { ancho, fondo }, aire = 6) {
  if (!piezas.length) return [];
  const A = Math.max(...piezas.map((p) => p.ancho)), F = Math.max(...piezas.map((p) => p.fondo));
  const cols = Math.max(1, Math.floor((ancho - 10 + aire) / (A + aire))), filas = Math.max(1, Math.floor((fondo - 10 + aire) / (F + aire)));
  const camas = 1 + Math.ceil(piezas.length / (cols * filas)), lado = Math.ceil(Math.sqrt(camas));
  return piezas.map((_, i) => {
    const c = 1 + Math.floor(i / (cols * filas)), k = i % (cols * filas), n = Math.min(cols * filas, piezas.length - (c - 1) * cols * filas);
    const nc = Math.min(cols, n), nf = Math.ceil(n / cols);
    return {
      cama: c + 1,
      // Bambu Studio acomoda las camas en una grilla, con un quinto de cama de aire
      x: ancho / 2 + (c % lado) * ancho * 1.2 + ((k % cols) - (nc - 1) / 2) * (A + aire),
      y: fondo / 2 - Math.floor(c / lado) * fondo * 1.2 + (Math.floor(k / cols) - (nf - 1) / 2) * (F + aire),
    };
  });
}

/** @param objetos [{id, nombre, x, y, cama, partes: [{malla, nombre, bobina}]}] */
function escribir3mf({ titulo, mallas, objetos, impresora, miniatura, config }) {
  const modelo = [];
  let t = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="es" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
<metadata name="Application">BambuStudio-${impresora.config.normal.fijo.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">${xml(titulo)}</metadata>
<resources>`;
  const poner = (s) => { t += s; if (t.length > 1 << 18) { modelo.push(enc.encode(t)); t = ''; } };
  mallas.forEach(({ vert, tri }, i) => {
    poner(`<object id="${i + 1}" type="model"><mesh><vertices>\n`);
    for (let k = 0; k < vert.length; k += 3) poner(`<vertex x="${num(vert[k])}" y="${num(vert[k + 1])}" z="${num(vert[k + 2])}"/>\n`);
    poner('</vertices><triangles>\n');
    for (let k = 0; k < tri.length; k += 3) poner(`<triangle v1="${tri[k]}" v2="${tri[k + 1]}" v3="${tri[k + 2]}"/>\n`);
    poner('</triangles></mesh></object>');
  });
  const I = '1 0 0 0 1 0 0 0 1';
  poner(`${objetos.map((o) => `<object id="${o.id}" type="model"><components>${o.partes.map((p) => `<component objectid="${p.malla}" transform="${I} 0 0 0"/>`).join('')}</components></object>`).join('')}</resources>
<build>${objetos.map((o) => `<item objectid="${o.id}" transform="${I} ${num(o.x)} ${num(o.y)} 0" printable="1"/>`).join('')}</build></model>`);
  modelo.push(enc.encode(t));

  const ajustes = `<?xml version="1.0" encoding="UTF-8"?>
<config>${objetos.map((o) => `<object id="${o.id}"><metadata key="name" value="${xml(o.nombre)}"/><metadata key="extruder" value="${o.partes[0].bobina}"/>${o.partes.map((p) => `
<part id="${p.malla}" subtype="${p.tipo === 'negativa' ? 'negative_part' : 'normal_part'}"><metadata key="name" value="${xml(p.nombre)}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><metadata key="extruder" value="${p.bobina}"/><mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/></part>`).join('')}
</object>`).join('\n')}
${[...new Set(objetos.map((o) => o.cama))].map((c) => [c, objetos.filter((o) => o.cama === c)]).map(([c, l]) => `<plate><metadata key="plater_id" value="${c}"/><metadata key="plater_name" value="${objetos.length > 1 ? xml(l[0].nombre) : ''}"/><metadata key="locked" value="false"/>${c === 1 ? '<metadata key="thumbnail_file" value="Metadata/plate_1.png"/>' : ''}
${l.map((o) => `<model_instance><metadata key="object_id" value="${o.id}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${100 + objetos.indexOf(o) + 1}"/></model_instance>`).join('')}</plate>`).join('\n')}</config>`;

  const texto = (nombre, s) => ({ nombre, trozos: [enc.encode(s)] });
  return armarZip([
    texto('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="png" ContentType="image/png"/></Types>`),
    texto('_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/><Relationship Target="/Metadata/plate_1.png" Id="rel-2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/></Relationships>`),
    { nombre: '3D/3dmodel.model', trozos: modelo },
    texto('Metadata/model_settings.config', ajustes),
    texto('Metadata/project_settings.config', JSON.stringify(config, null, 1)),
    { nombre: 'Metadata/plate_1.png', trozos: [miniatura] },
  ]);
}
