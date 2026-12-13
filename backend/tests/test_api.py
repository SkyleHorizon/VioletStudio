import pytest

from backend import app as app_module
from backend import mailer, storage

VALID = {
    "service": "Сайт",
    "project": "Нужен сайт для фестиваля.\nС афишей и билетами.",
    "person": "Анна",
    "email": "anna@example.com",
    "consent": "yes",
}


@pytest.fixture
def make_app(tmp_path):
    def factory(**config):
        settings = {"DATABASE": str(tmp_path / "test.db"), "SMTP": None, "TESTING": True}
        settings.update(config)
        return app_module.create_app(settings)
    return factory


@pytest.fixture
def app(make_app):
    return make_app()


@pytest.fixture
def client(app):
    return app.test_client()


def saved(app):
    return storage.latest(app.config["DATABASE"], 100)


def test_valid_request_is_saved(app, client):
    response = client.post("/api/requests", json=VALID)

    assert response.status_code == 201
    assert response.get_json() == {"ok": True, "id": 1}
    [row] = saved(app)
    assert row["service"] == "Сайт"
    assert row["project"] == VALID["project"]
    assert row["consent"] == app_module.POLICY_VERSION
    assert row["notified"] == 0


@pytest.mark.parametrize("consent", [None, "", "no", False, "true"])
def test_request_without_consent_is_rejected(app, client, consent):
    payload = {**VALID, "consent": consent}
    if consent is None:
        del payload["consent"]

    response = client.post("/api/requests", json=payload)

    assert response.status_code == 400
    assert list(response.get_json()["errors"]) == ["consent"]
    assert saved(app) == []


def test_consent_from_json_boolean(client):
    assert client.post("/api/requests", json={**VALID, "consent": True}).status_code == 201


def test_fields_are_trimmed(app, client):
    client.post("/api/requests", json={**VALID, "person": "  Анна \n Петрова ", "project": "  текст  "})

    [row] = saved(app)
    assert row["person"] == "Анна Петрова"
    assert row["project"] == "текст"


@pytest.mark.parametrize("change, field", [
    ({"service": "Взлом"}, "service"),
    ({"project": "   "}, "project"),
    ({"project": "я" * 1801}, "project"),
    ({"person": ""}, "person"),
    ({"person": "Анна\x00"}, "person"),
    ({"email": "anna"}, "email"),
    ({"email": "anna@example.com\r\nBcc: x@y.z"}, "email"),
    ({"email": None}, "email"),
])
def test_invalid_fields_are_rejected(app, client, change, field):
    response = client.post("/api/requests", json={**VALID, **change})

    assert response.status_code == 400
    assert field in response.get_json()["errors"]
    assert saved(app) == []


def test_long_cyrillic_text_fits(app, client):
    response = client.post("/api/requests", json={**VALID, "project": "я" * 1800})

    assert response.status_code == 201


def test_non_json_is_rejected(client):
    response = client.post("/api/requests", data="service=Сайт")

    assert response.status_code == 415


def test_honeypot_pretends_success_without_saving(app, client):
    response = client.post("/api/requests", json={**VALID, "website": "http://spam"})

    assert response.status_code == 201
    assert saved(app) == []


def test_rate_limit(make_app):
    client = make_app(RATE_LIMIT=2).test_client()

    codes = [client.post("/api/requests", json=VALID).status_code for _ in range(3)]

    assert codes == [201, 201, 429]


def test_notification_marks_request(make_app, monkeypatch):
    settings = mailer.SmtpSettings("smtp.test", 587, "u", "p", "site@test", "studio@test")
    app = make_app(SMTP=settings)
    sent = []
    monkeypatch.setattr(mailer, "send", lambda *args: sent.append(args))

    app.test_client().post("/api/requests", json=VALID)

    [(sent_settings, request_id, data)] = sent
    assert (sent_settings, request_id) == (settings, 1)
    assert data["email"] == VALID["email"]
    assert saved(app)[0]["notified"] == 1


def test_mail_failure_keeps_request(make_app, monkeypatch):
    settings = mailer.SmtpSettings("smtp.test", 587, "u", "p", "site@test", "studio@test")
    app = make_app(SMTP=settings)

    def broken(*args):
        raise OSError("SMTP недоступен")
    monkeypatch.setattr(mailer, "send", broken)

    response = app.test_client().post("/api/requests", json=VALID)

    assert response.status_code == 201
    assert saved(app)[0]["notified"] == 0


def test_message_has_reply_to_client():
    settings = mailer.SmtpSettings("smtp.test", 587, "u", "p", "site@test", "studio@test")

    message = mailer.build_message(settings, 7, VALID)

    assert message["Subject"] == "Заявка №7 — Сайт"
    assert "anna@example.com" in message["Reply-To"]
    assert VALID["project"] in message.get_content()


def test_site_is_served(client):
    assert b"violet" in client.get("/").data
    assert client.get("/request.html").status_code == 200
    assert client.get("/js/request-form.js").status_code == 200


def test_backend_files_are_not_served(client):
    assert client.get("/backend/app.py").status_code == 404
    assert client.get("/.env").status_code == 404
    assert client.get("/data/requests.db").status_code == 404
