// Los ajustes del peine: valores de arranque, límites y cómo se muestran.
// Todo en milímetros salvo donde se aclara.

import { PATRONES } from './patrones.js';

export const DEFECTO = {
  // medidas
  largo: 200, alto: 60, espesor: 4, esquina: 2,
  // calce
  montaje: 'canal', vidrio: 6, holgura: 0.4, frente: 15, dorso: 15, pared: 3, techo: 3, chaflan: 1.5, lado: 'centro',
  pestana: 6, refuerzo: 3, cuerpo: 'entero', guia: 6, luzGuia: 0.3,
  // rejilla
  patron: 'ranuras', hueco: 4, barra: 5, redondeo: 100, angulo: 25, largoHueco: 18, amplitud: 3, onda: 25, travesanos: 0, semilla: 1,
  abierto: false, cortar: false,
  // marco
  marcoSup: 5, marcoInf: 4, marcoLat: 5,
  // contrafuertes
  nervios: 0, nervioAncho: 4, nervioSale: 5,
  // impresión
  impresora: 'a1', material: 'petg', orientacion: 'parado', tramos: 0, union: 'encastre', juego: 0.3, color: '#8A98A8',
  nombre: '',
};

const canal = (p) => p.montaje === 'canal', ele = (p) => p.montaje === 'ele', sobreVidrio = (p) => p.montaje !== 'plano';
/** Canal y rejilla en piezas distintas: la rejilla va acostada y el canal parado. */
export const separada = (p) => canal(p) && p.cuerpo === 'separado';
export const acostada = (p) => separada(p) || p.orientacion === 'acostado';
const es = (...lista) => (p) => lista.includes(p.patron);
const RANURAS = ['ranuras', 'inclinadas', 'ondas', 'zigzag'];

/** Los que aceptan dientes abiertos arriba. */
export const puedeAbrir = es(...RANURAS);

/** Campos numéricos y opciones, por sección del panel. `si` dice cuándo se ven. */
export const CAMPOS = {
  medidas: [
    { k: 'largo', t: 'Largo total', min: 20, max: 1500, paso: 1, tope: 600 },
    { k: 'tramos', t: 'Dividir en partes', opciones: { 0: 'Automático, según la impresora', 1: 'De una pieza', 2: '2 partes', 3: '3 partes', 4: '4 partes', 5: '5 partes', 6: '6 partes', 7: '7 partes', 8: '8 partes', 9: '9 partes', 10: '10 partes' }, num: true, ayuda: () => 'Si es más largo que la cama, se parte solo en tramos iguales.' },
    { k: 'union', t: 'Unión entre partes', opciones: { encastre: 'Con encastre', machihembrada: 'Machihembrada', solapada: 'Solapada', tope: 'A tope' }, si: (p, n) => n > 1, ayuda: (p) => (p.union === 'tope' ? '' : p.union === 'machihembrada' ? 'Un filo entra en una ranura: ninguna parte se va para adelante ni para atrás. Se arma de costado.' : p.union === 'solapada' ? 'Cada parte se afina a la mitad y se montan. Es la que más superficie da para pegar.' : !acostada(p) ? 'Lengüeta que las alinea, sin soportes. No las traba: las sostiene el vidrio, o una gota de pegamento.' : 'Cola de milano: quedan trabadas entre sí.') },
    { k: 'juego', t: 'Luz entre partes', min: 0.1, max: 3, paso: 0.05, tope: 1, si: (p, n) => n > 1, ayuda: () => 'Con 0,3 debería entrar a mano. Si queda duro, subila.' },
    { k: 'alto', t: 'Alto de la rejilla', min: 15, max: 300, paso: 1, tope: 200, ayuda: (p) => (sobreVidrio(p) ? 'Desde el borde del vidrio hacia arriba.' : 'De punta a punta.') },
    { k: 'espesor', t: 'Espesor de la placa', min: 1.2, max: 12, paso: 0.2 },
    { k: 'esquina', t: 'Redondeo de las esquinas', min: 0, max: 20, paso: 0.5 },
  ],
  calce: [
    { k: 'montaje', t: 'Cómo se sujeta', opciones: { canal: 'Canal en U sobre el vidrio', ele: 'En L, pegada sobre el canto del vidrio', plano: 'Placa plana, para pegar o encastrar' } },
    { k: 'cuerpo', t: 'Canal y rejilla', opciones: { entero: 'En una sola pieza', separado: 'Por separado' }, si: canal, ayuda: (p) => (separada(p) ? 'La rejilla entra en una guía arriba del canal. Se imprime acostada, que la hace más resistente.' : '') },
    { k: 'guia', t: 'Alto de la guía', min: 3, max: 25, paso: 0.5, tope: 15, si: separada, ayuda: (p) => (p.marcoInf < p.guia ? 'Los huecos empiezan recién arriba de la guía.' : 'Cuánto entra la rejilla en el canal.') },
    { k: 'luzGuia', t: 'Luz de la guía', min: 0, max: 1, paso: 0.05, si: separada, ayuda: () => 'Lo que se le suma al espesor de la placa. Con 0,3 debería entrar a mano; para que no se salga, va una gota de pegamento.' },
    { k: 'vidrio', t: 'Espesor del vidrio', min: 2, max: 25, paso: 0.1, si: sobreVidrio, ayuda: () => 'Medilo con calibre: el de 6 mm suele medir un poco menos.' },
    { k: 'holgura', t: 'Holgura', min: 0, max: 2, paso: 0.05, si: canal, ayuda: () => 'Lo que se le suma al vidrio. Con 0,4 entra justo; si queda duro, subila.' },
    { k: 'frente', t: 'Cuánto baja adelante', min: 3, max: 80, paso: 0.5, si: canal },
    { k: 'dorso', t: 'Cuánto baja atrás', min: 3, max: 80, paso: 0.5, si: canal },
    { k: 'pared', t: 'Pared del canal', min: 1.2, max: 10, paso: 0.2, si: canal, ayuda: (p) => (separada(p) && p.pared < 5 ? 'Por separado, el canal es lo primero que cede ante un empujón: con 5 mm aguanta bastante más.' : '') },
    { k: 'pestana', t: 'Ancho de la pestaña', min: 4, max: 60, paso: 0.5, si: ele, ayuda: (p) => (p.pestana > p.vidrio + 0.01 ? 'Sobresale del vidrio.' : 'Lo que apoya y se pega sobre el canto del vidrio.') },
    { k: 'techo', t: 'Espesor sobre el vidrio', min: 1.2, max: 15, paso: 0.2, si: sobreVidrio },
    { k: 'refuerzo', t: 'Refuerzo de la esquina', min: 0, max: 20, paso: 0.5, si: ele, ayuda: (p) => (p.refuerzo > p.marcoInf ? 'Llega hasta donde empiezan los huecos: para uno más grande, subí el marco de abajo.' : 'Cuña a 45° entre la placa y la pestaña.') },
    { k: 'chaflan', t: 'Chaflán del canal', min: 0, max: 8, paso: 0.25, si: canal },
    { k: 'lado', t: 'Posición de la placa', opciones: { centro: 'Centrada en el vidrio', frente: 'Al ras adelante', dorso: 'Al ras atrás' }, si: sobreVidrio },
  ],
  rejilla: [
    { k: 'hueco', t: 'Tamaño del hueco', min: 1, max: 40, paso: 0.1, tope: 20, ayuda: () => 'Lo que puede pasar. Tiene que ser menor que el pez más chico.' },
    { k: 'barra', t: 'Material entre huecos', min: 0.8, max: 30, paso: 0.1, tope: 15 },
    { k: 'redondeo', t: 'Puntas redondeadas', min: 0, max: 100, paso: 5, u: '%', si: (p) => !['redondos', 'burbujas'].includes(p.patron) },
    { k: 'angulo', t: 'Inclinación', min: -60, max: 60, paso: 1, u: '°', si: es('inclinadas') },
    { k: 'largoHueco', t: 'Largo de cada hueco', min: 3, max: 120, paso: 0.5, tope: 60, si: es('ladrillos', 'espiga', 'capsulas') },
    { k: 'amplitud', t: 'Ancho de la onda', min: 0.5, max: 20, paso: 0.5, si: es('ondas', 'zigzag') },
    { k: 'onda', t: 'Largo de la onda', min: 6, max: 120, paso: 1, si: es('ondas', 'zigzag') },
    { k: 'travesanos', t: 'Travesaños de refuerzo', min: 0, max: 20, paso: 1, u: '', si: es(...RANURAS, 'horizontales', 'arcos') },
    { k: 'semilla', t: 'Variante', min: 1, max: 99, paso: 1, u: '', si: es('burbujas') },
    { k: 'abierto', t: 'Dientes abiertos arriba', tilde: true, si: puedeAbrir, ayuda: () => 'Sin marco superior, como un peine de verdad.' },
    { k: 'cortar', t: 'Llenar hasta el marco', tilde: true, si: (p) => !!PATRONES[p.patron]?.llena, ayuda: () => 'Corta los huecos del borde en vez de dejar sólo los enteros.' },
  ],
  marco: [
    { k: 'marcoSup', t: 'Arriba', min: 1, max: 60, paso: 0.5, tope: 30, si: (p) => !(p.abierto && puedeAbrir(p)) },
    { k: 'marcoInf', t: 'Abajo', min: 0, max: 100, paso: 0.5, tope: 50, ayuda: (p) => (sobreVidrio(p) ? 'Desde lo que apoya en el vidrio: sube el nivel del agua.' : '') },
    { k: 'marcoLat', t: 'A los costados', min: 1, max: 60, paso: 0.5, tope: 30 },
  ],
  refuerzo: [
    { k: 'nervios', t: 'Cantidad en cada parte', min: 0, max: 12, paso: 1, u: '', tope: 6, ayuda: (p) => (p.nervios ? 'Columnas macizas, más gruesas abajo. Tapan los huecos que pisan.' : 'Columnas que refuerzan la placa contra los empujones. Con 0 no lleva.') },
    { k: 'nervioAncho', t: 'Ancho', min: 2, max: 20, paso: 0.5, si: (p) => p.nervios > 0 },
    { k: 'nervioSale', t: 'Cuánto sale abajo', min: 1, max: 30, paso: 0.5, tope: 15, si: (p) => p.nervios > 0, ayuda: (p) => (sobreVidrio(p) ? 'Hasta donde llega el apoyo sobre el vidrio. Arriba termina en cero.' : 'Arriba termina en cero.') },
  ],
  impresion: [
    { k: 'orientacion', t: 'Posición en la cama', opciones: { parado: 'Parado, como va puesto', acostado: 'Acostado' }, si: (p) => !separada(p) },
  ],
};

/** Deja cualquier objeto guardado como un juego de ajustes válido. */
export function normalizar(crudo) {
  const p = { ...DEFECTO };
  for (const k of Object.keys(DEFECTO)) if (crudo && typeof crudo[k] === typeof DEFECTO[k] && !Number.isNaN(crudo[k])) p[k] = crudo[k];
  for (const c of Object.values(CAMPOS).flat()) {
    if (c.opciones) { if (!(p[c.k] in c.opciones)) p[c.k] = DEFECTO[c.k]; }
    else if (!c.tilde) p[c.k] = Math.max(c.min, Math.min(c.max, p[c.k]));
  }
  if (!/^#[0-9a-f]{6}$/i.test(p.color)) p.color = DEFECTO.color;
  return p;
}

/** El archivo de proyecto: los ajustes, con una marca para reconocerlo. */
export const aProyecto = (p) => JSON.stringify({ app: 'peines', version: 1, ajustes: p }, null, 1);

/** Los ajustes de un archivo de proyecto. Si no es de Peines, avisa y no devuelve nada. */
export function deProyecto(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { throw new Error('el archivo no es un proyecto guardado desde acá.'); }
  if (d?.app !== 'peines' || !d.ajustes || typeof d.ajustes !== 'object') throw new Error('no es un proyecto de Peines.');
  return normalizar(d.ajustes);
}
