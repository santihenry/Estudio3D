// La pecera de ejemplo donde se ve puesto el peine: vidrios, rebosadero, agua y
// caño de bajada. Sólo el hueco del rebosadero sale de los ajustes; el resto son
// medidas inventadas. No se exporta.
//
// Mismos ejes que el peine: z = 0 es el borde donde apoya, el frente es -y.

import * as THREE from 'three';
import { conCanal, medidas } from './peine.js';

const vidrio = new THREE.MeshBasicMaterial({ color: 0x8fdcf5, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
const canto = new THREE.LineBasicMaterial({ color: 0xa9e6fa, transparent: true, opacity: 0.55 });
const agua = new THREE.MeshBasicMaterial({ color: 0x2f9fd8, transparent: true, opacity: 0.2, depthWrite: false });
const caida = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
const mate = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
const arena = mate(0xb9a47c), mueble = mate(0x33475e), plastico = mate(0x55687c), pez = mate(0xf08a3c);

/** Caja de esquina a esquina. */
function caja(a, b) {
  const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

export function armarPecera(p) {
  const g = new THREE.Group(), m = medidas(p), e = p.vidrio;
  const pone = (geo, mat) => { const o = new THREE.Mesh(geo, mat); g.add(o); return o; };
  const placa = (a, b) => { const c = caja(a, b); pone(c, vidrio); g.add(new THREE.LineSegments(new THREE.EdgesGeometry(c), canto)); };

  const X = Math.max(900, p.largo + 400) / 2, frente = -350, fondo = 160, arriba = p.alto + 35;
  const piso = -Math.max(380, (conCanal(p) ? Math.max(p.frente, p.dorso) : 0) + 250);
  const B = p.largo / 2 + 12.5, hueco = p.largo / 2 + 1;   // ancho del rebosadero y del hueco, a medio lado
  const y0 = -e / 2, y1 = e / 2;

  // la pecera
  placa([-X, frente, piso], [X, frente + e, arriba]);
  placa([-X, fondo - e, piso], [X, fondo, arriba]);
  placa([-X, frente + e, piso], [-X + e, fondo - e, arriba]);
  placa([X - e, frente + e, piso], [X, fondo - e, arriba]);
  pone(caja([-X - 15, frente - 15, piso - 45], [X + 15, fondo + 15, piso]), mueble);

  // el rebosadero: pared con el hueco donde va el peine, y los dos costados
  placa([-B - e, y0, piso], [B + e, y1, 0]);
  for (const s of [-1, 1]) {
    const lado = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    let [a, b] = lado(hueco, B + e);
    placa([a, y0, 0], [b, y1, arriba]);
    [a, b] = lado(B, B + e);
    placa([a, y1, piso], [b, fondo - e, arriba]);
  }

  // el agua rodea al rebosadero; adentro está más baja
  const nivel = m.ventana.z + (p.alto - m.ventana.z - m.ventana.sup) * 0.4, abajo = piso * 0.5, x = X - e;
  const planta = new THREE.Shape([[-x, frente + e], [x, frente + e], [x, fondo - e], [B + e, fondo - e], [B + e, y0], [-B - e, y0], [-B - e, fondo - e], [-x, fondo - e]].map(([a, b]) => new THREE.Vector2(a, b)));
  const relleno = (alto) => new THREE.ExtrudeGeometry(planta, { depth: alto, bevelEnabled: false }).translate(0, 0, piso);
  pone(relleno(25), arena);
  pone(relleno(nivel - piso), agua);
  pone(caja([-B, y1, piso], [B, fondo - e, abajo]), agua);

  // el agua que pasa por la rejilla y cae del otro lado
  const L = p.largo / 2 - p.marcoLat, sale = Math.max(m.medio, m.y1) + 2, pts = [], idx = [];
  const N = 14, z0 = (m.ventana.z + nivel) / 2;
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = m.y1 + (sale + 28 - m.y1) * t, z = z0 - (z0 - abajo) * t * t;
    pts.push(-L, y, z, L, y, z);
    if (i < N) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const chorro = new THREE.BufferGeometry();
  chorro.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  chorro.setIndex(idx);
  pone(chorro, caida);

  // caño de bajada: el agua entra por arriba
  const largoCano = abajo - 12 - piso, r = Math.min(16, B / 3);
  pone(new THREE.CylinderGeometry(r, r, largoCano, 28, 1, true).rotateX(Math.PI / 2).translate(-B * 0.6, fondo - e - r - 25, piso + largoCano / 2), plastico).material.side = THREE.DoubleSide;

  // unos peces, para tener idea del tamaño
  for (const [px, py, pz, s] of [[-X * 0.45, -190, piso * 0.4, 1], [X * 0.3, -230, piso * 0.62, -1], [X * 0.55, -150, piso * 0.3, -1]]) {
    pone(new THREE.SphereGeometry(1, 20, 14).scale(24, 7, 12).translate(px, py, pz), pez);
    pone(new THREE.ConeGeometry(10, 18, 4).scale(1, 1, 0.25).rotateX(Math.PI / 2).rotateY(s * Math.PI / 2).translate(px - s * 28, py, pz), pez);
  }
  return g;
}
