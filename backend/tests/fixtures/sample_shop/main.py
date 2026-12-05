"""Entry point for the sample_shop fixture repository."""

import utils.pricing as pr
from models.product import Product
from services.cart import CartService


def run_demo_checkout() -> str:
    """Create a sample cart and run checkout."""
    laptop = Product(sku="LAP-01", name="Laptop", price=1200.0)
    mouse = Product(sku="MOU-02", name="Mouse", price=40.0)
    cart = CartService(tax_rate=0.08)
    cart.add_item(laptop, 1)
    cart.add_item(mouse, 2)
    total = cart.checkout()
    return pr.format_currency(total)
