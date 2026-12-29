// La lista de herramientas del sitio. De acá salen la barra de todas las
// páginas y la portada: para sumar una alcanza con agregarla acá.
// Es un script común (no módulo) para que la barra aparezca sin parpadeo.
(function () {
  var HERRAMIENTAS = [
    {
      pagina: "chopps.html", nombre: "Chopps", img: "chopps.svg",
      texto: "Funda símil camiseta para vaso de acero, con bandas, patrones, asa, escudos y texto.",
      salida: "3MF de Bambu Studio, STL, catálogo",
    },
    {
      pagina: "parches.html", nombre: "Parches", img: "parches.svg",
      texto: "Texto en relieve sobre una base, con los renglones y tipografías que quieras.",
      salida: "3MF de Bambu Studio, STL en dos colores",
    },
    {
      pagina: "imageforge.html", nombre: "ImageForge", img: "imageforge.svg",
      texto: "Una foto o ilustración convertida en relieve de color por capas. Elige sola los filamentos.",
      salida: "3MF de Bambu Studio, STL con guía",
    },
    {
      pagina: "posavasos.html", nombre: "Posavasos", img: "posavasos.svg",
      texto: "Un dibujo de colores planos en un disco, con aro y texto en curva.",
      salida: "3MF de Bambu Studio, STL por color",
    },
    {
      pagina: "cuadros.html", nombre: "Cuadros", img: "cuadros.svg",
      texto: "Una ilustración en láminas separadas, con sombra y profundidad reales. Con paspartú o caja.",
      salida: "3MF con una cama por lámina, STL con guía",
    },
    {
      pagina: "vectorizar.html", nombre: "Vectorizar", img: "vectorizar.svg",
      texto: "Limpia una imagen borrosa o chica y la pasa a formas nítidas de colores planos, lista para las otras herramientas.",
      salida: "SVG, PNG en alta, 3MF de Bambu Studio",
    },
    {
      pagina: "peines.html", nombre: "Peines", img: "peines.svg",
      texto: "Rejilla para el rebosadero de una pecera o sump, a medida del vidrio. Si no entra en la cama, sale en partes.",
      salida: "3MF de Bambu Studio en PETG o ASA, STL",
    },
  ];

  function el(tag, props, hijos) {
    var e = document.createElement(tag);
    Object.assign(e, props);
    (hijos || []).forEach(function (h) { e.append(h); });
    return e;
  }

  var barra = document.getElementById("barra");
  if (barra) {
    var actual = location.pathname.split("/").pop();
    var nav = el("nav", { ariaLabel: "Herramientas" }, HERRAMIENTAS.map(function (h) {
      var a = el("a", { href: h.pagina, textContent: h.nombre });
      if (h.pagina === actual) a.setAttribute("aria-current", "page");
      return a;
    }));
    barra.prepend(
      el("a", { className: "marca", href: "index.html", title: "Todas las herramientas" },
        [el("img", { src: "img/logo.svg", alt: "RYHEN 3D, inicio", width: 146, height: 56 })]),
      nav);
    // en el celular el menú se desliza: que se vea la herramienta abierta
    var abierta = nav.querySelector("[aria-current]");
    if (abierta) nav.scrollLeft = abierta.offsetLeft - nav.offsetLeft - (nav.clientWidth - abierta.offsetWidth) / 2;
  }

  // Cada sección del panel recuerda si la dejaste abierta o cerrada
  var CLAVE = "ryhen.secciones", secciones = {};
  try { secciones = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) {}
  function clave(d) {
    var s = d.querySelector("summary");
    return s && location.pathname.split("/").pop() + "|" + s.firstChild.textContent.trim();
  }
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("#panel details").forEach(function (d) {
      var k = clave(d);
      if (k in secciones) d.open = secciones[k];
      d.querySelector("summary").addEventListener("click", function () {
        secciones[k] = !d.open;   // el click llega antes de que cambie
        try { localStorage.setItem(CLAVE, JSON.stringify(secciones)); } catch (e) {}
      });
    });
  });

  var lista = document.getElementById("herramientas");
  if (lista) {
    lista.append.apply(lista, HERRAMIENTAS.map(function (h) {
      return el("li", {}, [el("a", { href: h.pagina }, [
        el("img", { src: "img/" + h.img, alt: "", width: 800, height: 500 }),
        el("div", {}, [
          el("h2", { textContent: h.nombre }),
          el("p", { textContent: h.texto }),
          el("p", { className: "salida", textContent: "Exporta " + h.salida }),
        ]),
      ])]);
    }));
  }
})();
