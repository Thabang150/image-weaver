import { createFileRoute } from "@tanstack/react-router";

import { AdminOrderDetailPage } from "@/components/storefront/admin-orders-workspace";

export const Route = createFileRoute("/admin/orders/$orderId")({
  head: () => ({ meta: [{ title: "Order details — Healthy Ways SA Admin" }] }),
  component: AdminOrderDetailRoute,
});

function AdminOrderDetailRoute() {
  const { orderId } = Route.useParams();
  return <AdminOrderDetailPage orderId={orderId} />;
}
