import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/components/storefront/cart";
import {
  FLAT_DELIVERY_CHARGE_CENTS,
  ordersApi,
  type PayFastCheckout,
} from "@/lib/api/orders";
import { createGuestOrderIdempotencyKey } from "@/lib/checkout-storage";
import { formatZarCents } from "@/lib/money";
import { ApiHttpError } from "@/lib/api/client";

const inputClass =
  "min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function submitPayFast(checkout: PayFastCheckout) {
  const form = document.createElement("form");
  form.method = checkout.method;
  form.action = checkout.checkoutUrl;
  for (const [name, value] of Object.entries(checkout.fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

export function GuestCheckoutPage() {
  const { cart, isBusy } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [localArea, setLocalArea] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const subtotalCents = cart?.totalCents ?? 0;
  const totalCents = subtotalCents + FLAT_DELIVERY_CHARGE_CENTS;

  useEffect(() => {
    setError(null);
  }, [fullName, email, phone, addressLine1, city, province, postalCode]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!cart || cart.items.length === 0) {
      setError("Your cart is empty.");
      return;
    }
    if (cart.hasUnavailableItems) {
      setError("Review unavailable or out-of-stock items in your cart.");
      return;
    }
    if (!/^\d{4}$/.test(postalCode)) {
      setError("Enter a valid four-digit South African postal code.");
      return;
    }
    setBusy(true);
    try {
      const idempotencyKey = createGuestOrderIdempotencyKey();
      const order = await ordersApi.createGuestOrder({
        customer: { fullName: fullName.trim(), email: email.trim(), phone: phone.trim() },
        deliveryAddress: {
          addressLine1: addressLine1.trim(),
          addressLine2: addressLine2.trim() || undefined,
          localArea: localArea.trim() || undefined,
          city: city.trim(),
          province: province.trim(),
          postalCode: postalCode.trim(),
          country: "South Africa",
          deliveryInstructions: deliveryInstructions.trim() || undefined,
        },
        items: cart.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      }, idempotencyKey);
      const checkout = await ordersApi.createGuestPayFastCheckout(order.id);
      submitPayFast(checkout);
    } catch (caught) {
      setError(
        caught instanceof ApiHttpError
          ? caught.message
          : "We could not create this guest order. Check the details and try again.",
      );
      if (!(caught instanceof ApiHttpError)) {
        console.error("[guest-checkout] Guest order flow failed before PayFast handoff.", {
          name: caught instanceof Error ? caught.name : typeof caught,
          message: caught instanceof Error ? caught.message : "Unknown error.",
        });
      }
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form
        className="rounded-lg border border-border bg-card p-5 sm:p-6"
        onSubmit={handleSubmit}
      >
        <span className="eyebrow">Secure guest checkout</span>
        <h1 className="section-title mt-3">Delivery details</h1>
        {error ? (
          <p className="mt-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <fieldset className="mt-5 grid gap-4 sm:grid-cols-2" disabled={busy || isBusy}>
          <legend className="sr-only">Customer details</legend>
          <label className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">Full name</span>
            <input className={inputClass} value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} maxLength={100} autoComplete="name" />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Email address</span>
            <input className={inputClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} autoComplete="email" />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Contact number</span>
            <input className={inputClass} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required minLength={7} maxLength={30} autoComplete="tel" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">Street address</span>
            <input className={inputClass} value={addressLine1} onChange={(event) => setAddressLine1(event.target.value)} required minLength={3} maxLength={120} autoComplete="address-line1" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">Address line 2 (optional)</span>
            <input className={inputClass} value={addressLine2} onChange={(event) => setAddressLine2(event.target.value)} maxLength={120} autoComplete="address-line2" />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Suburb / area</span>
            <input className={inputClass} value={localArea} onChange={(event) => setLocalArea(event.target.value)} maxLength={100} autoComplete="address-level3" />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">City</span>
            <input className={inputClass} value={city} onChange={(event) => setCity(event.target.value)} required minLength={2} maxLength={80} autoComplete="address-level2" />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Province</span>
            <input className={inputClass} value={province} onChange={(event) => setProvince(event.target.value)} required minLength={2} maxLength={80} autoComplete="address-level1" />
          </label>
          <label>
            <span className="mb-1 block text-sm font-medium">Postal code</span>
            <input className={inputClass} value={postalCode} onChange={(event) => setPostalCode(event.target.value)} required pattern="[0-9]{4}" maxLength={4} inputMode="numeric" autoComplete="postal-code" />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1 block text-sm font-medium">Delivery instructions (optional)</span>
            <textarea className={`${inputClass} min-h-24`} value={deliveryInstructions} onChange={(event) => setDeliveryInstructions(event.target.value)} maxLength={300} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" className="w-full" disabled={busy || isBusy || !cart?.items.length}>
              {busy ? "Creating order…" : `Pay securely with PayFast · ${formatZarCents(totalCents)}`}
            </Button>
          </div>
        </fieldset>
      </form>
      <aside className="h-fit rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Order summary</h2>
        <ul className="mt-4 space-y-3 text-sm">
          {cart?.items.map((item) => (
            <li key={item.productId} className="flex justify-between gap-3">
              <span>{item.product?.name ?? "Product"} × {item.quantity}</span>
              <span>{item.lineSubtotalCents === null ? "Unavailable" : formatZarCents(item.lineSubtotalCents)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
          <div className="flex justify-between"><dt>Product subtotal</dt><dd>{formatZarCents(subtotalCents)}</dd></div>
          <div className="flex justify-between"><dt>Delivery</dt><dd>{formatZarCents(FLAT_DELIVERY_CHARGE_CENTS)}</dd></div>
          <div className="flex justify-between border-t border-border pt-3 text-base font-semibold"><dt>Order total</dt><dd>{formatZarCents(totalCents)}</dd></div>
        </dl>
      </aside>
    </section>
  );
}
