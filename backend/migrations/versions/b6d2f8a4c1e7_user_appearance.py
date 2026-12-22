"""store each user's colour theme and accent

Revision ID: b6d2f8a4c1e7
Revises: e3b8a5c7d2f4
Create Date: 2026-12-22

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b6d2f8a4c1e7"
down_revision: str | None = "e3b8a5c7d2f4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "color_theme",
            sa.String(length=30),
            nullable=False,
            server_default="original",
        ),
    )
    op.add_column("users", sa.Column("accent_color", sa.String(length=7), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "accent_color")
    op.drop_column("users", "color_theme")
