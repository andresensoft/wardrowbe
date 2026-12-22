"""store design, font and corners apart from the colour theme

Revision ID: e8b1c5d3a7f2
Revises: d2f7b3a9c5e1
Create Date: 2026-12-22

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e8b1c5d3a7f2"
down_revision: str | None = "d2f7b3a9c5e1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# What each theme used to bundle: its colours, design, font and corners.
_THEMES = {
    "bordeaux": ("bordeaux", "standard", "classic", "round"),
    "sage": ("sage", "standard", "book", "round"),
    "midnight": ("midnight", "standard", "modern", "slight"),
    "magazine": ("cherry", "magazine", "fashion", "square"),
    "boutique": ("sand", "boutique", "elegant", "slight"),
    "stack": ("sunshine", "stack", "soft", "extra"),
    "compact": ("cobalt", "compact", "clear", "round"),
}

_COLUMNS = {"theme_design": "standard", "theme_font": "clear", "theme_corners": "slight"}

_users = sa.table("users", sa.column("color_theme"), *(sa.column(name) for name in _COLUMNS))


def upgrade() -> None:
    for name, default in _COLUMNS.items():
        op.add_column(
            "users", sa.Column(name, sa.String(30), server_default=default, nullable=False)
        )
    for theme, (color, design, font, corners) in _THEMES.items():
        op.execute(
            _users.update()
            .where(_users.c.color_theme == theme)
            .values(color_theme=color, theme_design=design, theme_font=font, theme_corners=corners)
        )


def downgrade() -> None:
    # A theme stood for its design first, so a design other than the standard one decides.
    for theme, (color, design, _, _) in _THEMES.items():
        matches = (
            _users.c.color_theme == color
            if design == "standard"
            else _users.c.theme_design == design
        )
        op.execute(_users.update().where(matches).values(color_theme=theme))
    op.execute(
        _users.update()
        .where(_users.c.color_theme.in_(["cherry", "sand", "sunshine", "cobalt"]))
        .values(color_theme="original")
    )
    for name in _COLUMNS:
        op.drop_column("users", name)
