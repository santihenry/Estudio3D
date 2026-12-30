// Instructivo de cambio de color por capas: en qué capa va cada color, para
// imprimir el vaso de una sola pieza cambiando el filamento a mano o con AMS.
// Sale en un PDF de texto, armado acá mismo sin librerías.

import { asaCuelga } from "./asas.js";
import { ROLES, alturaTotal } from "./params.js";
import { perfil } from "./geometria.js";

// ---------------------------------------------------------------- cuentas

/**
 * Los tramos de color de abajo hacia arriba, con su primera y última capa.
 * Una capa lleva el color que ocupa su mitad.
 */
export function tramosDeColor(P) {
  const { anillos, tiras } = perfil(P, 4, null);
  const color = (i) => String(P.colores[ROLES[tiras[i]]]).toLowerCase();
  const h = P.capa;
  const h1 = P.primeraCapa;
  const altura = alturaTotal(P);
  const capas = Math.max(1, Math.round((altura - h1) / h) + 1);

  const tramos = [];
  for (let i = 0; i < tiras.length; i++) {
    const hex = color(i);
    if (tramos.length && tramos[tramos.length - 1].hex === hex) continue;
    const z = anillos[i].z;
    const desde = i === 0 ? 1 : Math.max(2, Math.floor((z - h1) / h + 1.5 + 1e-6) + 1);
    tramos.push({ hex, desde });
  }
  // un tramo más fino que una capa no llega a imprimirse
  const buenos = [];
  tramos.forEach((t, i) => {
    const sig = tramos[i + 1];
    if ((sig && sig.desde <= t.desde) || t.desde > capas) return;
    if (buenos.length && buenos[buenos.length - 1].hex === t.hex) return;
    buenos.push(t);
  });
  buenos.forEach((t, i) => {
    t.hasta = i + 1 < buenos.length ? buenos[i + 1].desde - 1 : capas;
    // la altura que muestra el slicer es la del techo de la capa
    t.z = h1 + (t.desde - 1) * h;
    t.z0 = t.desde === 1 ? 0 : t.z - h;
    t.z1 = i + 1 < buenos.length ? h1 + (t.hasta - 1) * h : altura;
    t.nombre = nombreDeColor(t.hex);
  });
  return { tramos: buenos, capas, altura };
}

const NOMBRES = [
  ["Blanco", "#ffffff"], ["Blanco", "#ecebe6"], ["Gris claro", "#c4c8ce"], ["Gris", "#8a8f98"],
  ["Gris oscuro", "#4a4e55"], ["Negro", "#14161a"], ["Rojo", "#d0202a"], ["Rojo oscuro", "#7d1a20"],
  ["Bordó", "#5a1020"], ["Naranja", "#f07a1a"], ["Marrón", "#6b4226"], ["Dorado", "#c99a2e"],
  ["Beige", "#dcc9a0"], ["Amarillo", "#f5d922"], ["Amarillo claro", "#e6e67a"], ["Verde claro", "#7cc95a"],
  ["Verde", "#1f9a48"], ["Verde oscuro", "#0f4a22"], ["Turquesa", "#1fb5a8"], ["Celeste", "#6ab8e6"],
  ["Azul", "#1450c8"], ["Azul oscuro", "#0b1a3f"], ["Violeta", "#6a35a8"], ["Rosa", "#f19ac0"], ["Fucsia", "#d62a86"],
];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);

export function nombreDeColor(hex) {
  const a = rgb(hex);
  let mejor = NOMBRES[0];
  let d0 = Infinity;
  for (const n of NOMBRES) {
    const b = rgb(n[1]);
    const rm = (a[0] + b[0]) / 2;
    const [r, g, z] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const d = (2 + rm / 256) * r * r + 4 * g * g + (2 + (255 - rm) / 256) * z * z;
    if (d < d0) { d0 = d; mejor = n; }
  }
  return mejor[0];
}

/** Escudos y textos de otro color que su franja: eso no sale cambiando por capa. */
function calcasDeOtroColor(P, tramos) {
  return P.calcas.filter((c) => {
    const t = tramos.find((x) => c.z >= x.z0 && c.z < x.z1);
    return c.svgColores || !t || String(P.colores[c.rol]).toLowerCase() !== t.hex;
  }).length;
}

// ---------------------------------------------------------------- pdf

const ANCHO = 595;
const ALTO = 842;
const MARGEN = 42;

const regla = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
function medir(txt, cuerpo, negrita) {
  regla.font = `${negrita ? "bold " : ""}100px Helvetica, Arial, sans-serif`;
  return (regla.measureText(txt).width * cuerpo) / 100;
}

function pagina() {
  let s = "";
  const n = (v) => v.toFixed(2);
  const col = (hex) => rgb(hex).map((v) => (v / 255).toFixed(3)).join(" ");
  // las coordenadas entran desde arriba, como en pantalla
  return {
    texto(x, y, txt, cuerpo, { negrita, hex = "#1b1e25", der } = {}) {
      const x0 = der ? x - medir(txt, cuerpo, negrita) : x;
      const t = txt.replace(/[\\()]/g, "\\$&");
      s += `BT /${negrita ? "B" : "N"} ${cuerpo} Tf ${col(hex)} rg ${n(x0)} ${n(ALTO - y)} Td (${t}) Tj ET\n`;
    },
    parrafo(x, y, ancho, txt, cuerpo, op) {
      let linea = "";
      for (const p of txt.split(" ")) {
        const prueba = linea ? `${linea} ${p}` : p;
        if (linea && medir(prueba, cuerpo, op && op.negrita) > ancho) {
          this.texto(x, y, linea, cuerpo, op);
          y += cuerpo * 1.38;
          linea = p;
        } else linea = prueba;
      }
      this.texto(x, y, linea, cuerpo, op);
      return y + cuerpo * 1.38;
    },
    caja(x, y, w, h, hex, borde) {
      s += `${col(hex)} rg ${n(x)} ${n(ALTO - y - h)} ${n(w)} ${n(h)} re f\n`;
      if (borde) s += `0.6 w ${col(borde)} RG ${n(x)} ${n(ALTO - y - h)} ${n(w)} ${n(h)} re S\n`;
    },
    linea(x0, y0, x1, y1, hex) {
      s += `0.6 w ${col(hex)} RG ${n(x0)} ${n(ALTO - y0)} m ${n(x1)} ${n(ALTO - y1)} l S\n`;
    },
    foto(x, y, w, h) { s += `q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(ALTO - y - h)} cm /F Do Q\n`; },
    fin: () => s,
  };
}

// el PDF guarda el texto en Latin-1: un byte por letra
const bytes = (s) => Uint8Array.from(s, (c) => (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 63));

function armarPdf(paginas, foto) {
  const trozos = [];
  const inicio = [];
  let largo = 0;
  const poner = (b) => { trozos.push(b); largo += b.length; };
  const objeto = (cab, datos) => {
    inicio.push(largo);
    poner(bytes(`${inicio.length} 0 obj\n${cab}\n`));
    if (datos) { poner(bytes("stream\n")); poner(datos); poner(bytes("\nendstream\n")); }
    poner(bytes("endobj\n"));
  };
  poner(bytes("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n"));
  const hijos = paginas.map((_, i) => `${6 + i * 2} 0 R`).join(" ");
  objeto("<< /Type /Catalog /Pages 2 0 R >>");
  objeto(`<< /Type /Pages /Kids [${hijos}] /Count ${paginas.length} >>`);
  objeto("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objeto("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  objeto(`<< /Type /XObject /Subtype /Image /Width ${foto.ancho} /Height ${foto.alto} /ColorSpace /DeviceRGB`
    + ` /BitsPerComponent 8 /Filter /DCTDecode /Length ${foto.datos.length} >>`, foto.datos);
  paginas.forEach((p, i) => {
    objeto(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Contents ${7 + i * 2} 0 R`
      + " /Resources << /Font << /N 3 0 R /B 4 0 R >> /XObject << /F 5 0 R >> >> >>");
    const c = bytes(p.fin());
    objeto(`<< /Length ${c.length} >>`, c);
  });
  const xref = largo;
  poner(bytes(`xref\n0 ${inicio.length + 1}\n0000000000 65535 f \n`
    + inicio.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
    + `trailer\n<< /Size ${inicio.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));
  const todo = new Uint8Array(largo);
  let o = 0;
  for (const t of trozos) { todo.set(t, o); o += t.length; }
  return todo;
}

const mm = (v, d = 2) => v.toFixed(d).replace(".", ",");

/** @param foto {ancho, alto, datos} JPEG del vaso */
export function pdfInstructivo(P, foto) {
  const { tramos, capas, altura } = tramosDeColor(P);
  const cambios = tramos.length - 1;
  const paginas = [];
  const nueva = () => { const q = pagina(); paginas.push(q); return q; };
  let g = nueva();
  const gris = "#5c6470";

  g.texto(MARGEN, 58, "Cambio de color por capas", 22, { negrita: true });
  g.texto(MARGEN, 78, `Chopp de ${mm(altura, 1)} mm de alto · ${capas} capas · ${cambios} `
    + (cambios === 1 ? "cambio" : "cambios"), 11, { hex: gris });

  // lo que tiene que coincidir para que los números sirvan
  g.caja(MARGEN, 92, ANCHO - 2 * MARGEN, 40, "#eef3f8");
  g.texto(MARGEN + 12, 109, `Altura de capa ${mm(P.capa)} mm · Primera capa ${mm(P.primeraCapa)} mm`, 12, { negrita: true });
  g.texto(MARGEN + 12, 124, "Laminá con estos valores, sin escalar y sin altura de capa variable.", 10, { hex: gris });

  // foto y diagrama, con la misma escala vertical entre franjas y capas
  const arriba = 150;
  const fh = 230;
  const fw = (fh * foto.ancho) / foto.alto;
  g.foto(MARGEN, arriba, fw, fh);
  const bx = MARGEN + fw + 24;
  const yDe = (z) => arriba + 10 + (fh - 20) * (1 - z / altura);
  let yLibre = Infinity;
  for (const t of tramos) {
    g.caja(bx, yDe(t.z1), 46, yDe(t.z0) - yDe(t.z1), t.hex, "#9aa3af");
  }
  tramos.forEach((t, i) => {
    if (!i) return;
    const y = yDe(t.z0);
    // las etiquetas se corren para no pisarse
    yLibre = Math.min(y, yLibre - 11);
    g.linea(bx + 46, y, bx + 62, yLibre, "#9aa3af");
    g.texto(bx + 66, yLibre + 3, `Capa ${t.desde} · ${t.nombre}`, 9);
  });

  // tabla
  const X = { n: MARGEN + 6, color: MARGEN + 30, capa: 330, z: 430, hasta: ANCHO - MARGEN - 6 };
  const cabecera = (y) => {
    g.caja(MARGEN, y, ANCHO - 2 * MARGEN, 20, "#14233a");
    const op = { negrita: true, hex: "#ffffff" };
    g.texto(X.n, y + 14, "#", 9.5, op);
    g.texto(X.color, y + 14, "Color", 9.5, op);
    g.texto(X.capa, y + 14, "Empieza en capa", 9.5, { ...op, der: true });
    g.texto(X.z, y + 14, "Altura (mm)", 9.5, { ...op, der: true });
    g.texto(X.hasta, y + 14, "Hasta capa", 9.5, { ...op, der: true });
    return y + 20;
  };
  let y = cabecera(arriba + fh + 16);
  const fila = tramos.length > 9 ? 17 : 20;   // para que entre en una hoja
  tramos.forEach((t, i) => {
    if (y > ALTO - 70) { g = nueva(); y = cabecera(MARGEN); }
    if (i % 2) g.caja(MARGEN, y, ANCHO - 2 * MARGEN, fila, "#f5f7f9");
    g.texto(X.n, y + fila - 5.5, String(i + 1), 10, { hex: gris });
    g.caja(X.color, y + 3, 22, fila - 6, t.hex, "#9aa3af");
    g.texto(X.color + 30, y + fila - 5.5, t.nombre, 10.5, { negrita: true });
    g.texto(X.color + 36 + medir(t.nombre, 10.5, true), y + fila - 5.5, t.hex, 9, { hex: gris });
    g.texto(X.capa, y + fila - 5.5, i ? String(t.desde) : "1 (inicio)", 11, { negrita: true, der: true });
    g.texto(X.z, y + fila - 5.5, mm(t.z), 10.5, { der: true });
    g.texto(X.hasta, y + fila - 5.5, String(t.hasta), 10.5, { der: true });
    y += fila;
  });
  y += 20;

  const pasos = [
    "Abrí el STL del chopp en Bambu Studio y cargá el negativo del vaso como pieza negativa.",
    `Laminá y fijate que diga ${capas} capas. Si no coincide, guiate por la columna de altura.`,
    `En la vista previa, llevá la barra vertical de la derecha a la capa ${tramos[1] ? tramos[1].desde : 2}. Clic derecho `
      + "en el control de la barra: Cambiar filamento si tenés AMS, o Agregar pausa si cambiás a mano.",
    "Repetí en cada capa de la tabla y volvé a laminar.",
    `Empezá con ${tramos[0].nombre.toLowerCase()}. En cada pausa, cambiá el rollo y purgá hasta que salga limpio.`,
  ];
  const notas = [];
  if (P.asa) notas.push("El asa se imprime a la vez que el cuerpo: sale con las mismas franjas."
    + (asaCuelga(P) ? " Si usás el STL, activá los soportes para el brazo de abajo." : ""));
  if (P.verticales.activas) {
    notas.push(P.verticales.aparte
      ? "Las bandas verticales son piezas aparte: imprimilas acostadas, de su color, y pegalas en el calado."
      : "Las bandas verticales de otro color no salen cambiando por capas: usá el 3MF con AMS, o hacelas como pieza aparte.");
  }
  const otras = calcasDeOtroColor(P, tramos);
  if (otras) {
    notas.push(`Hay ${otras} ${otras === 1 ? "escudo o texto" : "escudos o textos"} de otro color que su franja. `
      + "Cambiando por capas salen del color de la franja: para que tengan el suyo, usá el STL por color con AMS.");
  }
  const alto = 18 + (pasos.length + 1) * 17.5 + notas.length * 32;
  if (y + alto > ALTO - 24) { g = nueva(); y = MARGEN + 14; }
  g.texto(MARGEN, y, "Cómo hacerlo", 13, { negrita: true });
  y += 18;
  pasos.forEach((p, i) => {
    g.texto(MARGEN, y, `${i + 1}.`, 10.5, { negrita: true });
    y = g.parrafo(MARGEN + 18, y, ANCHO - 2 * MARGEN - 18, p, 10.5) + 3;
  });
  y += 4;
  for (const t of notas) y = g.parrafo(MARGEN, y, ANCHO - 2 * MARGEN, `Ojo: ${t}`, 10.5, { hex: "#7a4a00" }) + 3;

  return armarPdf(paginas, foto);
}
