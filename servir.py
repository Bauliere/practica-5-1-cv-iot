"""Servidor estático del laboratorio. Ejecutar con py servir.py."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class Laboratorio(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript",
                      ".wasm": "application/wasm", ".mp3": "audio/mpeg"}

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if any(part.startswith(".") for part in path.parts):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(403)
        return None

if __name__ == "__main__":
    handler = partial(Laboratorio, directory=str(Path(__file__).resolve().parent))
    with ThreadingHTTPServer(("127.0.0.1", 5500), handler) as server:
        print("Manos en cuadro · http://127.0.0.1:5500", flush=True)
        server.serve_forever()
