import {
  ESQUEMA, PALETAS, MODELOS, ROLES, NOMBRE_ROL,
  leer, escribir, bandaNueva, alturaTotal, marcarCalado, marcarPatron, clonar, aplicarModelo,
  diametrosBanda, ponerDiametro,
} from "./params.js";
import { marcarPliegues } from "./pliegues.js";
import { leerEscudo, miniatura } from "./escudos.js";
import { PATRONES, dibujarPatron } from "./patrones.js";
import { ASAS, aplicarAsa } from "./asas.js";
import { MOTIVOS, MODOS, leerImagen } from "./calado.js";
import {
  porGrupos, cargar, listo, nuevaCalcaTexto, nuevaCalcaSVG, limpiarCache,
} from "./calcas.js";

function fmt(v, step) {
  const d = step >= 1 ? 0 : String(step).split(".")[1].length;
  return Number(v).toFixed(d);
}

function el(tag, clase, texto) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto !== undefined) n.textContent = texto;
  return n;
}

export function crearUI(P, cb) {
  const refs = [];

  // ---------------------------------------------------- controles generales
  const cont = document.getElementById("controles");
  cont.textContent = "";

  for (const grupo of ESQUEMA) {
    const sec = el("details", "grupo");
    sec.appendChild(el("summary", null, grupo.titulo));
    if (grupo.ayuda) sec.appendChild(el("p", "ayuda", grupo.ayuda));
    for (const c of grupo.campos) {
      const nodo = campo(c);
      sec.appendChild(nodo);
      if (c.si) {
        const ver = () => { nodo.style.display = c.si(P) ? "" : "none"; };
        ver();
        refs.push(ver);
      }
    }
    cont.appendChild(sec);
  }

  function campo(c) {
    if (c.t === "imagen") {
      const caja = el("div", "campo");
      const arch = document.createElement("input");
      arch.type = "file";
      arch.accept = "image/*";
      arch.hidden = true;
      const btn = el("button", "chico", c.n);
      btn.type = "button";
      btn.addEventListener("click", () => arch.click());
      const nom = el("p", "ayuda");
      const pinta = () => {
        const img = leer(P, c.k);
        nom.textContent = img ? img.nombre
          : "PNG, JPG o SVG. Si tiene fondo transparente se usa eso; si no, el contraste.";
      };
      pinta();
      arch.addEventListener("change", async () => {
        const f = arch.files && arch.files[0];
        arch.value = "";
        if (!f) return;
        try {
          const r = await leerImagen(f);
          escribir(P, c.k, r.imagen);
          P.calado.invertir = r.invertir;
          refs.forEach((fn) => fn());
          cb("geo");
        } catch (e) {
          window.alert("No pude leer esa imagen: " + e.message);
        }
      });
      caja.append(btn, arch, nom);
      refs.push(pinta);
      return caja;
    }

    if (c.t === "patron") {
      const caja = el("div", "patrones");
      caja.setAttribute("role", "group");
      caja.setAttribute("aria-label", c.n);
      const botones = Object.entries(PATRONES).map(([k, v]) => {
        const b = el("button");
        b.type = "button";
        const cv = document.createElement("canvas");
        cv.width = 90; cv.height = 60;
        dibujarPatron(cv, k);
        b.append(cv, el("span", null, v.nombre));
        b.addEventListener("click", () => {
          escribir(P, c.k, k);
          marcarPatron(P);
          pintarBandas();   // también refresca los controles
          cb("geo");
        });
        caja.appendChild(b);
        return [k, b];
      });
      const ver = () => botones.forEach(([k, b]) => b.setAttribute("aria-pressed", String(leer(P, c.k) === k)));
      ver();
      refs.push(ver);
      return caja;
    }

    if (c.t === "escudos") {
      const caja = el("div", "campo");
      const arch = document.createElement("input");
      arch.type = "file";
      arch.accept = "image/*";
      arch.multiple = true;
      arch.hidden = true;
      const btn = el("button", "chico", c.n);
      btn.type = "button";
      btn.addEventListener("click", () => arch.click());
      const ayuda = el("p", "ayuda", "Podés elegir varias imágenes juntas (PNG, JPG o SVG). "
        + "Van una al lado de la otra en este orden, y si sobra lugar se repiten.");
      const lista = el("div");
      const cambio = () => { pinta(); cb("geo"); };
      const pinta = () => {
        const es = P.calado.escudos;
        lista.replaceChildren(...es.map((e, i) => {
          const fila = el("div", "escudo-fila");
          const nom = el("span", "nombre", e.nombre);
          nom.title = e.nombre;
          const ac = el("div", "banda-acciones");
          const boton = (txt, titulo, fn, apagado) => {
            const b = el("button", null, txt);
            b.type = "button";
            b.title = titulo;
            b.setAttribute("aria-label", `${titulo}: ${e.nombre}`);
            b.disabled = !!apagado;
            b.addEventListener("click", () => { fn(); cambio(); });
            return b;
          };
          const mueve = (d) => () => { es.splice(i + d, 0, es.splice(i, 1)[0]); };
          ac.append(
            boton("↑", "Ponerlo antes", mueve(-1), i === 0),
            boton("↓", "Ponerlo después", mueve(1), i === es.length - 1),
            boton("◐", "Invertir lo que resalta", () => { e.invertir = !e.invertir; }),
            boton("✕", "Quitar", () => { es.splice(i, 1); }),
          );
          fila.append(miniatura(e), nom, ac);
          return fila;
        }));
      };
      pinta();
      arch.addEventListener("change", async () => {
        const fs = [...arch.files];
        arch.value = "";
        const mal = [];
        const nuevos = [];
        for (const f of fs) {
          try { nuevos.push(await leerEscudo(f)); } catch (e) { mal.push(`${f.name}: ${e.message}`); }
        }
        if (nuevos.length) { P.calado.escudos.push(...nuevos); cambio(); }
        if (mal.length) window.alert("No pude leer:\n" + mal.join("\n"));
      });
      caja.append(btn, arch, ayuda, lista);
      refs.push(pinta);
      return caja;
    }

    if (c.t === "numero") {
      const lab = el("label", "campo");
      const cab = el("span");
      cab.appendChild(el("span", null, c.n));
      if (c.u) cab.appendChild(el("em", null, c.u));
      lab.appendChild(cab);
      const inp = document.createElement("input");
      inp.type = "number";
      inp.step = c.step || 1;
      inp.min = 0;
      inp.value = leer(P, c.k);
      inp.addEventListener("input", () => {
        const v = parseFloat(inp.value);
        if (!isNaN(v)) { escribir(P, c.k, v); cb("geo"); }
      });
      lab.appendChild(inp);
      refs.push(() => { inp.value = leer(P, c.k); });
      return lab;
    }

    if (c.t === "check") {
      const lab = el("label", "campo-check");
      const inp = document.createElement("input");
      inp.type = "checkbox";
      inp.checked = !!leer(P, c.k);
      inp.addEventListener("change", () => {
        escribir(P, c.k, inp.checked);
        refs.forEach((f) => f());
        cb("geo");
      });
      lab.append(inp, document.createTextNode(c.n));
      refs.push(() => { inp.checked = !!leer(P, c.k); });
      return lab;
    }

    if (c.t === "select") {
      const lab = el("label", "campo");
      lab.appendChild(el("span", null, c.n));
      const sel = document.createElement("select");
      const ops = { patrones: PATRONES, motivos: MOTIVOS, modos: MODOS, asas: ASAS,
        patronesAsa: { general: { nombre: "El general" }, bandas: { nombre: "El de cada banda" }, ...PATRONES } }[c.opciones] || {};
      for (const [k, v] of Object.entries(ops)) {
        const o = document.createElement("option");
        o.value = k;
        o.textContent = v.nombre;
        sel.appendChild(o);
      }
      sel.value = leer(P, c.k);
      sel.addEventListener("change", () => {
        escribir(P, c.k, sel.value);
        // un escudo se lee en relieve; atravesando la pared se perdería
        if (c.k === "calado.motivo" && sel.value === "escudos" && P.calado.modo === "calado") {
          P.calado.modo = "relieve";
        }
        if (c.k === "asaTipo") aplicarAsa(P);   // trae sus medidas
        marcarCalado(P);
        pintarBandas();   // también refresca los controles
        cb("geo");
      });
      lab.appendChild(sel);
      refs.push(() => { sel.value = leer(P, c.k); });
      return lab;
    }

    const lab = el("label", "campo");
    const cab = el("span");
    cab.appendChild(el("span", null, c.n));
    const em = el("em");
    cab.appendChild(em);
    lab.appendChild(cab);

    const inp = document.createElement("input");
    inp.type = "range";
    inp.min = c.min; inp.max = c.max; inp.step = c.step;
    const pinta = () => {
      em.textContent = fmt(leer(P, c.k), c.step) + (c.u ? " " + c.u : "");
    };
    inp.value = leer(P, c.k);
    pinta();
    inp.addEventListener("input", () => {
      escribir(P, c.k, parseFloat(inp.value));
      pinta();
      if (c.k === "pliegues.prof") marcarPliegues(P);
      if (c.k === "alturaTotal" || c.k === "pliegues.prof") pintarBandas();
      verDiametros();
      cb("geo");
    });
    lab.appendChild(inp);
    refs.push(() => { inp.value = leer(P, c.k); pinta(); });
    return lab;
  }

  // ---------------------------------------------------- editor de bandas
  const contBandas = document.getElementById("bandas");

  // Los diámetros dependen del cuerpo y de los altos: se repasan con cada cambio
  let diametros = [];
  function verDiametros() { diametros.forEach((f) => f()); }

  function pintarBandas() {
    contBandas.textContent = "";
    diametros = [];
    for (let i = P.bandas.length - 1; i >= 0; i--) {
      contBandas.appendChild(filaBanda(i));
    }
    refrescarAltura();
  }

  function filaBanda(i) {
    const b = P.bandas[i];
    const caja = el("div", "banda");

    const top = el("div", "banda-top");

    const chip = el("div", "muestra");
    chip.style.background = P.colores[b.rol] || "#888";

    const sel = document.createElement("select");
    for (const r of ROLES) {
      const o = document.createElement("option");
      o.value = r;
      o.textContent = NOMBRE_ROL[r];
      sel.appendChild(o);
    }
    sel.value = b.rol;
    sel.addEventListener("change", () => {
      b.rol = sel.value;
      chip.style.background = P.colores[b.rol] || "#888";
      cb("color");
    });

    const envRol = el("div");
    envRol.style.display = "flex";
    envRol.style.alignItems = "center";
    envRol.style.gap = "6px";
    envRol.append(chip, sel);

    const alto = document.createElement("input");
    alto.type = "number";
    alto.min = "0.4";
    alto.step = "0.1";
    alto.value = b.alto;
    alto.title = "Alto de la banda en mm";
    alto.addEventListener("input", () => {
      const v = parseFloat(alto.value);
      if (!isNaN(v) && v > 0) { b.alto = v; refrescarAltura(); cb("geo"); }
    });

    const acc = el("div", "banda-acciones");
    acc.append(
      boton("↑", "Subirla en el vaso", () => mover(i, +1)),
      boton("↓", "Bajarla en el vaso", () => mover(i, -1)),
      boton("⧉", "Duplicar", () => {
        P.bandas.splice(i + 1, 0, clonar(b));
        pintarBandas(); cb("geo");
      }),
      boton("✕", "Borrar", () => {
        if (P.bandas.length <= 1) return;
        P.bandas.splice(i, 1);
        pintarBandas(); cb("geo");
      }),
    );

    top.append(envRol, alto, acc);
    caja.appendChild(top);

    const bajo = el("div", "banda-bajo");
    const labRel = el("label");
    labRel.appendChild(el("span", null, "Relieve de la banda (mm)"));
    const rel = document.createElement("input");
    rel.type = "number";
    rel.min = "-10"; rel.max = "20"; rel.step = "0.1";
    const verRelieve = () => { if (document.activeElement !== rel) rel.value = Math.round(b.relieve * 100) / 100; };
    verRelieve();
    diametros.push(verRelieve);
    rel.addEventListener("input", () => {
      const v = parseFloat(rel.value);
      if (!isNaN(v)) { b.relieve = v; verDiametros(); cb("geo"); }
    });
    labRel.appendChild(rel);

    const diametro = (texto, borde) => {
      const lab = el("label");
      lab.appendChild(el("span", null, texto));
      const inp = document.createElement("input");
      inp.type = "number";
      inp.min = 40; inp.max = 220; inp.step = 0.5;
      const ver = () => { if (document.activeElement !== inp) inp.value = Math.round(diametrosBanda(P, i)[borde] * 10) / 10; };
      ver();
      diametros.push(ver);
      inp.addEventListener("input", () => {
        const v = parseFloat(inp.value);
        if (v >= 40 && v <= 220) { ponerDiametro(P, i, borde, v); verDiametros(); cb("geo"); }
      });
      inp.addEventListener("blur", ver);
      lab.appendChild(inp);
      return lab;
    };

    const flags = el("div", "banda-flags");
    flags.append(
      check("Canaletas", b.canas, (v) => { b.canas = v; cb("geo"); }),
      check("Pliegues", !!b.pliegues, (v) => {
        b.pliegues = v;
        // sin profundidad el tilde no haría nada
        if (v && !(P.pliegues.prof > 0)) { P.pliegues.prof = 2.5; refs.forEach((f) => f()); }
        cb("geo");
      }),
      check("Calado", !!b.calado, (v) => { b.calado = v; cb("geo"); }),
    );

    // Patrón: ninguno, el general o uno propio con su celda y su relieve
    const labPat = el("label");
    labPat.appendChild(el("span", null, "Patrón"));
    const pat = document.createElement("select");
    const general = P.patron === "liso" ? "General (liso)" : `General (${PATRONES[P.patron]?.nombre || "liso"})`;
    for (const [k, nombre] of [["liso", "Sin patrón"], ["general", general],
      ...Object.entries(PATRONES).filter(([k]) => k !== "liso").map(([k, v]) => [k, v.nombre])]) {
      const o = document.createElement("option");
      o.value = k;
      o.textContent = nombre;
      pat.appendChild(o);
    }
    pat.value = !b.tejido ? "liso" : b.textura ? b.textura.patron : "general";
    pat.addEventListener("change", () => {
      const v = pat.value;
      b.tejido = v !== "liso";
      if (v === "liso" || v === "general") b.textura = null;
      else {
        b.textura = {
          celda: P.celda, prof: P.profundidad > 0 ? P.profundidad : 0.35, ...b.textura, patron: v,
        };
      }
      propio.hidden = !b.textura;
      if (b.textura) { celda.value = b.textura.celda; prof.value = b.textura.prof; }
      cb("geo");
    });
    labPat.appendChild(pat);

    const propio = el("div", "banda-bajo");
    propio.hidden = !b.textura;
    const medida = (texto, k, min, max, step) => {
      const lab = el("label");
      lab.appendChild(el("span", null, texto));
      const inp = document.createElement("input");
      inp.type = "number";
      inp.min = min; inp.max = max; inp.step = step;
      inp.value = b.textura ? b.textura[k] : "";
      inp.addEventListener("input", () => {
        const v = parseFloat(inp.value);
        if (b.textura && v >= min && v <= max) { b.textura[k] = v; cb("geo"); }
      });
      lab.appendChild(inp);
      propio.appendChild(lab);
      return inp;
    };
    const celda = medida("Celda del patrón (mm)", "celda", 1.5, 20, 0.1);
    const prof = medida("Hondo del patrón (mm)", "prof", 0, 1.2, 0.05);

    bajo.append(diametro("Diámetro arriba (mm)", "arriba"), diametro("Diámetro abajo (mm)", "abajo"), labRel, labPat);
    caja.append(bajo, propio, flags);
    return caja;
  }

  function mover(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= P.bandas.length) return;
    const t = P.bandas[i];
    P.bandas[i] = P.bandas[j];
    P.bandas[j] = t;
    pintarBandas();
    cb("geo");
  }

  function boton(txt, titulo, fn) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = txt;
    b.title = titulo;
    b.addEventListener("click", fn);
    return b;
  }

  function check(txt, val, fn) {
    const lab = el("label");
    const inp = document.createElement("input");
    inp.type = "checkbox";
    inp.checked = val;
    inp.addEventListener("change", () => fn(inp.checked));
    lab.append(inp, document.createTextNode(txt));
    return lab;
  }

  function refrescarAltura() {
    refs.forEach((f) => f());
    verDiametros();
  }

  document.getElementById("btn-agregar-banda").addEventListener("click", () => {
    P.bandas.push(bandaNueva());
    pintarBandas();
    cb("geo");
  });

  // ---------------------------------------------------- calcas
  const contCalcas = document.getElementById("calcas");

  function num(etiqueta, valor, min, max, step, fn) {
    const lab = el("label");
    lab.appendChild(el("span", null, etiqueta));
    const inp = document.createElement("input");
    inp.type = "number";
    inp.min = min; inp.max = max; inp.step = step;
    inp.value = valor;
    inp.addEventListener("input", () => {
      const v = parseFloat(inp.value);
      if (!isNaN(v)) fn(v);
    });
    lab.appendChild(inp);
    return lab;
  }

  // El catálogo de tipografías es largo, así que va agrupado.
  function fuenteSelect(valor, fn) {
    const lab = el("label");
    lab.appendChild(el("span", null, "Tipografía"));
    const sel = document.createElement("select");
    for (const [grupo, items] of porGrupos()) {
      const g = document.createElement("optgroup");
      g.label = grupo;
      for (const [k, nombre] of items) {
        const o = document.createElement("option");
        o.value = k;
        o.textContent = nombre;
        g.appendChild(o);
      }
      sel.appendChild(g);
    }
    sel.value = valor;
    sel.addEventListener("change", () => fn(sel.value));
    lab.appendChild(sel);
    return lab;
  }

  function opciones(etiqueta, pares, valor, fn) {
    const lab = el("label");
    lab.appendChild(el("span", null, etiqueta));
    const sel = document.createElement("select");
    for (const [v, t] of pares) {
      const o = document.createElement("option");
      o.value = v; o.textContent = t;
      sel.appendChild(o);
    }
    sel.value = valor;
    sel.addEventListener("change", () => fn(sel.value));
    lab.appendChild(sel);
    return lab;
  }

  function pintarCalcas() {
    contCalcas.textContent = "";
    if (!P.calcas.length) {
      contCalcas.appendChild(el("p", "ayuda", "Todavía no hay ninguna."));
      return;
    }
    P.calcas.forEach((c, i) => contCalcas.appendChild(filaCalca(c, i)));
  }

  function filaCalca(c, i) {
    const caja = el("div", "banda");

    const top = el("div", "banda-top");
    top.style.gridTemplateColumns = "1fr auto";

    if (c.tipo === "texto") {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.value = c.texto;
      inp.placeholder = "Texto";
      inp.addEventListener("input", () => { c.texto = inp.value; cb("geo"); });
      top.appendChild(inp);
    } else {
      const n = el("div", null, c.nombre || "escudo.svg");
      n.style.overflow = "hidden";
      n.style.textOverflow = "ellipsis";
      n.style.whiteSpace = "nowrap";
      n.style.fontSize = "12px";
      top.appendChild(n);
    }

    const acc = el("div", "banda-acciones");
    acc.appendChild(boton("✕", "Borrar", () => {
      limpiarCache(c.id);
      P.calcas.splice(i, 1);
      pintarCalcas();
      cb("geo");
    }));
    top.appendChild(acc);
    caja.appendChild(top);

    const g1 = el("div", "banda-bajo");
    if (c.tipo === "texto") {
      g1.appendChild(fuenteSelect(c.fuente, (v) => {
        c.fuente = v;
        if (!listo(v)) cargar(v).then(() => cb("geo"));
        cb("geo");
      }));
    } else {
      g1.appendChild(el("label"));
    }
    g1.appendChild(opciones(
      "Color",
      ROLES.map((r) => [r, NOMBRE_ROL[r]]),
      c.rol,
      (v) => { c.rol = v; cb("geo"); },
    ));
    caja.appendChild(g1);

    if (c.tipo === "svg" && c.nColores > 1) {
      const flags = el("div", "banda-flags");
      flags.appendChild(check(
        `Usar los ${c.nColores} colores del SVG`,
        c.svgColores !== false,
        (v) => { c.svgColores = v; cb("geo"); },
      ));
      caja.appendChild(flags);
    }

    const g2 = el("div", "banda-bajo");
    g2.appendChild(num(c.tipo === "texto" ? "Alto letra (mm)" : "Ancho (mm)",
      c.tamano, 2, 220, 0.5, (v) => { c.tamano = v; cb("geo"); }));
    g2.appendChild(num("Relieve (mm)", c.relieve, 0.2, 6, 0.1,
      (v) => { c.relieve = v; cb("geo"); }));
    g2.appendChild(num("Altura (mm)", c.z, -50, 400, 1,
      (v) => { c.z = v; cb("geo"); }));
    g2.appendChild(num("Giro (°)", c.rotacion, -180, 180, 1,
      (v) => { c.rotacion = v; cb("geo"); }));
    // el arco se muestra u oculta en el lugar: si acá se rehiciera la fila, el
    // campo perdería el foco en cada tecla y no se podría escribir "24"
    const arco = num("Arco (°)", c.arco === undefined ? 360 : c.arco, 10, 360, 5,
      (v) => { c.arco = v; cb("geo"); });
    const verArco = () => { arco.style.display = (c.repetir || 1) > 1 ? "" : "none"; };
    verArco();
    g2.appendChild(num("Repetir", c.repetir || 1, 1, 40, 1,
      (v) => { c.repetir = Math.min(40, Math.max(1, Math.round(v))); verArco(); cb("geo"); }));
    g2.appendChild(arco);
    caja.appendChild(g2);

    const lab = el("label", "campo");
    const cab = el("span");
    cab.appendChild(el("span", null, "Posición alrededor"));
    const em = el("em", null, c.angulo + "°");
    cab.appendChild(em);
    lab.appendChild(cab);
    const ang = document.createElement("input");
    ang.type = "range";
    ang.min = 0; ang.max = 360; ang.step = 1;
    ang.value = c.angulo;
    ang.addEventListener("input", () => {
      c.angulo = parseFloat(ang.value);
      em.textContent = c.angulo + "°";
      cb("geo");
    });
    lab.appendChild(ang);
    lab.style.marginTop = "8px";
    lab.style.marginBottom = "0";
    caja.appendChild(lab);

    return caja;
  }

  document.getElementById("btn-calca-texto").addEventListener("click", () => {
    P.calcas.push(nuevaCalcaTexto(alturaTotal(P)));
    pintarCalcas();
    cb("geo");
  });

  const archSvg = document.getElementById("archivo-svg");
  document.getElementById("btn-calca-svg").addEventListener("click", () => archSvg.click());
  archSvg.addEventListener("change", () => {
    const f = archSvg.files && archSvg.files[0];
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => {
      P.calcas.push(nuevaCalcaSVG(f.name, String(fr.result), alturaTotal(P)));
      pintarCalcas();
      cb("geo");
    };
    fr.readAsText(f);
    archSvg.value = "";
  });

  // ---------------------------------------------------- colores
  const contCol = document.getElementById("colores");

  function pintarColores() {
    contCol.textContent = "";
    for (const r of ROLES) {
      const lab = el("label", "campo");
      lab.appendChild(el("span", null, NOMBRE_ROL[r]));
      const inp = document.createElement("input");
      inp.type = "color";
      inp.value = P.colores[r];
      inp.addEventListener("input", () => {
        P.colores[r] = inp.value;
        pintarBandas();
        cb("color");
      });
      lab.appendChild(inp);
      contCol.appendChild(lab);
    }
  }

  // ---------------------------------------------------- presets
  function llenar(sel, mapa) {
    for (const [k, v] of Object.entries(mapa)) {
      const o = document.createElement("option");
      o.value = k;
      o.textContent = v.nombre;
      sel.appendChild(o);
    }
  }

  const selModelo = document.getElementById("modelo");
  const selPaleta = document.getElementById("paleta");
  llenar(selModelo, MODELOS);
  llenar(selPaleta, PALETAS);

  document.getElementById("btn-modelo").addEventListener("click", () => {
    const m = MODELOS[selModelo.value];
    if (!m) return;
    aplicarModelo(P, m);
    redibujarTodo();
    cb("geo");
  });

  document.getElementById("btn-paleta").addEventListener("click", () => {
    const p = PALETAS[selPaleta.value];
    if (!p) return;
    Object.assign(P.colores, p.colores);
    redibujarTodo();
    cb("color");
  });

  function redibujarTodo() {
    pintarBandas();
    pintarCalcas();
    pintarColores();
    refs.forEach((f) => f());
  }

  pintarBandas();
  pintarCalcas();
  pintarColores();

  return { redibujarTodo };
}
