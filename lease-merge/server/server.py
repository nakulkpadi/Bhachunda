"""Authenticated, bounded DOCX-to-PDF service for the Bhachunda browser app.

Only POST /convert accepts a DOCX body. Files use per-request temporary directories
and are deleted on success/failure. No personal document contents are logged.
Run behind HTTPS; do not expose the container port directly to the Internet.
"""
import hmac
import io
import os
from pathlib import Path
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zipfile import ZipFile, BadZipFile
from xml.etree import ElementTree as ET

MAX_BODY = 20 * 1024 * 1024
MAX_EXPANDED = 100 * 1024 * 1024
SLOTS = threading.BoundedSemaphore(2)


def validate_docx(body):
    """Reject archive bombs, traversal, macros, embedded executables and external links."""
    try:
        with ZipFile(io.BytesIO(body)) as archive:
            infos = archive.infolist()
            if len(infos) > 2000 or sum(i.file_size for i in infos) > MAX_EXPANDED:
                raise ValueError('Document too large')
            names = {i.filename for i in infos}
            if 'word/document.xml' not in names or '[Content_Types].xml' not in names:
                raise ValueError('Not a DOCX document')
            for info in infos:
                name = info.filename
                if name.startswith('/') or '..' in Path(name).parts or '\\' in name:
                    raise ValueError('Unsafe archive path')
                if 'vbaproject' in name.lower() or name.lower().endswith(('.exe', '.dll', '.bin')):
                    raise ValueError('Active content is not supported')
                if name.endswith('.rels'):
                    root = ET.fromstring(archive.read(name))
                    for rel in root:
                        if rel.get('TargetMode') == 'External' and not rel.get('Type', '').endswith('/hyperlink'):
                            raise ValueError('External document resources are not supported')
    except (BadZipFile, ET.ParseError) as exc:
        raise ValueError('Invalid document') from exc


def convert(body):
    """Use an isolated LibreOffice profile; time-limit conversion and clean all files."""
    validate_docx(body)
    with tempfile.TemporaryDirectory(prefix='lease-pdf-') as directory:
        root = Path(directory)
        source = root / 'lease.docx'
        source.write_bytes(body)
        result = subprocess.run([
            os.environ.get('LIBREOFFICE_BIN', 'libreoffice'), '-env:UserInstallation=' + (root / 'profile').as_uri(),
            '--headless', '--convert-to', 'pdf:writer_pdf_Export',
            '--outdir', str(root), str(source)
        ], capture_output=True, timeout=90, check=False)
        pdf = root / 'lease.pdf'
        if result.returncode or not pdf.exists() or not pdf.read_bytes().startswith(b'%PDF-'):
            raise RuntimeError('Conversion failed')
        return pdf.read_bytes()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass  # Avoid recording request identifiers or document data.

    def reply(self, code, body=b'', content_type='text/plain; charset=utf-8'):
        self.send_response(code)
        origin = self.headers.get('Origin', '')
        if origin in self.server.allowed_origins:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.reply(204 if self.headers.get('Origin') in self.server.allowed_origins else 403)

    def do_GET(self):
        self.reply(200, b'PDF service ready') if self.path == '/health' else self.reply(404)

    def do_POST(self):
        if self.path != '/convert':
            return self.reply(404)
        if self.headers.get('Origin') not in self.server.allowed_origins:
            return self.reply(403, b'Origin not allowed')
        expected = 'Bearer ' + self.server.token
        if not hmac.compare_digest(self.headers.get('Authorization', ''), expected):
            return self.reply(401, b'Authentication required')
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return self.reply(400)
        if not 0 < length <= MAX_BODY:
            return self.reply(413)
        if not SLOTS.acquire(blocking=False):
            return self.reply(429, b'Converter busy; try again')
        try:
            self.connection.settimeout(30)
            body = self.rfile.read(length)
            if len(body) != length:
                return self.reply(400)
            self.reply(200, convert(body), 'application/pdf')
        except ValueError as exc:
            self.reply(400, str(exc).encode())
        except subprocess.TimeoutExpired:
            self.reply(504, b'Conversion timed out')
        except Exception:
            self.reply(500, b'Conversion failed; check installed fonts and LibreOffice')
        finally:
            SLOTS.release()


if __name__ == '__main__':
    token = os.environ.get('PDF_ACCESS_TOKEN', '')
    if len(token) < 32:
        raise SystemExit('Set PDF_ACCESS_TOKEN to a random secret of at least 32 characters.')
    server = ThreadingHTTPServer(('0.0.0.0', 8080), Handler)
    server.token = token
    server.allowed_origins = set(os.environ.get('ALLOWED_ORIGINS', 'https://nakulkpadi.github.io').split(','))
    server.serve_forever()
