// Escritor de ZIP mínimo, sin dependencias. Guarda sin comprimir (método 0),
// que para STL binario no pierde casi nada y evita tener que traer una
// librería entera sólo para empaquetar unos archivos.

const TABLA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = TABLA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function fechaDOS(d) {
  return {
    hora: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() >> 1) & 31),
    fecha: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
  };
}

/**
 * @param {{nombre: string, datos: Uint8Array}[]} archivos
 * @returns {Blob}
 */
export function armarZip(archivos) {
  const enc = new TextEncoder();
  const items = archivos.map((a) => ({
    nombre: enc.encode(a.nombre),
    datos: a.datos,
    crc: crc32(a.datos),
  }));
  const { hora, fecha } = fechaDOS(new Date());

  let total = 22;
  for (const it of items) {
    total += 30 + it.nombre.length + it.datos.length;   // cabecera local
    total += 46 + it.nombre.length;                     // directorio central
  }

  const buf = new ArrayBuffer(total);
  const v = new DataView(buf);
  const u8 = new Uint8Array(buf);
  const offsets = [];
  let o = 0;

  for (const it of items) {
    offsets.push(o);
    v.setUint32(o, 0x04034b50, true); o += 4;
    v.setUint16(o, 20, true); o += 2;        // versión necesaria
    v.setUint16(o, 0x0800, true); o += 2;    // nombres en UTF-8
    v.setUint16(o, 0, true); o += 2;         // sin comprimir
    v.setUint16(o, hora, true); o += 2;
    v.setUint16(o, fecha, true); o += 2;
    v.setUint32(o, it.crc, true); o += 4;
    v.setUint32(o, it.datos.length, true); o += 4;
    v.setUint32(o, it.datos.length, true); o += 4;
    v.setUint16(o, it.nombre.length, true); o += 2;
    v.setUint16(o, 0, true); o += 2;         // sin campo extra
    u8.set(it.nombre, o); o += it.nombre.length;
    u8.set(it.datos, o); o += it.datos.length;
  }

  const inicioCentral = o;
  items.forEach((it, i) => {
    v.setUint32(o, 0x02014b50, true); o += 4;
    v.setUint16(o, 20, true); o += 2;        // versión que lo creó
    v.setUint16(o, 20, true); o += 2;        // versión necesaria
    v.setUint16(o, 0x0800, true); o += 2;
    v.setUint16(o, 0, true); o += 2;
    v.setUint16(o, hora, true); o += 2;
    v.setUint16(o, fecha, true); o += 2;
    v.setUint32(o, it.crc, true); o += 4;
    v.setUint32(o, it.datos.length, true); o += 4;
    v.setUint32(o, it.datos.length, true); o += 4;
    v.setUint16(o, it.nombre.length, true); o += 2;
    v.setUint16(o, 0, true); o += 2;         // extra
    v.setUint16(o, 0, true); o += 2;         // comentario
    v.setUint16(o, 0, true); o += 2;         // disco
    v.setUint16(o, 0, true); o += 2;         // atributos internos
    v.setUint32(o, 0, true); o += 4;         // atributos externos
    v.setUint32(o, offsets[i], true); o += 4;
    u8.set(it.nombre, o); o += it.nombre.length;
  });

  const tamCentral = o - inicioCentral;
  v.setUint32(o, 0x06054b50, true); o += 4;
  v.setUint16(o, 0, true); o += 2;           // disco actual
  v.setUint16(o, 0, true); o += 2;           // disco del directorio
  v.setUint16(o, items.length, true); o += 2;
  v.setUint16(o, items.length, true); o += 2;
  v.setUint32(o, tamCentral, true); o += 4;
  v.setUint32(o, inicioCentral, true); o += 4;
  v.setUint16(o, 0, true); o += 2;           // sin comentario

  return new Blob([buf], { type: "application/zip" });
}
