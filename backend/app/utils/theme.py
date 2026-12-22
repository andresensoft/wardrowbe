import json
from pathlib import Path

_THEMES_PATH = Path(__file__).parent.parent / "data" / "themes.json"
_DATA = json.loads(_THEMES_PATH.read_text())

DEFAULT_THEME: str = _DATA["default"]

# Order is the order the theme gallery renders; keep it stable.
SUPPORTED_THEMES: tuple[str, ...] = tuple(_DATA["supported"])

ACCENT_COLOR_PATTERN = r"^#[0-9a-fA-F]{6}$"


def is_supported_theme(value: object) -> bool:
    return isinstance(value, str) and value in SUPPORTED_THEMES
