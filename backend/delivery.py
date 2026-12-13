"""Как сайт отдаётся браузеру: сжатие текстовых файлов и кэш.

Сжатие (gzip) — для HTML, CSS, JS и SVG от 1 КБ, если браузер его
принимает. Сжатые варианты хранятся в памяти по ETag файла, так что
каждый файл сжимается один раз. Если перед сайтом стоит nginx со своим
сжатием, он увидит готовый Content-Encoding и сжимать повторно не будет.

Кэш: файлы с версией в имени (js/vendor/, fonts/) не меняются, браузер
хранит их год, не переспрашивая сервер. Остальные файлы браузер, как и
раньше, проверяет при каждом визите (ETag, ответ 304 без тела).
"""
import gzip
import mimetypes
import threading
from collections import OrderedDict

from flask import request

# Python на Windows не знает .woff2: без этого шрифт уходил бы как
# application/octet-stream.
mimetypes.add_type("font/woff2", ".woff2")

COMPRESSIBLE = ("text/", "application/javascript", "application/json", "image/svg+xml")
MIN_SIZE = 1024
IMMUTABLE = ("/js/vendor/", "/fonts/")
IMMUTABLE_CACHE = "public, max-age=31536000, immutable"


class _Compressed:
    """Сжатые варианты файлов: несколько десятков последних."""

    def __init__(self, size):
        self.size = size
        self.items = OrderedDict()
        self.lock = threading.Lock()

    def get(self, key):
        with self.lock:
            body = self.items.get(key)
            if body is not None:
                self.items.move_to_end(key)
            return body

    def put(self, key, body):
        with self.lock:
            self.items[key] = body
            self.items.move_to_end(key)
            while len(self.items) > self.size:
                self.items.popitem(last=False)


def init(app):
    compressed = _Compressed(64)

    @app.after_request
    def deliver(response):
        if request.path.startswith(IMMUTABLE) and response.status_code in (200, 304):
            response.headers["Cache-Control"] = IMMUTABLE_CACHE
        _compress(response, compressed)
        return response


def _compress(response, compressed):
    if response.status_code != 200 or request.method == "HEAD":
        return
    if response.headers.get("Content-Encoding"):
        return
    if not (response.mimetype or "").startswith(COMPRESSIBLE):
        return
    # Ответ зависит от того, принимает ли браузер сжатие: это нужно знать
    # и промежуточным кэшам
    response.vary.add("Accept-Encoding")
    if request.accept_encodings["gzip"] <= 0:
        return
    response.direct_passthrough = False  # файл читается целиком, чтобы его сжать
    data = response.get_data()
    if len(data) < MIN_SIZE:
        return
    etag, _ = response.get_etag()
    key = (request.path, etag) if etag else None
    body = compressed.get(key) if key else None
    if body is None:
        body = gzip.compress(data, compresslevel=6, mtime=0)
        if key:
            compressed.put(key, body)
    response.set_data(body)
    response.headers["Content-Encoding"] = "gzip"
    if etag:
        # Слабый ETag: сжатый и несжатый ответы — один и тот же файл, и
        # повторный запрос с ним по-прежнему получает 304
        response.set_etag(etag, weak=True)
