import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import type { PreviewView } from "@/components/storefront/preview-site";

const productSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const previewViews: PreviewView[] = [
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

type PreviewReturnTarget = "cart" | "account" | "admin";

function isPreviewView(value: unknown): value is PreviewView {
  return typeof value === "string" && previewViews.includes(value as PreviewView);
}

function isPreviewReturnTarget(value: unknown): value is PreviewReturnTarget {
  return value === "cart" || value === "account" || value === "admin";
}

export const Route = createFileRoute("/preview")({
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
      ...(isPreviewView(view) ? { view } : {}),
      ...(isPreviewReturnTarget(returnTo) ? { returnTo } : {}),
      ...(typeof token === "string" ? { token } : {}),
      ...(typeof resume === "string" && /^[a-f\d]{64}$/i.test(resume) ? { resume } : {}),
      ...(typeof orderId === "string" && /^[a-f\d]{24}$/i.test(orderId) ? { orderId } : {}),
      ...(emailLink === 1 || emailLink === "1" ? { emailLink: 1 as const } : {}),
      ...(google === "otp" || google === "error" ? { google } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Healthy Ways SA — Storefront Preview" },
      {
        name: "description",
        content: "Explore the Healthy Ways SA natural wellness storefront preview.",
      },
      { property: "og:title", content: "Healthy Ways SA — Storefront Preview" },
      {
        property: "og:description",
        content: "Explore the Healthy Ways SA natural wellness storefront preview.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Preview,
});

function Preview() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  useEffect(() => {
    void navigate({
      to: "/",
      search,
      replace: true,
    });
  }, [navigate, search]);

  return null;
}
