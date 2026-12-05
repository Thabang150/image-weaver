import { createFileRoute } from "@tanstack/react-router";

import { AdminOrdersWorkspace } from "@/components/storefront/admin-orders-workspace";

export const Route = createFileRoute("/admin/orders/")({
  head: () => ({ meta: [{ title: "Orders — Healthy Ways SA Admin" }] }),
  component: AdminOrdersRoute,
});

function AdminOrdersRoute() {
  return <AdminOrdersWorkspace />;
}
