// Todo lo pesado corre acá para no congelar la página.

import { recomendar, forjar, segmentar, muestras } from './motor.js';
import { mallasPorParte, mallaVista } from './malla.js';
import { proyecto3mf, proyectoCamas, objeto3mf, stl, armarZip } from './exportar.js';
import { colorearCuadro, armarCuadro } from './laminas.js';
import { vectorizar } from './vector.js';

const tareas = {
  recomendar,
  forjar,
  muestras,
  segmentar,
  colorearCuadro,
  armarCuadro,
  vectorizar,
  objeto3mf,
  vista: (e) => mallaVista(e.cls, e.W, e.H, e.celda, e.clases),
  async exportar(e) {
    const mallas = mallasPorParte(e.cls, e.W, e.H, e.celda, e.columnas, e.partes.length);
    // Un filamento puede no haber quedado en ninguna celda
    const partes = e.partes.map((p, i) => ({ ...p, ...mallas[i] })).filter((p) => p.tri.length);
    const triangulos = partes.reduce((s, p) => s + p.tri.length / 3, 0);
    let blob;
    if (e.formato === '3mf') {
      blob = await proyecto3mf({ ...e, partes });
    } else {
      const guia = { nombre: 'guia.txt', trozos: [new TextEncoder().encode(e.guia)] };
      const stls = e.formato === 'stl-unico'
        ? [{ nombre: e.archivo + '.stl', trozos: [stl(partes)] }]
        : partes.map((p, i) => ({ nombre: `${e.archivo}_${i + 1}_${p.hex.slice(1)}.stl`, trozos: [stl([p])] }));
      blob = await armarZip([...stls, guia]);
    }
    return { blob, triangulos };
  },
  async exportarCuadro(e) {
    const triangulos = e.piezas.reduce((s, p) => s + p.tri.length / 3, 0);
    const blob = e.formato === '3mf' ? await proyectoCamas(e) : await armarZip([
      ...e.piezas.map((p) => ({ nombre: p.archivo + '.stl', trozos: [stl([p])] })),
      { nombre: 'guia.txt', trozos: [new TextEncoder().encode(e.guia)] },
    ]);
    return { blob, triangulos };
  },
};

self.onmessage = async ({ data: { id, tarea, datos } }) => {
  try {
    self.postMessage({ id, ok: await tareas[tarea](datos) });
  } catch (err) {
    self.postMessage({ id, error: err.message || String(err) });
  }
};
