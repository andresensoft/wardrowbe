from io import BytesIO

import pytest
from httpx import AsyncClient
from PIL import Image
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.item import ClothingItem, ItemStatus
from app.models.user import User
from app.services.image_service import ImageService

GREEN = (10, 200, 30)
BLUE = (0, 0, 255)
RIGHT_HALF = {"left": 0.5, "top": 0, "width": 0.5, "height": 1}


async def _make_item(db_session: AsyncSession, user: User, **overrides) -> ClothingItem:
    """An item whose photo is green on the left and blue on the right."""
    photo = Image.new("RGB", (400, 600), GREEN)
    photo.paste(BLUE, (200, 0, 400, 600))
    data = BytesIO()
    photo.save(data, format="JPEG")
    paths = await ImageService().process_and_store(
        user_id=user.id, image_data=data.getvalue(), original_filename="test.jpg"
    )
    names = ("image_path", "medium_path", "thumbnail_path", "image_hash")
    values = {name: paths[name] for name in names}
    item = ClothingItem(
        user_id=user.id, type="shirt", status=ItemStatus.ready, **(values | overrides)
    )
    db_session.add(item)
    await db_session.commit()
    await db_session.refresh(item)
    return item


def _open(path: str) -> Image.Image:
    return Image.open(ImageService().get_image_path(path)).convert("RGB")


@pytest.mark.asyncio
async def test_crop_keeps_the_box_in_every_size_under_new_names(
    client: AsyncClient, test_user, auth_headers, db_session: AsyncSession
):
    item = await _make_item(db_session, test_user)
    before = item.image_path, item.medium_path, item.thumbnail_path

    response = await client.post(
        f"/api/v1/items/{item.id}/crop", json=RIGHT_HALF, headers=auth_headers
    )

    assert response.status_code == 200
    await db_session.refresh(item)
    after = item.image_path, item.medium_path, item.thumbnail_path
    assert not set(before) & set(after)
    assert _open(item.image_path).size == (200, 600)
    for path in after:
        red, green, blue = _open(path).getpixel((20, 20))
        assert blue > 200 and red < 50 and green < 50


@pytest.mark.asyncio
async def test_crop_leaves_the_backup_of_the_original_whole(
    client: AsyncClient, test_user, auth_headers, db_session: AsyncSession
):
    backup = (await _make_item(db_session, test_user)).image_path
    item = await _make_item(db_session, test_user, original_image_path=backup)

    response = await client.post(
        f"/api/v1/items/{item.id}/crop", json=RIGHT_HALF, headers=auth_headers
    )

    assert response.status_code == 200
    await db_session.refresh(item)
    assert item.original_image_path == backup
    assert _open(backup).size == (400, 600)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "box",
    [
        {"left": 0.5, "top": 0, "width": 0.6, "height": 1},
        {"left": 0, "top": 0, "width": 0.001, "height": 1},
        {"left": -0.1, "top": 0, "width": 0.5, "height": 1},
    ],
)
async def test_crop_refuses_a_box_that_does_not_fit(
    client: AsyncClient, test_user, auth_headers, db_session: AsyncSession, box
):
    item = await _make_item(db_session, test_user)

    response = await client.post(f"/api/v1/items/{item.id}/crop", json=box, headers=auth_headers)

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_crop_of_an_unknown_item_is_not_found(client: AsyncClient, test_user, auth_headers):
    response = await client.post(
        "/api/v1/items/00000000-0000-0000-0000-000000000000/crop",
        json=RIGHT_HALF,
        headers=auth_headers,
    )

    assert response.status_code == 404
