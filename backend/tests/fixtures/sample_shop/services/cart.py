"""Shopping cart service."""

from __future__ import annotations

from models.product import Product
from ..utils.pricing import calculate_subtotal


class CartService:
    """Manages cart items, totals, and checkout hooks."""

    def __init__(self, tax_rate: float = 0.0) -> None:
        self.tax_rate = tax_rate
        self.items: list[tuple[Product, int]] = []
        self._cached_subtotal: float = 0.0

    def add_item(self, product: Product, quantity: int = 1) -> None:
        """Add a product and refresh the cached subtotal."""
        if not product.validate_price():
            raise ValueError("Invalid product price")
        self.items.append((product, quantity))
        self._recalculate()

    def _recalculate(self) -> float:
        """Recompute and cache the cart subtotal."""
        pairs = [(item.price, qty) for item, qty in self.items]
        self._cached_subtotal = calculate_subtotal(pairs)
        return self._cached_subtotal

    def on_checkout_complete(self, total: float) -> str:
        """Default post-checkout hook."""
        return f"Receipt issued for {total:.2f}"

    def notify_plugins(self, hook_name: str, total: float) -> str:
        """Dynamically invoke a checkout hook via getattr."""
        handler = getattr(self, hook_name)
        return handler(total)

    def checkout(self) -> float:
        """Finalize the cart and return the grand total."""
        subtotal = self._recalculate()
        grand_total = round(subtotal * (1.0 + self.tax_rate), 2)
        self.notify_plugins("on_checkout_complete", grand_total)
        return grand_total
