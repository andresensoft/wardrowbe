import json
from pathlib import Path

_THEMES_PATH = Path(__file__).parent.parent / "data" / "themes.json"
_DATA = json.loads(_THEMES_PATH.read_text())

DEFAULT_THEME: str = _DATA["default"]

# Order is the order the theme gallery renders; keep it stable.
SUPPORTED_THEMES: tuple[str, ...] = tuple(_DATA["supported"])

DEFAULT_DESIGN: str = _DATA["designs"]["default"]
DEFAULT_FONT: str = _DATA["fonts"]["default"]
DEFAULT_CORNERS: str = _DATA["corners"]["default"]

# What a user picks from, by profile field. Each choice is independent of the others.
THEME_CHOICES: dict[str, tuple[str, ...]] = {
    "color_theme": SUPPORTED_THEMES,
    "theme_design": tuple(_DATA["designs"]["supported"]),
    "theme_font": tuple(_DATA["fonts"]["supported"]),
    "theme_corners": tuple(_DATA["corners"]["supported"]),
}

# The views each part of the app can be shown in. A design picks one per part, a user may override it.
THEME_LAYOUTS: dict[str, tuple[str, ...]] = {
    part: tuple(views) for part, views in _DATA["layouts"].items()
}

ACCENT_COLOR_PATTERN = r"^#[0-9a-fA-F]{6}$"


def is_supported_choice(field: str, value: object) -> bool:
    return isinstance(value, str) and value in THEME_CHOICES[field]


def is_supported_layout(part: str, view: object) -> bool:
    return isinstance(view, str) and view in THEME_LAYOUTS.get(part, ())
