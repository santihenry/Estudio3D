// Puente entre las geometrías de three.js y el escritor de 3MF: lo usan Chopps,
// Parches y Vectorizar.

const CLAVE = 'ryhen.impresora';
const perfiles = fetch(new URL('../../datos/perfiles.json', import.meta.url)).then((r) => r.json());

/** Llena un <select> de impresoras y recuerda la elegida para todas las herramientas. */
export async function selectorImpresora(sel) {
  const { impresoras } = await perfiles;
  sel.replaceChildren(...Object.entries(impresoras).map(([id, i]) => new Option(`${i.nombre} · ${i.ancho} × ${i.fondo} mm`, id)));
  let id = null;
  try { id = localStorage.getItem(CLAVE); } catch { /* sin permiso: va la primera */ }
  if (impresoras[id]) sel.value = id;
  sel.addEventListener('change', () => { try { localStorage.setItem(CLAVE, sel.value); } catch { /* no es grave */ } });
}

/**
 * Vértices sin repetir: three.js los trae sueltos por cara y así Bambu Studio
 * vería la malla abierta. Se redondea igual que al escribir el archivo.
 */
export function soldar(geo) {
  const p = geo.attributes.position, idx = geo.index, n = idx ? idx.count : p.count;
  const vistos = new Map(), vert = [], tri = [];
  const id = (i) => {
    const c = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1000) / 1000 + 0), k = c.join();
    let v = vistos.get(k);
    if (v === undefined) { v = vert.length / 3; vistos.set(k, v); vert.push(...c); }
    return v;
  };
  const cual = Int32Array.from({ length: p.count }, (_, i) => id(i));
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => cual[idx ? idx.getX(i + k) : i + k]);
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  return { vert: Float32Array.from(vert), tri: Uint32Array.from(tri) };
}

/** Un canvas cualquiera a PNG cuadrado de 512, para la vista previa del archivo. */
export async function miniatura(lienzo) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const f = 500 / Math.max(lienzo.width, lienzo.height), w = lienzo.width * f, h = lienzo.height * f;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(lienzo, 256 - w / 2, 256 - h / 2, w, h);
  const blob = await new Promise((si) => c.toBlob(si, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * @param op {titulo, piezas: [{nombre, hex, geo, tipo}], h, primera, impresora: id, miniatura}
 * @returns {blob, bobinas, torre, entra}
 */
export async function armar3mf({ piezas, impresora, h = 0.2, ...op }) {
  const { impresoras } = await perfiles, imp = impresoras[impresora] || Object.values(impresoras)[0];
  const datos = {
    ...op, impresora: imp, h: Math.round(Math.max(0.08, Math.min(0.28, h)) * 100) / 100,
    piezas: piezas.map(({ geo, ...p }) => ({ ...p, ...soldar(geo) })).filter((p) => p.tri.length),
  };
  const obrero = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' });
  try {
    return await new Promise((si, no) => {
      obrero.onmessage = ({ data }) => ('error' in data ? no(new Error(data.error)) : si({ ...data.ok, impresora: imp.nombre }));
      obrero.onerror = (e) => no(new Error(e.message || 'no arrancó el procesador'));
      obrero.postMessage({ id: 1, tarea: 'objeto3mf', datos });
    });
  } finally { obrero.terminate(); }
}
