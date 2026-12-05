import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiHttpError, ApiResponseError, CsrfTokenError } from "@/lib/api/client";
import { authApi } from "@/lib/api/auth";
import { isAdminUser } from "@/lib/auth/authorization";

export const Route = createFileRoute("/admin/orders")({
  head: () => ({ meta: [{ title: "Admin Orders — Healthy Ways SA" }] }),
  component: AdminOrdersLayout,
});

function AdminOrdersLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const sessionQuery = useQuery({
    queryKey: ["session"],
    queryFn: () => authApi.getSession(),
    retry: false,
  });

  useEffect(() => {
    if (sessionQuery.data?.status === "unauthenticated") {
      void navigate({ to: "/admin/login", replace: true });
    }
  }, [navigate, sessionQuery.data]);

  async function logout() {
    setLogoutError(null);
    try {
      await authApi.logout();
      queryClient.setQueryData(["session"], { status: "unauthenticated" });
      queryClient.removeQueries({ queryKey: ["admin"] });
      void navigate({ to: "/admin/login", replace: true });
    } catch (error) {
      if (error instanceof ApiHttpError && error.status === 401) {
        queryClient.setQueryData(["session"], { status: "unauthenticated" });
        void navigate({ to: "/admin/login", replace: true });
        return;
      }
      setLogoutError(
        error instanceof ApiHttpError && error.isCsrfFailure
          ? "Sign out could not be verified. Refresh the page and try again."
          : error instanceof ApiResponseError
            ? "Sign out failed because the backend response was invalid."
            : error instanceof CsrfTokenError
              ? "Sign out could not be secured. Refresh the page and try again."
              : "Sign out failed. Check your connection and try again.",
      );
    }
  }

  if (sessionQuery.isPending) {
    return <main className="admin-orders-shell"><p role="status">Verifying administrator session…</p></main>;
  }
  if (sessionQuery.isError) {
    return (
      <main className="admin-orders-shell">
        <p className="admin-order-feedback" role="alert">
          The administrator session could not be verified. Refresh the page and try again.
        </p>
        <Button type="button" variant="outline" onClick={() => void sessionQuery.refetch()}>
          Retry
        </Button>
      </main>
    );
  }
  if (sessionQuery.data?.status !== "authenticated") {
    return <main className="admin-orders-shell"><p role="status">Redirecting to sign in…</p></main>;
  }
  if (!isAdminUser(sessionQuery.data.user)) {
    return (
      <main className="admin-orders-shell">
        <section className="admin-card" role="alert">
          <h1>Administrator access denied</h1>
          <p>
            Access requires a verified account with the administrator role and the authorized
            administrator email domain.
          </p>
          <Button type="button" variant="outline" onClick={() => void logout()}>
            Sign out
          </Button>
          {logoutError ? <p role="alert">{logoutError}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <main className="admin-orders-shell">
      <header className="admin-orders-header">
        <div>
          <p className="admin-order-eyebrow">Healthy Ways SA</p>
          <h1>Administrator workspace</h1>
        </div>
        <nav className="admin-orders-navigation" aria-label="Administrator navigation">
          <Link to="/admin/orders" aria-current="page">Orders</Link>
          <Link to="/preview" search={{ view: "admin" }}>Store administration</Link>
          <Button type="button" variant="outline" onClick={() => void logout()}>
            Sign out
          </Button>
        </nav>
      </header>
      {logoutError ? (
        <p className="admin-order-feedback" role="alert">{logoutError}</p>
      ) : null}
      <Outlet />
    </main>
  );
}
