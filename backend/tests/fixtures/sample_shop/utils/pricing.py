"""Pricing and formatting utilities."""

from __future__ import annotations


def calculate_subtotal(items: list[tuple[float, int]]) -> float:
    """Sum unit_price * quantity for all positive-quantity items."""
    total = 0.0
    for price, qty in items:
        if qty <= 0:
            continue
        total += price * qty
    return round(total, 2)


def compute_discounted_order(
    items: list[tuple[float, int]],
    discount_pct: float,
    tax_rate: float,
) -> float:
    """Compute final order total after discount and tax."""
    subtotal = 0.0
    for price, qty in items:
        if qty <= 0:
            continue
        subtotal += price * qty
    discounted = subtotal * (1.0 - discount_pct / 100.0)
    return round(discounted * (1.0 + tax_rate), 2)


def format_currency(amount: float, symbol: str = "$") -> str:
    """Format a numeric amount as a currency string."""
    return f"{symbol}{amount:,.2f}"
