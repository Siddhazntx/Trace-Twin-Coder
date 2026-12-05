"""Billing helpers containing exact and near-duplicate pricing logic."""

from __future__ import annotations


def compute_invoice_subtotal(line_items: list[tuple[float, int]]) -> float:
    """Exact clone of calculate_subtotal with renamed parameters."""
    total = 0.0
    for unit_price, count in line_items:
        if count <= 0:
            continue
        total += unit_price * count
    return round(total, 2)


def compute_discounted_invoice(
    line_items: list[tuple[float, int]],
    discount_pct: float,
    tax_rate: float,
) -> float:
    """Near clone of compute_discounted_order with an extra rounding step."""
    subtotal = 0.0
    for unit_price, count in line_items:
        if count <= 0:
            continue
        subtotal += unit_price * count
    discounted = subtotal * (1.0 - discount_pct / 100.0)
    taxed = discounted * (1.0 + tax_rate)
    return round(taxed, 2)
