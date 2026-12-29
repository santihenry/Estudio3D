// 3MF de Bambu Studio para Peines: un solo filamento, macizo, y varias piezas
// repartidas en una o más camas. Usa los perfiles de PETG y ASA de
// datos/perfiles-peine.json; el ZIP y el STL son los de siempre.

import { armarZip } from '../imagen/exportar.js';

const enc = new TextEncoder();

const xml = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const num = (v) => String(Math.round(v * 1000) / 1000);

/** Configuración de Bambu Studio para un solo filamento. */
function configProyecto(base, { hex, h, soportes, borde }) {
  const c = { ...base.fijo, ...base.porFilamento };
  c.filament_colour = [hex];
  if (c.filament_multi_colour) c.filament_multi_colour = [hex];
  c.flush_volumes_matrix = Array(base.matrices).fill('0');
  const cambios = {
    layer_height: String(h),
    sparse_infill_density: '100%', sparse_infill_pattern: 'zig-zag',
    enable_prime_tower: '0',
    // el canal cuelga sobre su otra pared, no sobre la cama
    ...(soportes && { enable_support: '1', support_type: 'tree(auto)', support_on_build_plate_only: '0' }),
    // parado apoya en dos paredes finas: sin borde se puede despegar
    ...(borde && { brim_type: 'outer_only', brim_width: '5' }),
  };
  const distintos = Object.keys(cambios).filter((k) => String(c[k]) !== cambios[k]);
  Object.assign(c, cambios);
  c.different_settings_to_system = [distintos.join(';'), '', ''];
  c.inherits_group = ['', '', ''];
  return c;
}

/** Reparte piezas, cada una con su `fondo`, en filas a lo largo de la cama; lo que sobra va a otra cama. */
export function repartirEnCamas(piezas, imp, aire = 12) {
  const usado = [], filas = piezas.map(({ fondo }) => {
    let c = usado.length - 1;
    if (c < 0 || usado[c] + aire + fondo > imp.fondo - 10 + 1e-6) { usado.push(-aire); c++; }
    const y = usado[c] + aire + fondo / 2;
    usado[c] += aire + fondo;
    return { c, y };
  });
  const cols = Math.ceil(Math.sqrt(usado.length));
  return filas.map(({ c, y }) => ({
    cama: c + 1,
    // Bambu Studio acomoda las camas en una grilla, con un quinto de cama de aire
    x: imp.ancho / 2 + (c % cols) * imp.ancho * 1.2,
    y: imp.fondo / 2 - Math.floor(c / cols) * imp.fondo * 1.2 + y - usado[c] / 2,
  }));
}

/**
 * Proyecto con una o varias piezas de un solo filamento.
 * @param mallas [{vert, tri, ancho, fondo, nombre?}] ya acomodadas: centradas y apoyadas en z = 0
 */
export function proyecto3mf({ titulo, mallas, impresora, material, hex, h = 0.2, soportes, borde, miniatura }) {
  const n = mallas.length, lugares = repartirEnCamas(mallas, impresora);
  return escribir3mf({
    titulo, impresora, miniatura, mallas,
    config: configProyecto(impresora.config[material], { hex: hex.toUpperCase(), h, soportes, borde }),
    objetos: lugares.map((l, i) => {
      const nombre = mallas[i].nombre ? `${titulo} ${mallas[i].nombre}` : n > 1 ? `${titulo} ${i + 1} de ${n}` : titulo;
      return { id: n + 1 + i, nombre, ...l, partes: [{ malla: i + 1, nombre, bobina: 1 }] };
    }),
  });
}

/** @param objetos [{id, nombre, x, y, cama, partes: [{malla, nombre, bobina}]}] */
function escribir3mf({ titulo, mallas, objetos, impresora, miniatura, config }) {
  const modelo = [];
  let t = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="es" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
<metadata name="Application">BambuStudio-${config.version}</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">${xml(titulo)}</metadata>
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
${[...new Set(objetos.map((o) => o.cama))].map((c) => `<plate><metadata key="plater_id" value="${c}"/><metadata key="plater_name" value=""/><metadata key="locked" value="false"/>${c === 1 ? '<metadata key="thumbnail_file" value="Metadata/plate_1.png"/>' : ''}
${objetos.filter((o) => o.cama === c).map((o) => `<model_instance><metadata key="object_id" value="${o.id}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${100 + o.id}"/></model_instance>`).join('')}</plate>`).join('\n')}</config>`;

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
