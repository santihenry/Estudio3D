// Si algo revienta al arrancar, mostrarlo en pantalla. Sin esto la página
// se queda en "Cargando…" para siempre y no hay forma de saber por qué.
(function () {
  var mostrado = false;

  function mostrar(titulo, detalle, pista) {
    if (mostrado) return;
    mostrado = true;
    clearTimeout(window.__boot);
    var caja = document.getElementById("cargando");
    if (!caja) return;
    caja.className = "";
    caja.innerHTML =
      '<div class="error"><b>' + titulo + "</b>" +
      (detalle ? '<div class="detalle">' + detalle + "</div>" : "") +
      (pista ? "<p>" + pista + "</p>" : "") +
      "</div>";
    if (window.__arrancado) {
      // ya estaba andando: que se pueda cerrar y seguir trabajando
      var cerrar = document.createElement("button");
      cerrar.className = "secundario";
      cerrar.textContent = "Cerrar y seguir";
      cerrar.onclick = function () { caja.className = "oculto"; mostrado = false; };
      caja.firstChild.appendChild(cerrar);
    }
  }

  function escapar(s) {
    return String(s).replace(/[<>&]/g, function (c) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c];
    });
  }

  function diagnosticar(msg) {
    var m = String(msg || "");
    if (/does not provide an export|Cannot find module|Failed to resolve/i.test(m)) {
      return "El navegador se quedó con archivos viejos en caché. " +
        "Recargá con <b>Ctrl+F5</b>. Si sigue, levantá el sitio con " +
        "<code>python web/servidor.py</code>, que manda no-store, " +
        "o entrá por <code>http://localhost:5173/v2/chopps.html</code> " +
        "cambiando el número cada vez.";
    }
    if (/import|module|fetch|network|unpkg|jsdelivr/i.test(m)) {
      return "Parece que no pudo bajar Three.js. Necesita internet la " +
        "primera vez. Si estás sin conexión, decímelo y lo dejo guardado " +
        "en la carpeta para que ande offline.";
    }
    return "Pasame este texto y lo miro.";
  }

  window.addEventListener("error", function (ev) {
    if (ev.target && ev.target !== window && ev.target.tagName) {
      var url = ev.target.src || ev.target.href || "";
      mostrar("No se pudo cargar un archivo", escapar(url),
        "Si es de unpkg, falta internet. Si es local, revisá que estés " +
        "entrando por http://localhost y no abriendo el index.html a mano.");
      return;
    }
    mostrar(window.__arrancado ? "Algo falló" : "Error al arrancar", escapar(ev.message), diagnosticar(ev.message));
  }, true);

  window.addEventListener("unhandledrejection", function (ev) {
    var m = (ev.reason && ev.reason.message) || ev.reason;
    mostrar(window.__arrancado ? "Algo falló" : "Error al arrancar", escapar(m), diagnosticar(m));
  });

  if (location.protocol === "file:") {
    mostrar("Hay que servirlo por HTTP",
      "Estás abriendo el archivo directamente (file://).",
      "Los módulos ES no funcionan así. Corré " +
      "<code>python web/servidor.py</code> y entrá a " +
      "<code>http://localhost:5173</code>.");
  }

  window.__boot = setTimeout(function () {
    mostrar("Se quedó cargando",
      "Pasaron 12 segundos y la herramienta no arrancó.",
      "Suele ser que no hay internet para bajar Three.js, o que el " +
      "navegador tiene módulos viejos en caché: probá <b>Ctrl+F5</b>.");
  }, 12000);
})();
