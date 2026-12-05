import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { CartProvider } from "@/components/storefront/cart";
import { PreviewSite, type PreviewView } from "@/components/storefront/preview-site";

const productSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const storefrontViews: PreviewView[] = [
  "home",
  "shop",
  "about",
  "contact",
  "consultation",
  "journal",
  "faq",
  "privacy",
  "terms",
  "delivery",
  "returns",
  "login",
  "customer-login",
  "admin-login",
  "register",
  "admin-register",
  "admin-forgot-password",
  "verify-email",
  "account",
  "addresses",
  "orders",
  "order-detail",
  "tracking-detail",
  "checkout",
  "payment-return",
  "payment-cancel",
  "cart",
  "admin",
  "forgot-password",
  "reset-password",
];

type StorefrontReturnTarget = "cart" | "account" | "admin";

function isStorefrontView(value: unknown): value is PreviewView {
  return typeof value === "string" && storefrontViews.includes(value as PreviewView);
}

function isStorefrontReturnTarget(value: unknown): value is StorefrontReturnTarget {
  return value === "cart" || value === "account" || value === "admin";
}

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => {
    const product = search["product"];
    const view = search["view"];
    const returnTo = search["returnTo"];
    const token = search["token"];
    const resume = search["resume"];
    const emailLink = search["emailLink"];
    const orderId = search["orderId"];
    const google = search["google"];
    return {
      ...(typeof product === "string" && productSlugPattern.test(product) ? { product } : {}),
      ...(isStorefrontView(view) ? { view } : {}),
      ...(isStorefrontReturnTarget(returnTo) ? { returnTo } : {}),
      ...(typeof token === "string" ? { token } : {}),
      ...(typeof resume === "string" && /^[a-f\d]{64}$/i.test(resume) ? { resume } : {}),
      ...(typeof orderId === "string" && /^[a-f\d]{24}$/i.test(orderId) ? { orderId } : {}),
      ...(emailLink === 1 || emailLink === "1" ? { emailLink: 1 as const } : {}),
      ...(google === "otp" || google === "error" ? { google } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Healthy Ways SA — Natural Wellness" },
      {
        name: "description",
        content: "Shop thoughtfully selected natural wellness essentials at Healthy Ways SA.",
      },
      { property: "og:title", content: "Healthy Ways SA — Natural Wellness" },
      {
        property: "og:description",
        content: "Shop thoughtfully selected natural wellness essentials at Healthy Ways SA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: LaunchExperience,
});

export function LaunchExperience() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const view = search.view ?? "home";
  const cartEnabled =
    !["login", "customer-login", "register", "verify-email", "forgot-password", "reset-password",
      "admin-login", "admin-register", "admin-forgot-password", "admin"].includes(view) &&
    search.google === undefined;
  const emailLinkFallbackStartedRef = useRef(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (
      url.pathname !== "/verify-email" ||
      search.emailLink === 1 ||
      emailLinkFallbackStartedRef.current
    ) {
      return;
    }

    emailLinkFallbackStartedRef.current = true;
    const token = url.searchParams.get("token");
    void navigate({
      to: "/",
      search: {
        view: "verify-email",
        emailLink: 1,
        ...(token === null ? {} : { token }),
      },
      replace: true,
    });
  }, [navigate, search.emailLink]);

  function navigateTo(nextView: PreviewView, returnTo?: StorefrontReturnTarget, orderId?: string) {
    const resolvedOrderId = orderId ?? search.orderId;
    if (nextView === "login") {
      void navigate({ to: returnTo === "admin" ? "/admin/login" : "/account/login" });
      return;
    }
    if (nextView === "admin-login") {
      void navigate({ to: "/admin/login" });
      return;
    }
    if (nextView === "admin-register") {
      void navigate({ to: "/admin/register" });
      return;
    }
    if (nextView === "admin-forgot-password") {
      void navigate({ to: "/admin/forgot-password" });
      return;
    }
    void navigate({
      search:
        nextView === "shop" && search.product
          ? { view: nextView, product: search.product }
          : nextView === "shop"
            ? { view: "shop" as const }
            : returnTo
              ? { view: nextView, returnTo }
              : nextView === "order-detail" || nextView === "tracking-detail" || nextView === "payment-return" || nextView === "payment-cancel"
                ? { view: nextView, ...(resolvedOrderId ? { orderId: resolvedOrderId } : {}) }
                : { view: nextView },
    });
  }

  return (
    <CartProvider enabled={cartEnabled} guestOnly={view === "checkout"}>
      <PreviewSite
        view={view}
        product={search.product}
        returnTo={search.returnTo}
        verificationToken={search.token}
        orderId={search.orderId}
        resumeToken={search.resume}
        googleOAuthResult={search.google}
        isEmailLink={search.emailLink === 1}
        onClearGoogleOAuthResult={() => {
          void navigate({ to: "/", search: { view }, replace: true });
        }}
        onClearEmailLink={() => {
          void navigate({
            to: "/",
            search: { view: "verify-email", emailLink: 1 },
            replace: true,
          });
        }}
        onNavigate={navigateTo}
        onSelectProduct={(slug) => {
          void navigate({ search: { view: "shop", product: slug } });
        }}
        onBackToCatalogue={() => {
          void navigate({ search: {} });
        }}
      />
    </CartProvider>
  );
}
