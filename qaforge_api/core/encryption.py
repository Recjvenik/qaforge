"""
Encryption utilities for field-level secret encryption using Fernet (symmetric).
The SECRET_ENCRYPTION_KEY env var acts as the KMS key.
"""
import base64
import json
import os

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


def _get_fernet() -> Fernet:
    key = settings.SECRET_ENCRYPTION_KEY
    if not key:
        # Auto-generate a dev key (not persistent — don't use in production!)
        key = Fernet.generate_key().decode()
        settings.SECRET_ENCRYPTION_KEY = key
    if isinstance(key, str):
        key = key.encode()
    return Fernet(key)


def encrypt_dict(data: dict) -> str:
    """Encrypt a dict to a base64 string. Returns empty string for empty dict."""
    if not data:
        return ''
    fernet = _get_fernet()
    plaintext = json.dumps(data).encode()
    return fernet.encrypt(plaintext).decode()


def decrypt_dict(token: str) -> dict:
    """Decrypt a base64 token back to a dict. Returns {} on failure."""
    if not token:
        return {}
    try:
        fernet = _get_fernet()
        plaintext = fernet.decrypt(token.encode())
        return json.loads(plaintext)
    except (InvalidToken, Exception):
        return {}


def redact_secrets(text: str, secret_values: list[str]) -> str:
    """Replace secret values in text with [REDACTED]."""
    for val in secret_values:
        if val and len(val) > 2:
            text = text.replace(val, '[REDACTED]')
    return text
