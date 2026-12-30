// El número al lado de un deslizador, que también se puede escribir.

/** Cambia el texto que acompañaba a un deslizador ya puesto en la página por el número escribible. */
export function escribible(rango, texto, { leer = () => +rango.value, poner, u = "", max = () => +rango.max }) {
  const nombre = rango.getAttribute("aria-label") || rango.closest("label").firstChild.textContent.trim();
  rango.setAttribute("aria-label", nombre);
  const v = valorEscrito({ min: +rango.min, max, step: +rango.step || 1, u: u.trim(), nombre, leer, poner });
  texto.replaceWith(v.nodo);
  return v;
}

/**
 * @param o {min, max, step, u, nombre, leer(), poner(v)}. Escribiendo se puede ser más
 *   fino que el paso del deslizador, salvo en las cantidades (paso entero y sin unidad).
 * @returns {nodo, ver} ver() lo pone al día sin pisar lo que se está escribiendo
 */
export function valorEscrito({ min, max, step, u, nombre, leer, poner }) {
  const nodo = document.createElement("span"), inp = document.createElement("input");
  const lim = typeof max === "function" ? max : () => max;
  const redondo = (v) => (step >= 1 && !u ? Math.round(v) : Math.round(v * 1000) / 1000);
  nodo.className = "valor";
  inp.type = "number";
  inp.step = "any";
  inp.min = min;
  inp.setAttribute("aria-label", nombre + (u ? ` (${u})` : ""));
  nodo.appendChild(inp);
  if (u) nodo.appendChild(document.createTextNode(u));
  const ver = () => { if (document.activeElement !== inp) inp.value = redondo(leer()); };
  // mientras se escribe sólo se toma lo que ya es válido; al salir se corrige
  inp.addEventListener("input", (e) => {
    e.stopPropagation();
    const v = inp.valueAsNumber;
    if (v >= min && v <= lim()) poner(redondo(v));
  });
  inp.addEventListener("change", () => {
    const v = inp.valueAsNumber;
    if (!Number.isNaN(v)) { const n = redondo(Math.max(min, Math.min(lim(), v))); if (n !== leer()) poner(n); }
    inp.value = redondo(leer());
  });
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") inp.blur(); });
  ver();
  return { nodo, ver };
}
