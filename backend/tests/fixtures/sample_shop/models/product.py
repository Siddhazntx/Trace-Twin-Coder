"""Product domain model and category helpers."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Product:
    """Represents a purchasable item in the catalog."""

    sku: str
    name: str
    price: float
    tags: list[str] = field(default_factory=list)

    def validate_price(self) -> bool:
        """Return True if the product price is non-negative."""
        return self.price >= 0.0

    def apply_discount(self, percent: float) -> float:
        """Compute discounted unit price after validating base price."""
        if not self.validate_price():
            raise ValueError("Price cannot be negative")
        clamped = max(0.0, min(percent, 100.0))
        return round(self.price * (1.0 - clamped / 100.0), 2)


def count_nested_categories(tree: dict[str, dict]) -> int:
    """Recursively count total category nodes in a nested dictionary."""
    total = 0
    for subtree in tree.values():
        total += 1
        if isinstance(subtree, dict) and subtree:
            total += count_nested_categories(subtree)
    return total
