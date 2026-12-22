"""store the views a user picked over those of the theme

Revision ID: c4e9a1f7b3d6
Revises: a4e8c2b6d0f5
Create Date: 2026-12-22

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c4e9a1f7b3d6"
down_revision: str | None = "a4e8c2b6d0f5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("theme_layout", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "theme_layout")
