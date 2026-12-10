"""Servidor local de desenvolvimento.

Uso:  python tools/dev_server.py [porta]
Serve a pasta da aplicação em http://localhost:8765 (e na rede local).
Nota: no iPhone, a instalação como PWA e o modo offline precisam de HTTPS (ver README).
"""
import http.server
import socketserver
import sys
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".webmanifest": "application/manifest+json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    # Apenas para testes locais: recebe ficheiros exportados e guarda em tools/_out/
    def do_POST(self):
        if not self.path.startswith("/__upload/"):
            self.send_error(404)
            return
        name = Path(self.path.split("/__upload/", 1)[1]).name
        out = ROOT / "tools" / "_out"
        out.mkdir(exist_ok=True)
        n = int(self.headers.get("Content-Length", 0))
        (out / name).write_bytes(self.rfile.read(n))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")


socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("", PORT), partial(Handler, directory=str(ROOT))) as httpd:
    print(f"A servir {ROOT} em http://localhost:{PORT}")
    httpd.serve_forever()
