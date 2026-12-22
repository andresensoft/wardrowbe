"""merge the user appearance and API key migrations

Either one may already have run on its own, so neither is moved behind the other.

Revision ID: f7c1d9e2a8b3
Revises: b6d2f8a4c1e7, d6e7f8a9b0c1
Create Date: 2026-12-22

"""

from collections.abc import Sequence

revision: str = "f7c1d9e2a8b3"
down_revision: str | Sequence[str] | None = ("b6d2f8a4c1e7", "d6e7f8a9b0c1")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
