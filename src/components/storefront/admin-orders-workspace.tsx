import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

function SummaryCard({ label, value }: { label: string; value: number | undefined }) {
  return (
    <article className="admin-order-metric">
      <span>{label}</span>
      <strong>{value === undefined ? "—" : value.toLocaleString("en-ZA")}</strong>
    </article>
  );
}

function OrderDetail({
  order,
  onClose,
}: {
  order: AdminOrderDetail;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [shipment, setShipment] = useState<ShipmentDraft>(emptyShipment);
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

  const detailError = [
    saveShipmentMutation.error,
    sendEmailMutation.error,
    fulfilmentMutation.error,
    retryBookingMutation.error,
    cancelBookingMutation.error,
    waybillMutation.error,
  ].find((error) => error !== null);

  return (
    <section className="admin-order-detail" aria-labelledby="admin-order-detail-title">
      <div className="admin-order-detail-header">
        <div>
          <p className="admin-order-eyebrow">Order details</p>
          <h3 id="admin-order-detail-title">{order.orderNumber}</h3>
          <p className="admin-muted">Placed {formatDate(order.createdAt)}</p>
        </div>
        <Button type="button" variant="outline" onClick={onClose}>
          Close details
        </Button>
      </div>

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
                <a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a>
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
              <dd>{humanize(order.status)}</dd>
            </div>
            <div>
              <dt>Fulfilment status</dt>
              <dd>{humanize(order.fulfillmentStatus)}</dd>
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
                    order.deliveryAddress.addressLine1,
                    order.deliveryAddress.addressLine2,
                    order.deliveryAddress.localArea,
                    order.deliveryAddress.city,
                    order.deliveryAddress.province,
                    order.deliveryAddress.postalCode,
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
          <ul className="admin-order-products">
            {order.items.map((item) => (
              <li key={`${order.id}-${item.productId}`}>
                {item.imageUrl && isAllowedProductImageUrl(item.imageUrl) ? (
                  <img src={item.imageUrl} alt="" loading="lazy" />
                ) : null}
                <div>
                  <strong>{item.name}</strong>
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
  const [filters, setFilters] = useState<AdminOrderFilters>({});
  const [page, setPage] = useState(1);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["admin", "orders", page, filters],
    queryFn: () => adminApi.getOrders(page, pageSize, filters),
    retry: false,
  });
  const detailQuery = useQuery({
    queryKey: ["admin", "order", selectedOrderId],
    queryFn: () => adminApi.getOrder(selectedOrderId ?? ""),
    enabled: selectedOrderId !== null,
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
    setFilters({});
    setFilterError(null);
    setPage(1);
  };

  return (
    <section className="admin-card admin-wide admin-orders-workspace">
      <div className="admin-section-heading">
        <div>
          <h3>Orders and fulfilment</h3>
          <p className="admin-muted">
            Review payment and fulfilment independently, then manage delivery from the order
            record.
          </p>
        </div>
      </div>

      <div className="admin-order-metrics" aria-label="Order summary">
        <SummaryCard label="All orders" value={ordersQuery.data?.metrics?.totalOrders} />
        <SummaryCard
          label="Awaiting payment"
          value={ordersQuery.data?.metrics?.awaitingPayment}
        />
        <SummaryCard label="Paid to fulfil" value={ordersQuery.data?.metrics?.paidToFulfil} />
        <SummaryCard label="Dispatched" value={ordersQuery.data?.metrics?.dispatched} />
        <SummaryCard label="Delivered / collected" value={ordersQuery.data?.metrics?.completed} />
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
                    <th scope="col">Payment</th>
                    <th scope="col">Fulfilment</th>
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
                        <span>{order.customerName ?? "Customer"}</span>
                        <small>{order.customerEmail}</small>
                      </td>
                      <td>{humanize(order.status)}</td>
                      <td>{humanize(order.fulfillmentStatus)}</td>
                      <td>{formatCurrency(order.totalCents)}</td>
                      <td>{formatDate(order.createdAt)}</td>
                      <td>
                        <Button
                          type="button"
                          variant="outline"
                          aria-current={selectedOrderId === order.id ? "page" : undefined}
                          onClick={() => setSelectedOrderId(order.id)}
                        >
                          View order
                        </Button>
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

      {selectedOrderId ? (
        <div className="admin-order-selected">
          {detailQuery.isPending ? <p role="status">Loading order details…</p> : null}
          {detailQuery.isError ? (
            <div className="admin-order-feedback" role="alert">
              <p>{safeOrderError(detailQuery.error, "Order details")}</p>
              <Button type="button" variant="outline" onClick={() => void detailQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : null}
          {detailQuery.data ? (
            <OrderDetail
              key={detailQuery.data.id}
              order={detailQuery.data}
              onClose={() => setSelectedOrderId(null)}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
