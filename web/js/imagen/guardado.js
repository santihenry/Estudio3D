// Guardado automático en IndexedDB: a diferencia de localStorage, entra la
// imagen. Si el navegador no lo permite la herramienta sigue andando igual.

function almacen(modo, fn) {
  return new Promise((si, no) => {
    const abrir = indexedDB.open('ryhen3d', 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('trabajos');
    abrir.onerror = () => no(abrir.error);
    abrir.onsuccess = () => {
      const db = abrir.result, t = db.transaction('trabajos', modo), p = fn(t.objectStore('trabajos'));
      t.oncomplete = () => { db.close(); si(p.result); };
      t.onerror = t.onabort = () => { db.close(); no(t.error); };
    };
  });
}

export const recuperar = (clave) => almacen('readonly', (a) => a.get(clave)).catch(() => null);

/** Devuelve una función que guarda lo que dé `armar()`, sin repetir de más. */
export function autoguardado(clave, armar) {
  let t = 0;
  const ya = () => {
    if (!t) return;
    clearTimeout(t); t = 0;
    almacen('readwrite', (a) => a.put(armar(), clave)).catch((e) => console.warn('No se pudo guardar:', e));
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) ya(); });
  window.addEventListener('pagehide', ya);
  return () => { clearTimeout(t); t = setTimeout(ya, 500); };
}
