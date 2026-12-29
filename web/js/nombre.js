// Nombre de archivo elegido por uno, igual en todas las herramientas: un campo
// arriba de los botones de descarga. Vacío, se usa el sugerido.

/** Lo que se escribió, sin lo que Windows no acepta en un nombre de archivo. */
export function nombreLimpio(texto) {
  const t = String(texto || '').trim()
    .replace(/\.(3mf|stl|zip|json|png|svg|pdf)$/i, '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '-')
    .slice(0, 80).replace(/^[\s.]+|[\s.]+$/g, '');
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(t) ? '_' + t : t;
}

/**
 * Pone el campo al principio de `pie`.
 * @param leer      lo elegido hasta ahora
 * @param escribir  guarda lo que se escribe
 * @param sugerido  el nombre que se usa si queda vacío
 * @returns función que refresca el campo
 */
export function campoNombre(pie, { leer, escribir, sugerido }) {
  const lab = document.createElement('label'), inp = document.createElement('input');
  lab.className = 'nombre-archivo';
  inp.type = 'text'; inp.id = 'nombre-archivo'; inp.maxLength = 80; inp.autocomplete = 'off'; inp.spellcheck = false;
  lab.append('Nombre del archivo', inp);
  pie.prepend(lab);
  const ver = () => {
    if (document.activeElement !== inp) inp.value = leer() || '';
    inp.placeholder = sugerido();
  };
  inp.addEventListener('input', () => escribir(inp.value));
  // al salir se ve el nombre tal como va a quedar
  inp.addEventListener('change', () => { inp.value = nombreLimpio(inp.value); escribir(inp.value); });
  ver();
  return ver;
}
