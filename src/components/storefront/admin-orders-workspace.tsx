import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ApiHttpError, ApiResponseError, CsrfTokenError } from "@/lib/api/client";
import {
  adminApi,
  type AdminOrderDetail,
  type AdminOrderFilters,
  type AdminOrderSummary,
} from "@/lib/api/admin";
import { isAllowedProductImageUrl } from "@/lib/image-url";

const pageSize = 20;

type FilterForm = {
  q: string;
  archiveStatus: "active" | "archived";
  paymentStatus: string;
  fulfillmentStatus: string;
  dateFrom: string;
  dateTo: string;
};

type ShipmentDraft = {
  courierName: string;
  waybillNumber: string;
  trackingUrl: string;
  dispatchDate: string;
  fulfillmentNotes: string;
};

const emptyFilters: FilterForm = {
  q: "",
  archiveStatus: "active",
  paymentStatus: "",
  fulfillmentStatus: "",
  dateFrom: "",
  dateTo: "",
};

const emptyShipment: ShipmentDraft = {
  courierName: "",
  waybillNumber: "",
  trackingUrl: "",
  dispatchDate: "",
  fulfillmentNotes: "",
};

function formatCurrency(cents: number | undefined): string {
  if (cents === undefined) return "Not recorded";
  return new Intl.NumberFormat("en-ZA", {
    style: "currency",
    currency: "ZAR",
  }).format(cents / 100);
}

function formatDate(value: string | undefined): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Johannesburg",
  }).format(date);
}

function toLocalDateTimeInput(value: string | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function hasSafeTrackingUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

function getCourierGuyPortalUrl(): { url?: string; invalid: boolean } {
  const configured = import.meta.env.VITE_COURIER_GUY_PORTAL_URL?.trim();
  if (!configured) return { invalid: false };
  try {
    const parsed = new URL(configured);
    if (
      parsed.protocol !== "https:" ||
      parsed.username !== "" ||
      parsed.password !== ""
    )
      return { invalid: true };
    return { url: parsed.toString(), invalid: false };
  } catch {
    return { invalid: true };
  }
}

function humanize(value: string): string {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function paymentStatusLabel(value: string): string {
  const labels: Record<string, string> = {
    pending_payment: "Awaiting payment",
    payment_reconciliation: "Payment review",
    paid: "Paid",
    refunded: "Refunded",
    cancelled: "Cancelled",
  };
  return labels[value] ?? humanize(value);
}

function fulfillmentStatusLabel(value: string): string {
  const labels: Record<string, string> = {
    awaiting_payment: "Awaiting payment",
    processing: "Processing",
    ready_for_dispatch: "Ready to dispatch",
    shipped: "Dispatched",
    delivered: "Delivered",
    ready_for_collection: "Ready for collection",
    collected: "Collected",
    cancelled: "Cancelled",
  };
  return labels[value] ?? humanize(value);
}

function needsFulfilment(order: AdminOrderSummary): boolean {
  return (
    order.status === "paid" &&
    [
      "awaiting_payment",
      "processing",
      "ready_for_dispatch",
      "ready_for_collection",
    ].includes(order.fulfillmentStatus)
  );
}

function safeOrderError(error: unknown, action: string): string {
  if (error instanceof ApiHttpError) {
    if (error.status === 401) return "Your administrator session expired. Sign in again.";
    if (error.status === 403)
      return error.isCsrfFailure
        ? "The request could not be verified. Refresh the page and try again."
        : "The backend denied this administrator action.";
    if (error.status === 404) return `${action} failed because the order was not found.`;
    if ([400, 409, 422].includes(error.status)) return error.message;
    if (error.status === 502) return "The email provider did not accept the dispatch notification.";
    if (error.status >= 500) return `${action} failed because the backend is unavailable.`;
  }
  if (error instanceof ApiResponseError)
    return `${action} failed because the backend response was invalid.`;
  if (error instanceof CsrfTokenError)
    return `${action} could not be secured. Refresh and try again.`;
  return `${action} could not be completed. Check your connection and try again.`;
}

function OrderDetail({ order }: { order: AdminOrderDetail }) {
  const queryClient = useQueryClient();
  const [shipment, setShipment] = useState<ShipmentDraft>(emptyShipment);
  const [cancellationReason, setCancellationReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [waybillUrl, setWaybillUrl] = useState<string | null>(null);

  useEffect(() => {
    setShipment({
      courierName: order.courierName ?? "",
      waybillNumber: order.waybillNumber ?? "",
      trackingUrl: order.shipmentTracking?.trackingUrl ?? "",
      dispatchDate: toLocalDateTimeInput(order.shipmentTracking?.dispatchedAt),
      fulfillmentNotes: order.fulfillmentNotes ?? "",
    });
    setNotice(null);
    setWaybillUrl(null);
  }, [order]);

  const refreshOrderData = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "order", order.id] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "dispatch-preview", order.id] });
  };

  const saveShipmentMutation = useMutation({
    mutationFn: () =>
      adminApi.saveManualShipment(order.id, {
        courierName: shipment.courierName.trim(),
        waybillNumber: shipment.waybillNumber.trim(),
        trackingUrl: shipment.trackingUrl.trim(),
        dispatchDate: new Date(shipment.dispatchDate).toISOString(),
        fulfillmentNotes: shipment.fulfillmentNotes.trim(),
      }),
    onSuccess: () => {
      setNotice("Shipment details saved. Review the email preview before sending.");
      refreshOrderData();
    },
  });

  const sendEmailMutation = useMutation({
    mutationFn: (resend: boolean) =>
      adminApi.sendDispatchEmail(order.id, resend ? { resend: true } : {}),
    onSuccess: (result) => {
      setNotice(
        result.sent
          ? "Dispatch email accepted by the email provider."
          : "The email provider did not accept the dispatch notification.",
      );
      refreshOrderData();
    },
  });

  const fulfilmentMutation = useMutation({
    mutationFn: (fulfillmentStatus: "ready_for_collection" | "collected") =>
      adminApi.updateOrderFulfillment(order.id, fulfillmentStatus),
    onSuccess: () => {
      setNotice("Fulfilment status updated.");
      refreshOrderData();
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: (reason: string) => adminApi.cancelOrder(order.id, reason),
    onSuccess: () => {
      setNotice("Order cancelled. Payment history is retained; no refund was issued.");
      refreshOrderData();
    },
  });

  const archiveOrderMutation = useMutation({
    mutationFn: () => adminApi.archiveOrder(order.id),
    onSuccess: () => {
      setNotice("Order archived. Its history remains available in the Archived orders view.");
      refreshOrderData();
    },
  });

  const restoreOrderMutation = useMutation({
    mutationFn: () => adminApi.restoreOrder(order.id),
    onSuccess: () => {
      setNotice("Order restored to the active Orders view.");
      refreshOrderData();
    },
  });

  const retryBookingMutation = useMutation({
    mutationFn: () => adminApi.retryShipmentBooking(order.id),
    onSuccess: () => {
      setNotice("Shipment retry accepted.");
      refreshOrderData();
    },
  });

  const cancelBookingMutation = useMutation({
    mutationFn: () => adminApi.cancelShipment(order.id),
    onSuccess: () => {
      setNotice("Shipment cancellation accepted.");
      refreshOrderData();
    },
  });

  const waybillMutation = useMutation({
    mutationFn: () => adminApi.getShipmentWaybill(order.id),
    onSuccess: setWaybillUrl,
  });

  const previewQuery = useQuery({
    queryKey: ["admin", "dispatch-preview", order.id],
    queryFn: () => adminApi.getDispatchEmailPreview(order.id),
    enabled:
      order.status === "paid" &&
      order.fulfillmentStatus === "shipped" &&
      order.shipmentTracking?.provider === "manual",
    retry: false,
  });

  const shiplogicBookingStatus = order.shipmentBooking?.status;
  const activeShiplogicBooking = [
    "pending",
    "booking",
    "booked",
    "unknown",
    "cancelling",
    "cancellation_unknown",
  ].includes(shiplogicBookingStatus ?? "") ||
    (order.shipmentTracking?.provider === "shiplogic" &&
      shiplogicBookingStatus !== "cancelled" &&
      shiplogicBookingStatus !== "failed");
  const canEditShipment =
    order.status === "paid" &&
    order.fulfillmentMethod === "delivery" &&
    order.fulfillmentStatus !== "delivered" &&
    order.fulfillmentStatus !== "cancelled" &&
    !activeShiplogicBooking &&
    order.dispatchEmailStatus !== "sending";
  const savedShipmentMatchesDraft =
    order.shipmentTracking?.provider === "manual" &&
    order.courierName === shipment.courierName.trim() &&
    order.waybillNumber === shipment.waybillNumber.trim() &&
    (order.fulfillmentNotes ?? "") === shipment.fulfillmentNotes.trim() &&
    order.shipmentTracking.trackingUrl === shipment.trackingUrl.trim() &&
    order.shipmentTracking.dispatchedAt !== undefined &&
    shipment.dispatchDate !== "" &&
    new Date(order.shipmentTracking.dispatchedAt).getTime() ===
      new Date(shipment.dispatchDate).getTime();
  const validShipmentDraft =
    shipment.courierName.trim().length > 0 &&
    shipment.waybillNumber.trim().length > 0 &&
    hasSafeTrackingUrl(shipment.trackingUrl.trim()) &&
    shipment.dispatchDate !== "" &&
    Number.isFinite(new Date(shipment.dispatchDate).getTime());
  const portal = getCourierGuyPortalUrl();

  const subtotalCents =
    order.subtotalCents ??
    order.items.reduce((subtotal, item) => subtotal + item.lineSubtotalCents, 0);
  const deliveryCents =
    order.fulfillmentMethod === "delivery" ? order.shippingQuote?.chargeCents : 0;
  const phoneNumber = order.customerPhone ?? order.deliveryAddress?.phoneNumber;
  const hadPaidPayment =
    order.cancellation?.wasPaid ??
    order.paymentAttempts.some((attempt) => attempt.status === "complete");
  const bookingStatus = order.shipmentBooking?.status;
  const hasUnresolvedShipment =
    order.shipmentTracking !== undefined ||
    (bookingStatus !== undefined && !["failed", "cancelled"].includes(bookingStatus));
  const canCancel =
    order.status === "pending_payment" ||
    (order.status === "paid" &&
      !["shipped", "delivered", "collected", "cancelled"].includes(order.fulfillmentStatus) &&
      !hasUnresolvedShipment &&
      order.dispatchEmailStatus !== "sending");

  const detailError = [
    saveShipmentMutation.error,
    sendEmailMutation.error,
    fulfilmentMutation.error,
    cancelOrderMutation.error,
    archiveOrderMutation.error,
    restoreOrderMutation.error,
    retryBookingMutation.error,
    cancelBookingMutation.error,
    waybillMutation.error,
  ].find((error) => error !== null);

  return (
    <section className="admin-order-detail" aria-labelledby="admin-order-detail-title">
      <div className="admin-order-detail-header">
        <div>
          <nav className="admin-order-breadcrumb" aria-label="Breadcrumb">
            <Link to="/preview" search={{ view: "admin" }}>Admin</Link>
            <span aria-hidden="true">/</span>
            <Link to="/admin/orders">Orders</Link>
            <span aria-hidden="true">/</span>
            <span>{order.orderNumber}</span>
          </nav>
          <p className="admin-order-eyebrow">Order details</p>
          <h3 id="admin-order-detail-title">{order.orderNumber}</h3>
          <p className="admin-muted">Placed {formatDate(order.createdAt)}</p>
          <div className="admin-order-status-row">
            <span>{paymentStatusLabel(order.status)}</span>
            <span>{fulfillmentStatusLabel(order.fulfillmentStatus)}</span>
            {order.isGuest ? <span>Guest checkout</span> : null}
            {order.archivedAt ? <span>Archived</span> : null}
          </div>
        </div>
        <div className="admin-order-header-actions">
          {!order.archivedAt ? (
            <Button
              type="button"
              variant="outline"
              disabled={archiveOrderMutation.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Archive ${order.orderNumber}? The complete order and its payment and shipment history will be retained.`,
                  )
                )
                  archiveOrderMutation.mutate();
              }}
            >
              Archive order
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={restoreOrderMutation.isPending}
              onClick={() => restoreOrderMutation.mutate()}
            >
              Restore order
            </Button>
          )}
          <Link className="admin-order-back-link" to="/admin/orders">
            Back to orders
          </Link>
        </div>
      </div>

      {order.archivedAt ? (
        <p className="admin-order-warning">
          This order is archived and hidden from the active list. Payment and fulfilment states
          remain unchanged.
        </p>
      ) : null}
      {detailError ? (
        <p className="admin-order-feedback" role="alert">
          {safeOrderError(detailError, "Order action")}
        </p>
      ) : null}
      {notice ? (
        <p className="admin-order-feedback" role="status">
          {notice}
        </p>
      ) : null}

      <div className="admin-order-detail-grid">
        <section className="admin-order-panel">
          <h4>Customer and fulfilment</h4>
          <dl className="admin-order-facts">
            <div>
              <dt>Customer</dt>
              <dd>{order.customerName ?? order.deliveryAddress?.recipientName ?? "Not recorded"}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                {order.customerEmail ? (
                  <a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a>
                ) : (
                  "Not recorded"
                )}
              </dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>
                {phoneNumber
                  ? <a href={`tel:${phoneNumber}`}>{phoneNumber}</a>
                  : "Not recorded"}
              </dd>
            </div>
            <div>
              <dt>Payment status</dt>
              <dd>{paymentStatusLabel(order.status)}</dd>
            </div>
            <div>
              <dt>Fulfilment status</dt>
              <dd>{fulfillmentStatusLabel(order.fulfillmentStatus)}</dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>{humanize(order.fulfillmentMethod)}</dd>
            </div>
            {order.deliveryAddress ? (
              <div className="admin-order-fact-wide">
                <dt>Delivery address</dt>
                <dd>
                  {[
                    order.deliveryAddress.recipientName,
                    order.deliveryAddress.phoneNumber,
                    order.deliveryAddress.addressLine1,
                    order.deliveryAddress.addressLine2,
                    order.deliveryAddress.localArea,
                    order.deliveryAddress.city,
                    order.deliveryAddress.province,
                    order.deliveryAddress.postalCode,
                    order.deliveryAddress.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  {order.deliveryAddress.deliveryInstructions
                    ? ` · Instructions: ${order.deliveryAddress.deliveryInstructions}`
                    : ""}
                </dd>
              </div>
            ) : null}
            {order.collectionLocation ? (
              <div className="admin-order-fact-wide">
                <dt>Collection location</dt>
                <dd>
                  {order.collectionLocation.name} · {order.collectionLocation.address}
                  {order.collectionLocation.contactName
                    ? ` · ${order.collectionLocation.contactName}`
                    : ""}
                  {order.collectionLocation.contactMobile
                    ? ` · ${order.collectionLocation.contactMobile}`
                    : ""}
                  {order.collectionLocation.instructions
                    ? ` · ${order.collectionLocation.instructions}`
                    : ""}
                </dd>
              </div>
            ) : null}
            {order.pickupPoint ? (
              <div className="admin-order-fact-wide">
                <dt>Pickup point</dt>
                <dd>
                  {order.pickupPoint.name}
                  {order.pickupPoint.address ? ` · ${order.pickupPoint.address}` : ""}
                </dd>
              </div>
            ) : null}
            {order.fulfillmentNotes ? (
              <div className="admin-order-fact-wide">
                <dt>Fulfilment notes</dt>
                <dd>{order.fulfillmentNotes}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section className="admin-order-panel">
          <h4>Order items and historic total</h4>
          {order.items.length === 0 ? (
            <p className="admin-muted">No item lines were returned for this order.</p>
          ) : null}
          <ul className="admin-order-products">
            {order.items.map((item) => (
              <li key={`${order.id}-${item.productId}`}>
                {item.imageUrl && isAllowedProductImageUrl(item.imageUrl) ? (
                  <img src={item.imageUrl} alt="" loading="lazy" />
                ) : null}
                <div>
                  <strong>{item.name}</strong>
                  {item.sku ? <span>SKU: {item.sku}</span> : null}
                  <span>
                    {item.quantity} × {formatCurrency(item.unitPriceCents)}
                  </span>
                </div>
                <strong>{formatCurrency(item.lineSubtotalCents)}</strong>
              </li>
            ))}
          </ul>
          <dl className="admin-order-totals">
            <div>
              <dt>Merchandise subtotal</dt>
              <dd>{formatCurrency(subtotalCents)}</dd>
            </div>
            <div>
              <dt>Delivery charge</dt>
              <dd>
                {order.fulfillmentMethod === "collection"
                  ? formatCurrency(0)
                  : formatCurrency(deliveryCents)}
              </dd>
            </div>
            <div className="admin-order-grand-total">
              <dt>Persisted order total</dt>
              <dd>{formatCurrency(order.totalCents)}</dd>
            </div>
          </dl>
          <p className="admin-muted">
            Delivery charges are read from the saved order; the established R95 flat fee remains
            unchanged.
          </p>
        </section>

        <section className="admin-order-panel">
          <h4>Payment history</h4>
          <p>
            <strong>Payment method:</strong>{" "}
            {order.paymentAttempts.length > 0 ? "PayFast" : "Not recorded"}
          </p>
          <p>
            <strong>Payment status:</strong> {paymentStatusLabel(order.status)}
          </p>
          {order.paymentAttempts.length === 0 ? (
            <p className="admin-muted">No payment attempts are recorded.</p>
          ) : (
            <ol className="admin-order-timeline">
              {order.paymentAttempts.map((attempt) => (
                <li key={attempt.id}>
                  <strong>{humanize(attempt.status)}</strong>
                  <span>{formatDate(attempt.createdAt)}</span>
                  <span>Amount: {formatCurrency(attempt.amountCents)}</span>
                  <span>Merchant reference: {attempt.merchantReference}</span>
                  {attempt.transactionId ? (
                    <span>Transaction ID: {attempt.transactionId}</span>
                  ) : null}
                  {attempt.paymentStatus ? (
                    <span>Provider status: {attempt.paymentStatus}</span>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>

        {order.cancellation ? (
          <section className="admin-order-panel">
            <h4>Cancellation record</h4>
            <p><strong>Reason:</strong> {order.cancellation.reason}</p>
            <p><strong>Cancelled:</strong> {formatDate(order.cancellation.cancelledAt)}</p>
            {order.cancellation.cancelledBy ? (
              <p><strong>Administrator ID:</strong> {order.cancellation.cancelledBy}</p>
            ) : null}
            {hadPaidPayment ? (
              <p className="admin-order-warning">
                This order had a confirmed payment when cancelled. No refund was issued by this
                action; handle any refund separately.
              </p>
            ) : null}
          </section>
        ) : null}

        {order.archiveHistory && order.archiveHistory.length > 0 ? (
          <section className="admin-order-panel">
            <h4>Archive history</h4>
            <ol className="admin-order-timeline">
              {order.archiveHistory.map((event, index) => (
                <li key={`${event.occurredAt}-${index}`}>
                  <strong>{humanize(event.action)}</strong>
                  <span>{formatDate(event.occurredAt)}</span>
                  <span>Administrator ID: {event.administratorId}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {canCancel && !order.archivedAt ? (
          <section className="admin-order-panel">
            <h4>Cancel order</h4>
            <p>
              Cancellation does not issue a refund. Paid orders can only be cancelled before
              dispatch, after shipment activity is resolved.
            </p>
            <label>
              Cancellation reason
              <textarea
                value={cancellationReason}
                maxLength={200}
                onChange={(event) => setCancellationReason(event.target.value)}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={cancelOrderMutation.isPending || cancellationReason.trim().length < 3}
              onClick={() => {
                if (
                  window.confirm(
                    `Cancel ${order.orderNumber}? This does not issue a refund.`,
                  )
                )
                  cancelOrderMutation.mutate(cancellationReason.trim());
              }}
            >
              {cancelOrderMutation.isPending ? "Cancelling…" : "Cancel order"}
            </Button>
          </section>
        ) : null}

        <section className="admin-order-panel">
          <h4>Shipment activity</h4>
          <p>
            <strong>Carrier booking:</strong>{" "}
            {order.shipmentBooking?.status ?? "No Ship Logic booking"}
          </p>
          {order.shipmentBooking?.trackingReference ? (
            <p>Provider waybill: {order.shipmentBooking.trackingReference}</p>
          ) : null}
          {order.shipmentTracking ? (
            <p>
              <strong>Tracking:</strong>{" "}
              {order.shipmentTracking.reference ?? order.waybillNumber ?? "No reference"}
              {order.shipmentTracking.dispatchedAt
                ? ` · Dispatched ${formatDate(order.shipmentTracking.dispatchedAt)}`
                : ""}
            </p>
          ) : null}
          {order.fulfillmentMethod === "collection" &&
          order.fulfillmentStatus === "processing" ? (
            <Button
              type="button"
              variant="outline"
              disabled={fulfilmentMutation.isPending}
              onClick={() => fulfilmentMutation.mutate("ready_for_collection")}
            >
              Mark ready for collection
            </Button>
          ) : null}
          {order.fulfillmentMethod === "collection" &&
          order.fulfillmentStatus === "ready_for_collection" ? (
            <Button
              type="button"
              variant="outline"
              disabled={fulfilmentMutation.isPending}
              onClick={() => fulfilmentMutation.mutate("collected")}
            >
              Mark collected
            </Button>
          ) : null}
          {order.fulfillmentMethod === "delivery" &&
          order.shipmentBooking?.status === "failed" &&
          order.shipmentTracking?.provider !== "manual" ? (
            <Button
              type="button"
              variant="outline"
              disabled={retryBookingMutation.isPending}
              onClick={() => retryBookingMutation.mutate()}
            >
              Retry rejected Ship Logic booking
            </Button>
          ) : null}
          {order.fulfillmentMethod === "delivery" &&
          order.shipmentBooking?.status === "booked" &&
          order.fulfillmentStatus === "processing" ? (
            <Button
              type="button"
              variant="outline"
              disabled={cancelBookingMutation.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    "Cancel the Ship Logic shipment? This does not refund the customer order.",
                  )
                )
                  cancelBookingMutation.mutate();
              }}
            >
              Cancel Ship Logic shipment
            </Button>
          ) : null}
          {order.fulfillmentMethod === "delivery" &&
          order.shipmentBooking?.status === "booked" ? (
            <Button
              type="button"
              variant="outline"
              disabled={waybillMutation.isPending}
              onClick={() => waybillMutation.mutate()}
            >
              Retrieve Ship Logic waybill
            </Button>
          ) : null}
          {waybillUrl ? (
            <a href={waybillUrl} target="_blank" rel="noopener noreferrer">
              Open Ship Logic waybill
            </a>
          ) : null}
          {order.shipmentBooking?.status === "unknown" ||
          order.shipmentBooking?.status === "cancellation_unknown" ? (
            <p className="admin-order-warning">
              Reconcile the provider outcome before retrying or entering another shipment.
            </p>
          ) : null}
        </section>

        {order.fulfillmentMethod === "delivery" ? (
          <section className="admin-order-panel admin-order-shipment-panel">
            <div className="admin-order-panel-heading">
              <div>
                <h4>Manual courier shipment</h4>
                <p className="admin-muted">
                  Save the courier, waybill, tracking link, and dispatch date before previewing or
                  sending the customer email.
                </p>
              </div>
              {portal.url ? (
                <a href={portal.url} target="_blank" rel="noopener noreferrer">
                  Open Courier Guy portal
                </a>
              ) : (
                <span className="admin-muted">
                  {portal.invalid
                    ? "The Courier Guy portal URL is invalid; correct the frontend build setting."
                    : "Courier Guy portal link not configured."}
                </span>
              )}
            </div>
            {activeShiplogicBooking ? (
              <p className="admin-order-warning">
                A Ship Logic booking is active or unresolved. Reconcile or cancel it before entering
                a manual shipment.
              </p>
            ) : null}
            <div className="admin-order-form-grid">
              <label>
                Courier name
                <input
                  value={shipment.courierName}
                  disabled={!canEditShipment}
                  onChange={(event) =>
                    setShipment((current) => ({ ...current, courierName: event.target.value }))
                  }
                />
              </label>
              <label>
                Waybill / tracking number
                <input
                  value={shipment.waybillNumber}
                  disabled={!canEditShipment}
                  onChange={(event) =>
                    setShipment((current) => ({ ...current, waybillNumber: event.target.value }))
                  }
                />
              </label>
              <label className="admin-order-form-wide">
                Tracking URL (HTTP or HTTPS)
                <input
                  type="url"
                  placeholder="https://"
                  value={shipment.trackingUrl}
                  disabled={!canEditShipment}
                  onChange={(event) =>
                    setShipment((current) => ({ ...current, trackingUrl: event.target.value }))
                  }
                />
              </label>
              <label>
                Dispatch date and time
                <input
                  type="datetime-local"
                  value={shipment.dispatchDate}
                  disabled={!canEditShipment}
                  onChange={(event) =>
                    setShipment((current) => ({ ...current, dispatchDate: event.target.value }))
                  }
                />
              </label>
              <label className="admin-order-form-wide">
                Fulfilment notes
                <textarea
                  value={shipment.fulfillmentNotes}
                  disabled={!canEditShipment}
                  onChange={(event) =>
                    setShipment((current) => ({
                      ...current,
                      fulfillmentNotes: event.target.value,
                    }))
                  }
                />
              </label>
            </div>
            <div className="admin-order-actions">
              <Button
                type="button"
                disabled={
                  !canEditShipment ||
                  !validShipmentDraft ||
                  saveShipmentMutation.isPending ||
                  savedShipmentMatchesDraft
                }
                onClick={() => saveShipmentMutation.mutate()}
              >
                {saveShipmentMutation.isPending ? "Saving shipment…" : "Save shipment details"}
              </Button>
              {order.dispatchEmailStatus === "sending" ? (
                <span className="admin-order-warning">
                  A dispatch email attempt is marked in progress. Do not retry until it is
                  reconciled.
                </span>
              ) : null}
            </div>
            {order.dispatchEmailStatus === "sent" ? (
              <p className="admin-muted">
                Last successful dispatch email: {formatDate(order.dispatchEmailSentAt)}. A resend
                requires explicit confirmation.
              </p>
            ) : null}
            {savedShipmentMatchesDraft ? (
              <>
                {previewQuery.isPending ? <p role="status">Preparing email preview…</p> : null}
                {previewQuery.isError ? (
                  <p className="admin-order-feedback" role="alert">
                    {safeOrderError(previewQuery.error, "Email preview")}
                  </p>
                ) : null}
                {previewQuery.data ? (
                  <section className="admin-order-email-preview">
                    <h5>Dispatch email preview</h5>
                    <dl className="admin-order-facts">
                      <div>
                        <dt>Recipient</dt>
                        <dd>{previewQuery.data.to}</dd>
                      </div>
                      <div>
                        <dt>Subject</dt>
                        <dd>{previewQuery.data.subject}</dd>
                      </div>
                    </dl>
                    <iframe
                      title={`Dispatch email preview for ${order.orderNumber}`}
                      sandbox=""
                      srcDoc={previewQuery.data.html}
                    />
                    <details>
                      <summary>View plain-text email</summary>
                      <pre>{previewQuery.data.text}</pre>
                    </details>
                    <div className="admin-order-actions">
                      <Button
                        type="button"
                        disabled={
                          sendEmailMutation.isPending ||
                          order.dispatchEmailStatus === "sending" ||
                          order.dispatchEmailStatus === "sent"
                        }
                        onClick={() => {
                          if (
                            window.confirm(
                              `Send the reviewed dispatch email to ${previewQuery.data.to}?`,
                            )
                          )
                            sendEmailMutation.mutate(false);
                        }}
                      >
                        {order.dispatchEmailStatus === "failed"
                          ? "Retry dispatch email"
                          : "Send dispatch email"}
                      </Button>
                      {order.dispatchEmailStatus === "sent" ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={sendEmailMutation.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Resend the reviewed dispatch email to ${previewQuery.data.to}?`,
                              )
                            )
                              sendEmailMutation.mutate(true);
                          }}
                        >
                          Resend dispatch email
                        </Button>
                      ) : null}
                    </div>
                  </section>
                ) : null}
              </>
            ) : (
              <p className="admin-muted">
                Save the current shipment details to generate a matching email preview.
              </p>
            )}
            {order.dispatchEmailHistory.length > 0 ? (
              <div className="admin-order-email-history">
                <h5>Dispatch email attempts</h5>
                <ol className="admin-order-timeline">
                  {[...order.dispatchEmailHistory].reverse().map((attempt, index) => (
                    <li key={`${attempt.attemptedAt}-${index}`}>
                      <strong>{humanize(attempt.status)}</strong>
                      <span>{formatDate(attempt.attemptedAt)}</span>
                      <span>Recipient: {attempt.recipient}</span>
                      {attempt.providerMessageId ? (
                        <span>Provider message ID: {attempt.providerMessageId}</span>
                      ) : null}
                      {attempt.failureCode ? (
                        <span>Failure: {humanize(attempt.failureCode)}</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </section>
  );
}

export function AdminOrdersWorkspace() {
  const [filterForm, setFilterForm] = useState<FilterForm>(emptyFilters);
  const [filters, setFilters] = useState<AdminOrderFilters>({ archiveStatus: "active" });
  const [page, setPage] = useState(1);
  const [filterError, setFilterError] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["admin", "orders", page, filters],
    queryFn: () => adminApi.getOrders(page, pageSize, filters),
    retry: false,
  });

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (filterForm.dateFrom && filterForm.dateTo && filterForm.dateFrom > filterForm.dateTo) {
      setFilterError("The end date must be on or after the start date.");
      return;
    }
    setFilterError(null);
    const nextFilters: AdminOrderFilters = {
      archiveStatus: filterForm.archiveStatus,
      ...(filterForm.q.trim() ? { q: filterForm.q.trim() } : {}),
      ...(filterForm.paymentStatus ? { paymentStatus: filterForm.paymentStatus } : {}),
      ...(filterForm.fulfillmentStatus
        ? { fulfillmentStatus: filterForm.fulfillmentStatus }
        : {}),
      ...(filterForm.dateFrom ? { dateFrom: filterForm.dateFrom } : {}),
      ...(filterForm.dateTo ? { dateTo: filterForm.dateTo } : {}),
    };
    setFilters(nextFilters);
    setPage(1);
  };

  const clearFilters = () => {
    setFilterForm(emptyFilters);
    setFilters({ archiveStatus: "active" });
    setFilterError(null);
    setPage(1);
  };

  return (
    <section className="admin-card admin-wide admin-orders-workspace">
      <div className="admin-section-heading">
        <div>
          <h3>Orders</h3>
          <p className="admin-muted">
            Review customer orders and open a record to manage its payment, fulfilment, and retained
            history.
          </p>
        </div>
      </div>

      <form className="admin-filter-form admin-order-filter-form" onSubmit={applyFilters}>
        <label>
          Search orders and customers
          <input
            value={filterForm.q}
            onChange={(event) =>
              setFilterForm((current) => ({ ...current, q: event.target.value }))
            }
            placeholder="Order number, customer, email, phone, waybill"
          />
        </label>
        <label>
          Order visibility
          <select
            value={filterForm.archiveStatus}
            onChange={(event) =>
              setFilterForm((current) => ({
                ...current,
                archiveStatus: event.target.value === "archived" ? "archived" : "active",
              }))
            }
          >
            <option value="active">Active orders</option>
            <option value="archived">Archived orders</option>
          </select>
        </label>
        <label>
          Payment status
          <select
            value={filterForm.paymentStatus}
            onChange={(event) =>
              setFilterForm((current) => ({ ...current, paymentStatus: event.target.value }))
            }
          >
            <option value="">All payment statuses</option>
            <option value="pending_payment">Awaiting payment</option>
            <option value="paid">Paid</option>
            <option value="payment_reconciliation">Payment review</option>
            <option value="refunded">Refunded</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <label>
          Fulfilment status
          <select
            value={filterForm.fulfillmentStatus}
            onChange={(event) =>
              setFilterForm((current) => ({ ...current, fulfillmentStatus: event.target.value }))
            }
          >
            <option value="">All fulfilment statuses</option>
            <option value="awaiting_payment">Awaiting payment</option>
            <option value="processing">Processing</option>
            <option value="ready_for_dispatch">Ready for dispatch</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="ready_for_collection">Ready for collection</option>
            <option value="collected">Collected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <label>
          Orders from
          <input
            type="date"
            value={filterForm.dateFrom}
            onChange={(event) =>
              setFilterForm((current) => ({ ...current, dateFrom: event.target.value }))
            }
          />
        </label>
        <label>
          Orders through
          <input
            type="date"
            value={filterForm.dateTo}
            onChange={(event) =>
              setFilterForm((current) => ({ ...current, dateTo: event.target.value }))
            }
          />
        </label>
        <div className="admin-order-actions admin-order-filter-actions">
          <Button type="submit">Apply filters</Button>
          <Button type="button" variant="outline" onClick={clearFilters}>
            Clear
          </Button>
        </div>
      </form>

      {filterError ? (
        <p className="admin-order-feedback" role="alert">
          {filterError}
        </p>
      ) : null}
      {ordersQuery.isPending ? <p role="status">Loading orders…</p> : null}
      {ordersQuery.isError ? (
        <div className="admin-order-feedback" role="alert">
          <p>{safeOrderError(ordersQuery.error, "Order loading")}</p>
          <Button type="button" variant="outline" onClick={() => void ordersQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : null}
      {ordersQuery.data ? (
        <>
          {ordersQuery.data.orders.length === 0 ? (
            <p className="admin-order-empty">No orders match these filters.</p>
          ) : (
            <div className="admin-order-table-wrap">
              <table className="admin-order-table">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Items</th>
                    <th scope="col">Payment</th>
                    <th scope="col">Fulfilment</th>
                    <th scope="col">Method</th>
                    <th scope="col">Total</th>
                    <th scope="col">Placed</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ordersQuery.data.orders.map((order) => (
                    <tr
                      key={order.id}
                      className={needsFulfilment(order) ? "admin-order-needs-fulfilment" : ""}
                    >
                      <td>
                        <strong>{order.orderNumber}</strong>
                        {order.isGuest ? <small>Guest checkout</small> : null}
                      </td>
                      <td>
                        <span>
                          {order.customerName ??
                            order.deliveryAddress?.recipientName ??
                            "Customer"}
                        </span>
                        <small>{order.customerEmail ?? "Email not recorded"}</small>
                      </td>
                      <td>{order.items?.length ?? 0}</td>
                      <td>{paymentStatusLabel(order.status)}</td>
                      <td>{fulfillmentStatusLabel(order.fulfillmentStatus)}</td>
                      <td>{humanize(order.fulfillmentMethod)}</td>
                      <td>{formatCurrency(order.totalCents)}</td>
                      <td>{formatDate(order.createdAt)}</td>
                      <td>
                        <Link
                          className="admin-order-view-link"
                          to="/admin/orders/$orderId"
                          params={{ orderId: order.id }}
                        >
                          View order
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="admin-order-pagination">
            <span>
              {ordersQuery.data.pagination.total.toLocaleString("en-ZA")} matching orders · page{" "}
              {ordersQuery.data.pagination.page} of{" "}
              {Math.max(1, ordersQuery.data.pagination.totalPages)}
            </span>
            <div className="admin-order-actions">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1 || ordersQuery.isFetching}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={
                  page >= ordersQuery.data.pagination.totalPages || ordersQuery.isFetching
                }
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

export function AdminOrderDetailPage({ orderId }: { orderId: string }) {
  const detailQuery = useQuery({
    queryKey: ["admin", "order", orderId],
    queryFn: () => adminApi.getOrder(orderId),
    retry: false,
  });

  return (
    <section className="admin-card admin-wide admin-orders-workspace">
      {detailQuery.isPending ? <p role="status">Loading order details…</p> : null}
      {detailQuery.isError ? (
        <div className="admin-order-feedback" role="alert">
          <p>{safeOrderError(detailQuery.error, "Order details")}</p>
          <Button type="button" variant="outline" onClick={() => void detailQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : null}
      {detailQuery.data ? <OrderDetail key={detailQuery.data.id} order={detailQuery.data} /> : null}
    </section>
  );
}
