"""let each account switch plugins off and say which plugin uses an API key

Revision ID: a4e8c2b6d0f5
Revises: f7c1d9e2a8b3
Create Date: 2026-12-22

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "a4e8c2b6d0f5"
down_revision: str | None = "f7c1d9e2a8b3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "disabled_plugins",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default="[]",
            nullable=False,
        ),
    )
    op.add_column("api_keys", sa.Column("plugin", sa.String(length=50), nullable=True))


def downgrade() -> None:
    op.drop_column("api_keys", "plugin")
    op.drop_column("users", "disabled_plugins")
