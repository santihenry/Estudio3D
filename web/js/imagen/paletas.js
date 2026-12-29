// Paletas listas para ImageForge. Van de la base al último color, de oscuro a
// claro, con filamentos del catálogo y hasta 4 bobinas (un AMS).
//
// No buscan parecerse a la foto: reparten sus luces y sombras entre los colores.

import { masParecido, oklabDeHex } from './color.js';

const P = (id, nombre, ...filamentos) => ({ id, nombre, filamentos });

export const PALETAS = [
  P('grises', 'Grises', 'Black', 'Dark Gray', 'Gray', 'Jade White'),
  P('pizarra', 'Pizarra', 'Black', 'Blue Gray', 'Jade White'),
  P('byn', 'Blanco y negro', 'Black', 'Jade White'),
  P('sepia', 'Sepia', 'Black', 'Cocoa Brown', 'Caramel', 'Desert Tan'),
  P('cafe', 'Café con leche', 'Dark Chocolate', 'Dark Brown', 'Latte Brown', 'Ivory White'),
  P('dorado', 'Dorado', 'Black', 'Bronze', 'Gold', 'Beige'),
  P('noche', 'Noche', 'Black', 'Blue', 'Blue Gray', 'Jade White'),
  P('azul', 'Azul', 'Black', 'Blue', 'Cyan', 'Jade White'),
  P('oceano', 'Océano', 'Dark Blue', 'Cobalt Blue', 'Cyan', 'Ice Blue'),
  P('celeste', 'Celeste y blanco', 'Dark Blue', 'Marine Blue', 'Sky Blue', 'Ivory White'),
  P('turquesa', 'Turquesa', 'Black', 'Dark Blue', 'Turquoise', 'Jade White'),
  P('bosque', 'Bosque', 'Black', 'Dark Green', 'Grass Green', 'Apple Green'),
  P('verde', 'Verde vivo', 'Black', 'Mistletoe Green', 'Bambu Green', 'Bright Green'),
  P('violeta', 'Violeta', 'Black', 'Indigo Purple', 'Purple', 'Lilac Purple'),
  P('uva', 'Uva', 'Indigo Purple', 'Plum', 'Hot Pink', 'Sakura Pink'),
  P('chicle', 'Chicle', 'Purple', 'Magenta', 'Pink', 'Sakura Pink'),
  P('neon', 'Neón', 'Indigo Purple', 'Purple', 'Hot Pink', 'Yellow'),
  P('atardecer', 'Atardecer', 'Indigo Purple', 'Maroon Red', 'Orange', 'Sunflower Yellow'),
  P('fuego', 'Fuego', 'Black', 'Red', 'Orange', 'Yellow'),
  P('ambar', 'Ámbar', 'Black', 'Brown', 'Pumpkin Orange', 'Sunflower Yellow'),
  P('rojo', 'Rojo y blanco', 'Black', 'Maroon Red', 'Scarlet Red', 'Ivory White'),
  P('terracota', 'Terracota', 'Dark Chocolate', 'Terracotta', 'Mandarin Orange', 'Desert Tan'),
  P('azuloro', 'Azul y oro', 'Dark Blue', 'Cobalt Blue', 'Sunflower Yellow'),
  P('historieta', 'Historieta', 'Black', 'Red', 'Sunflower Yellow', 'Jade White'),
];

/** Capas para que cada color llegue a taparse, sin pasar el tope. */
export function repartirCapas(filamentos, h, maxCapas) {
  const capas = filamentos.map((f, i) => (i ? Math.max(1, Math.min(40, Math.round(f.cob / h))) : 0));
  const suma = () => capas.reduce((a, b) => a + b, 0);
  while (suma() > maxCapas) {
    const m = Math.max(...capas);
    if (m <= 1) break;
    capas[capas.lastIndexOf(m)]--;
  }
  return filamentos.map((f, i) => ({ ...f, capas: capas[i] }));
}

/**
 * Los filamentos de una paleta. Con `mios`, el más parecido de esos; null si
 * no hay con qué armarla.
 */
export function resolverPaleta(paleta, catalogo, mios = null) {
  const res = [];
  for (const en of paleta.filamentos) {
    const f = catalogo.find((x) => x.en === en);
    if (!f) return null;
    if (!mios) { res.push(f); continue; }
    const q = oklabDeHex(f.hex), m = mios.find((x) => x.id === f.id) || masParecido(q, mios);
    if (!m || res.some((x) => x.id === m.id || x.hex === m.hex)) return null;
    const r = oklabDeHex(m.hex);
    if (Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]) > 0.13) return null;
    res.push(m);
  }
  return res;
}
