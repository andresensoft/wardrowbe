import asyncio
import logging
from dataclasses import dataclass
from typing import Annotated, TypeVar
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, ValidationError

from app.models.item import ClothingItem
from app.models.user import User
from app.plugins.client import PluginError, call_plugin
from app.plugins.config import HookName, PluginConfig, get_plugins
from app.services.weather_service import WeatherData
from app.utils.clothing import (
    covered_regions,
    deduplicate_by_body_slot,
    has_wearable_piece,
    missing_regions,
)

logger = logging.getLogger(__name__)

MAX_NOTE_LENGTH = 6000
OUTFIT_HOOKS: frozenset[HookName] = frozenset({"outfit.prepare", "outfit.check"})
WEATHER_FIELDS = (
    "temperature",
    "feels_like",
    "temp_min",
    "temp_max",
    "window_min",
    "window_max",
    "humidity",
    "precipitation_chance",
    "precipitation_mm",
    "wind_speed",
    "uv_index",
    "condition",
)

Answer = TypeVar("Answer", bound=BaseModel)


class PrepareAnswer(BaseModel):
    exclude_item_ids: list[UUID] = []
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=MAX_NOTE_LENGTH)] = ""
    essentials_only: bool = False


class OutfitVerdict(BaseModel):
    index: int = Field(ge=0)
    reject: bool = False
    remove_item_ids: list[UUID] = []
    add_item_ids: list[UUID] = []


class CheckAnswer(BaseModel):
    outfits: list[OutfitVerdict] = []


def _describe(item: ClothingItem) -> dict:
    return {
        "id": str(item.id),
        "type": item.type,
        "subtype": item.subtype,
        "name": item.name,
        "description": item.ai_description,
        "primary_color": item.primary_color,
        "colors": item.colors or [],
        "pattern": item.pattern,
        "material": item.material,
        "style": item.style or [],
        "formality": item.formality,
        "season": item.season or [],
        "fit": (item.tags or {}).get("fit"),
        "last_worn_at": item.last_worn_at.isoformat() if item.last_worn_at else None,
    }


async def _ask(
    plugin: PluginConfig, hook: HookName, data: dict, answer: type[Answer]
) -> Answer | None:
    """The plugin's answer, or None when it failed: a suggestion never depends on a plugin."""
    try:
        return answer.model_validate_json(await call_plugin(plugin, hook, data) or b"{}")
    except PluginError as e:
        logger.warning("Plugin %s failed at %s, going on without it: %s", plugin.name, hook, e)
    except ValidationError as e:
        logger.warning(
            "Plugin %s sent an invalid answer to %s, going on without it: %d errors",
            plugin.name,
            hook,
            e.error_count(),
        )
    return None


@dataclass
class OutfitRules:
    """The outfit rules of every plugin that applies to one user, for one suggestion."""

    plugins: list[PluginConfig]
    context: dict
    required: set[UUID]
    # Whether a plugin asked in `prepare` for looks that need no footwear.
    essentials_only: bool = False

    @property
    def optional_regions(self) -> frozenset[str]:
        return frozenset({"feet"}) if self.essentials_only else frozenset()

    @classmethod
    def for_user(
        cls,
        user: User,
        *,
        occasion: str,
        time_of_day: str,
        day: str,
        season: str,
        weather: WeatherData,
        required: set[UUID],
    ) -> "OutfitRules":
        reported = weather.to_dict()
        return cls(
            plugins=[
                p
                for p in get_plugins()
                if not OUTFIT_HOOKS.isdisjoint(p.hooks)
                and p.applies_to(user.id, user.email, user.disabled_plugins)
            ],
            context={
                "user_id": str(user.id),
                "occasion": occasion,
                "time_of_day": time_of_day,
                "date": day,
                "season": season,
                "weather": {field: reported[field] for field in WEATHER_FIELDS},
            },
            required=required,
        )

    def _with_hook(self, hook: HookName) -> list[PluginConfig]:
        return [p for p in self.plugins if hook in p.hooks]

    def _data(self, items: list[ClothingItem]) -> dict:
        return {
            **self.context,
            "required_item_ids": sorted(str(iid) for iid in self.required),
            "items": [_describe(item) for item in items],
        }

    async def prepare(self, items: list[ClothingItem]) -> tuple[list[ClothingItem], str]:
        """The items left to choose from, and the plugins' notes for the AI."""
        plugins = self._with_hook("outfit.prepare")
        if not plugins:
            return items, ""
        data = self._data(items)
        answers = await asyncio.gather(
            *(_ask(p, "outfit.prepare", data, PrepareAnswer) for p in plugins)
        )

        self.essentials_only = any(answer and answer.essentials_only for answer in answers)
        notes = []
        for plugin, answer in zip(plugins, answers, strict=True):
            if answer is None:
                continue
            # One line per note, so that a note cannot imitate another section of the prompt.
            if note := " ".join(answer.note.split()):
                notes.append(note)
            excluded = set(answer.exclude_item_ids) - self.required
            left = [item for item in items if item.id not in excluded]
            if len(left) == len(items):
                continue
            lost = _dressable(items) - _dressable(left)
            if len(left) < 2 or lost - self.optional_regions:
                logger.warning(
                    "Plugin %s excluded too much to dress in, ignoring its exclusions", plugin.name
                )
                continue
            items = left
        return items, "\n".join(f"- {note}" for note in notes)

    async def check(
        self, outfits: list[list[UUID]], items: list[ClothingItem]
    ) -> list[list[UUID] | None]:
        """Each outfit as the plugins leave it, or None for one they turned down."""
        checked: list[list[UUID] | None] = list(outfits)
        plugins = self._with_hook("outfit.check")
        if not plugins or not outfits:
            return checked
        data = self._data(items)
        item_types = {item.id: (item.type or "").lower() for item in items}

        for plugin in plugins:
            open_outfits = {n: ids for n, ids in enumerate(checked) if ids is not None}
            if not open_outfits:
                break
            answer = await _ask(
                plugin,
                "outfit.check",
                {
                    **data,
                    "outfits": [
                        {"index": n, "item_ids": [str(iid) for iid in ids]}
                        for n, ids in open_outfits.items()
                    ],
                },
                CheckAnswer,
            )
            for verdict in answer.outfits if answer else []:
                current = checked[verdict.index] if verdict.index in open_outfits else None
                if current is not None:
                    checked[verdict.index] = self._apply(plugin, verdict, current, item_types)
        return checked

    def _apply(
        self,
        plugin: PluginConfig,
        verdict: OutfitVerdict,
        outfit: list[UUID],
        item_types: dict[UUID, str],
    ) -> list[UUID] | None:
        if verdict.reject:
            logger.info("Plugin %s turned an outfit down", plugin.name)
            return None
        removed = set(verdict.remove_item_ids) - self.required
        kept = [iid for iid in outfit if iid not in removed]
        added = [
            iid
            for iid in dict.fromkeys(verdict.add_item_ids)
            if iid in item_types and iid not in kept
        ]
        if len(kept) == len(outfit) and not added:
            return outfit

        wanted = kept + added
        changed = deduplicate_by_body_slot(
            wanted, item_types, mandatory_item_ids=self.required | set(added)
        )
        # The outfit broke the plugin's rule before the change, so it is dropped rather than
        # kept as it was when the change leaves nothing to wear or takes a requested piece out.
        lost_required = (self.required & set(outfit)) - set(changed)
        if (
            lost_required
            or not has_wearable_piece(changed, item_types)
            or missing_regions(changed, item_types, self.optional_regions)
        ):
            logger.warning("Plugin %s left an outfit incomplete, dropping it", plugin.name)
            return None
        return changed


def _dressable(items: list[ClothingItem]) -> set[str]:
    types = {item.id: (item.type or "").lower() for item in items}
    return covered_regions(list(types), types)
