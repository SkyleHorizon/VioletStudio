"""Как сайт отдаётся браузеру: сжатие, кэш, типы файлов (backend/delivery.py)."""
import gzip

import pytest

from backend import app as app_module


@pytest.fixture
def client(tmp_path):
    app = app_module.create_app({"DATABASE": str(tmp_path / "test.db"), "SMTP": None, "TESTING": True})
    return app.test_client()


def read(path):
    return (app_module.PUBLIC / path).read_bytes()


def test_script_is_gzipped_when_accepted(client):
    res = client.get("/js/motion.js", headers={"Accept-Encoding": "gzip, deflate, br"})
    assert res.status_code == 200
    assert res.headers["Content-Encoding"] == "gzip"
    assert "Accept-Encoding" in res.headers["Vary"]
    assert gzip.decompress(res.data) == read("js/motion.js")
    assert int(res.headers["Content-Length"]) == len(res.data) < len(read("js/motion.js")) / 2


def test_no_gzip_without_accept_encoding(client):
    res = client.get("/css/styles.css")
    assert "Content-Encoding" not in res.headers
    assert res.data == read("css/styles.css")
    assert "Accept-Encoding" in res.headers["Vary"]


def test_home_page_is_gzipped(client):
    res = client.get("/", headers={"Accept-Encoding": "gzip"})
    assert res.headers["Content-Encoding"] == "gzip"
    assert gzip.decompress(res.data) == read("index.html")


def test_gzipped_file_still_revalidates(client):
    first = client.get("/js/hero3d.js", headers={"Accept-Encoding": "gzip"})
    etag = first.headers["ETag"]
    assert etag.startswith('W/"')
    again = client.get("/js/hero3d.js", headers={"Accept-Encoding": "gzip", "If-None-Match": etag})
    assert again.status_code == 304
    assert again.data == b""


def test_same_file_is_compressed_once(client):
    a = client.get("/js/world3d.js", headers={"Accept-Encoding": "gzip"})
    b = client.get("/js/world3d.js", headers={"Accept-Encoding": "gzip"})
    assert a.data == b.data


def test_fonts_are_not_gzipped_and_have_font_type(client):
    res = client.get("/fonts/manrope-v23-latin.woff2", headers={"Accept-Encoding": "gzip"})
    assert res.status_code == 200
    assert res.mimetype == "font/woff2"
    assert "Content-Encoding" not in res.headers


@pytest.mark.parametrize("path", ["/fonts/manrope-v23-cyrillic.woff2", "/js/vendor/three-0.187.0.min.js"])
def test_versioned_files_are_cached_for_a_year(client, path):
    res = client.get(path, headers={"Accept-Encoding": "gzip"})
    assert res.status_code == 200
    assert res.headers["Cache-Control"] == "public, max-age=31536000, immutable"


def test_own_scripts_are_still_revalidated(client):
    res = client.get("/js/motion.js")
    assert "immutable" not in res.headers.get("Cache-Control", "")


def test_three_is_served_compressed(client):
    res = client.get("/js/vendor/three-0.187.0.min.js", headers={"Accept-Encoding": "gzip"})
    assert res.headers["Content-Encoding"] == "gzip"
    assert len(res.data) < 250 * 1024


def test_favicon_is_served(client):
    res = client.get("/favicon.svg")
    assert res.status_code == 200
    assert res.mimetype == "image/svg+xml"


def test_api_answers_are_unchanged(client):
    res = client.get("/api/health", headers={"Accept-Encoding": "gzip"})
    assert res.get_json() == {"ok": True}
    assert "Content-Encoding" not in res.headers  # меньше 1 КБ — не сжимается


def test_pages_do_not_load_google_fonts():
    for page in ("index.html", "request.html", "privacy.html"):
        html = read(page).decode("utf-8")
        assert "fonts.googleapis.com" not in html
        assert 'rel="icon" href="favicon.svg"' in html
