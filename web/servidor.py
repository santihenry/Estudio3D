#!/usr/bin/env python3
"""Servidor estatico para desarrollo, sin cache.

python.exe -m http.server sirve con Last-Modified y sin Cache-Control, asi que
el navegador se queda con modulos viejos y te vuelve loco. Este manda
no-store en todo.

    python web/servidor.py [puerto]
"""

import functools
import os
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

RAIZ = os.path.dirname(os.path.abspath(__file__))

# /v123/js/main.js  ->  /js/main.js
# Sirve para forzar modulos nuevos: algunos navegadores embebidos cachean el
# grafo de modulos ES por origen y se saltan el no-store. Cambiando el prefijo
# cambian todas las URL y no queda nada viejo.
RE_VERSION = re.compile(r"^/v\d+(/|$)")


class SinCache(SimpleHTTPRequestHandler):
    def do_GET(self):
        self.path = RE_VERSION.sub("/", self.path, count=1)
        super().do_GET()

    def do_HEAD(self):
        self.path = RE_VERSION.sub("/", self.path, count=1)
        super().do_HEAD()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, formato, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), formato % args))


class Servidor(ThreadingHTTPServer):
    # El navegador pide decenas de modulos juntos: con un hilo y la cola de 5
    # que viene por defecto rechazaba algunos y la pagina quedaba a medias.
    request_queue_size = 128
    daemon_threads = True


def main():
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    handler = functools.partial(SinCache, directory=RAIZ)
    httpd = Servidor(("127.0.0.1", puerto), handler)
    print("RYHEN 3D en http://localhost:%d" % puerto)
    print("Sirviendo %s" % RAIZ)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
