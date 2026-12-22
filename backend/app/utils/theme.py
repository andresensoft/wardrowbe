import json
from pathlib import Path

_THEMES_PATH = Path(__file__).parent.parent / "data" / "themes.json"
_DATA = json.loads(_THEMES_PATH.read_text())

DEFAULT_THEME: str = _DATA["default"]

# Order is the order the theme gallery renders; keep it stable.
SUPPORTED_THEMES: tuple[str, ...] = tuple(_DATA["supported"])

# The views each part of the app can be shown in. A theme picks one per part, a user may override it.
THEME_LAYOUTS: dict[str, tuple[str, ...]] = {
    part: tuple(views) for part, views in _DATA["layouts"].items()
}

ACCENT_COLOR_PATTERN = r"^#[0-9a-fA-F]{6}$"


def is_supported_theme(value: object) -> bool:
    return isinstance(value, str) and value in SUPPORTED_THEMES


def is_supported_layout(part: str, view: object) -> bool:
    return isinstance(view, str) and view in THEME_LAYOUTS.get(part, ())
