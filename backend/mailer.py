"""Уведомление студии о новой заявке или вопросе по SMTP."""
import os
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr


@dataclass(frozen=True)
class SmtpSettings:
    host: str
    port: int
    user: str
    password: str
    sender: str
    recipient: str
    starttls: bool = True

    @classmethod
    def from_env(cls):
        """Читает настройки из окружения. Без SMTP_HOST уведомления выключены."""
        host = os.environ.get("SMTP_HOST", "").strip()
        if not host:
            return None
        user = os.environ.get("SMTP_USER", "")
        return cls(
            host=host,
            port=int(os.environ.get("SMTP_PORT", "587")),
            user=user,
            password=os.environ.get("SMTP_PASSWORD", ""),
            sender=os.environ.get("MAIL_FROM", user),
            recipient=os.environ.get("MAIL_TO", "hello@violet.studio"),
            starttls=os.environ.get("SMTP_STARTTLS", "1") != "0",
        )


def build_message(settings, request_id, data):
    question = data.get("topic") == "question"
    message = EmailMessage()
    if question:
        message["Subject"] = f"Вопрос №{request_id}"
        kind = "Тема: общий вопрос"
    else:
        message["Subject"] = f"Заявка №{request_id} — {data['service']}"
        kind = f"Направление: {data['service']}"
    message["From"] = settings.sender
    message["To"] = settings.recipient
    message["Reply-To"] = formataddr((data["person"], data["email"]))
    message.set_content(
        f"{kind}\n"
        f"Имя: {data['person']}\n"
        f"Почта: {data['email']}\n\n"
        f"{data['project']}\n"
    )
    return message


def send(settings, request_id, data):
    message = build_message(settings, request_id, data)
    if settings.port == 465:
        smtp = smtplib.SMTP_SSL(settings.host, settings.port, timeout=10)
    else:
        smtp = smtplib.SMTP(settings.host, settings.port, timeout=10)
    with smtp:
        if settings.port != 465 and settings.starttls:
            smtp.starttls()
        if settings.user:
            smtp.login(settings.user, settings.password)
        smtp.send_message(message)
