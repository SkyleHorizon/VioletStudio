"""Бэкенд Violet Studio: отдаёт сайт из public/ и принимает заявки с request.html.

Запуск для разработки (из корня репозитория):
    flask --app backend.app run --debug
"""
import logging
import os
import re
import threading
import time
from collections import defaultdict, deque
from pathlib import Path

import click
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from werkzeug.middleware.proxy_fix import ProxyFix

from . import delivery, mailer, storage

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"

# Тема обращения: заявка на проект или общий вопрос (переключатель на request.html).
# Без темы — заявка на проект, как было до переключателя.
TOPICS = ("project", "question")
SERVICES = ("Айдентика", "Сайт", "Анимация", "Другое")
LIMITS = {"project": 1800, "person": 100, "email": 254}
EMAIL_RE = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
# Управляющие символы, кроме табуляции и переводов строки.
CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
HONEYPOT = "website"
# Дата редакции public/privacy.html. Меняйте вместе с текстом политики:
# у каждой заявки в базе записано, с какой редакцией согласился клиент.
POLICY_VERSION = "2026-12-13"

log = logging.getLogger(__name__)


def validate(payload):
    """Возвращает (очищенные данные, ошибки по полям)."""
    data, errors = {}, {}

    topic = payload.get("topic") or "project"
    if topic not in TOPICS:
        errors["topic"] = "Выберите тему: новый проект или общий вопрос."
        topic = "project"
    data["topic"] = topic
    question = topic == "question"

    # Услугу выбирают только для проекта; у вопроса её нет, даже если прислали
    service = "" if question else payload.get("service")
    if not question and service not in SERVICES:
        errors["service"] = "Выберите, что нужно сделать."
    data["service"] = service

    for field, empty_message in (
        ("project", "Напишите ваш вопрос." if question else "Расскажите немного о проекте."),
        ("person", "Укажите, как к вам обращаться."),
        ("email", "Укажите электронную почту."),
    ):
        value = payload.get(field)
        value = value.strip() if isinstance(value, str) else ""
        if field != "project":
            value = " ".join(value.split())  # имя и почта — в одну строку
        if not value:
            errors[field] = empty_message
        elif len(value) > LIMITS[field]:
            errors[field] = f"Не больше {LIMITS[field]} символов."
        elif CONTROL_RE.search(value):
            errors[field] = "Поле содержит недопустимые символы."
        data[field] = value

    if "email" not in errors and not EMAIL_RE.fullmatch(data["email"]):
        errors["email"] = "Проверьте адрес почты."

    if payload.get("consent") in (True, "yes", "on"):
        data["consent"] = POLICY_VERSION
    else:
        errors["consent"] = "Нужно согласие на обработку персональных данных."

    return data, errors


class RateLimiter:
    """Не больше `limit` заявок с одного адреса за `window` секунд.

    Счётчики живут в памяти процесса: при нескольких воркерах лимит
    действует на каждый воркер отдельно.
    """

    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.hits = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key):
        now = time.monotonic()
        with self.lock:
            hits = self.hits[key]
            while hits and now - hits[0] > self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                return False
            hits.append(now)
            return True


def create_app(config=None):
    load_dotenv(ROOT / ".env")
    # Ничего не меняет, если логирование уже настроено (например, gunicorn).
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    app = Flask(__name__, static_folder=str(PUBLIC), static_url_path="")
    app.config.update(
        DATABASE=os.environ.get("DATABASE", str(ROOT / "data" / "requests.db")),
        MAX_CONTENT_LENGTH=64 * 1024,
        RATE_LIMIT=int(os.environ.get("RATE_LIMIT", "5")),
        RATE_WINDOW=int(os.environ.get("RATE_WINDOW", "600")),
        SMTP=mailer.SmtpSettings.from_env(),
        TRUST_PROXY=os.environ.get("TRUST_PROXY") == "1",
    )
    app.config.update(config or {})

    if app.config["TRUST_PROXY"]:
        # За nginx: брать адрес клиента из X-Forwarded-For.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

    storage.init(app.config["DATABASE"])
    delivery.init(app)  # сжатие и кэш файлов сайта
    limiter = RateLimiter(app.config["RATE_LIMIT"], app.config["RATE_WINDOW"])

    @app.get("/")
    def index():
        return send_from_directory(PUBLIC, "index.html")

    @app.get("/api/health")
    def health():
        return jsonify(ok=True)

    @app.post("/api/requests")
    def create_request():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify(ok=False, error="Ожидается JSON."), 415

        if payload.get(HONEYPOT):
            # Бот заполнил скрытое поле. Отвечаем как обычно, но не сохраняем.
            return jsonify(ok=True), 201

        if not limiter.allow(request.remote_addr or "unknown"):
            return jsonify(ok=False, error="Слишком много заявок подряд. Попробуйте через несколько минут."), 429

        data, errors = validate(payload)
        if errors:
            return jsonify(ok=False, errors=errors), 400

        request_id = storage.add(app.config["DATABASE"], data)
        log.info("Заявка №%s сохранена", request_id)

        settings = app.config["SMTP"]
        if settings:
            try:
                mailer.send(settings, request_id, data)
                storage.mark_notified(app.config["DATABASE"], request_id)
            except Exception:
                # Заявка уже сохранена: ошибка почты не должна её терять.
                log.exception("Не удалось отправить уведомление о заявке №%s", request_id)

        return jsonify(ok=True, id=request_id), 201

    @app.cli.command("requests")
    @click.option("--limit", default=20, show_default=True, help="Сколько последних заявок показать.")
    def list_requests(limit):
        """Показать последние заявки."""
        for row in reversed(storage.latest(app.config["DATABASE"], limit)):
            mark = "✉" if row["notified"] else " "
            kind = "Вопрос" if row["topic"] == "question" else row["service"]
            click.echo(f"\n№{row['id']} {mark} {row['created_at']}  {kind}")
            click.echo(f"{row['person']} <{row['email']}>")
            click.echo(row["project"])

    return app
