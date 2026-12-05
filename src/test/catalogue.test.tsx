import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Catalogue } from "@/components/storefront/catalogue";
import { LaunchExperience } from "@/routes/index";
import { getSellingPriceCents } from "@/lib/api/catalogue";
import { formatZarCents } from "@/lib/money";
import { getPrimaryProductImageUrl, getResponsiveProductImage } from "@/lib/image-url";

const category = {
  id: "category-1",
  name: "Botanical care",
  slug: "botanical-care",
  isActive: true,
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-01T00:00:00.000Z",
};

const product = {
  id: "product-1",
  name: "Aloe product",
  slug: "aloe-product",
  shortDescription: "A short product summary for the listing.",
  description: "A product description from the catalogue.",
  category: { id: category.id, name: category.name, slug: category.slug },
  priceCents: 14550,
  priceConfirmed: true,
  isAvailable: true,
  imageReferences: [],
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-01T00:00:00.000Z",
};

const productListing = {
  id: product.id,
  name: product.name,
  slug: product.slug,
  shortDescription: product.shortDescription,
  category: product.category,
  priceCents: product.priceCents,
  priceConfirmed: true,
  stockQuantity: 10,
  isAvailable: true,
};

const productList = {
  products: [productListing],
  pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
};

function withProductFields(fields: Record<string, unknown> = {}) {
  return { ...productListing, ...fields };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function installApi(handler: (url: URL) => Promise<Response> | Response) {
  vi.stubEnv("VITE_BACKEND_BASE_URL", "https://api.example.test");
  const fetcher = vi.fn<typeof fetch>(async (input) => handler(new URL(String(input))));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

function renderCatalogue(selectedSlug?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const onSelectProduct = vi.fn();
  const onBackToCatalogue = vi.fn();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <Catalogue
        selectedSlug={selectedSlug}
        onSelectProduct={onSelectProduct}
        onBackToCatalogue={onBackToCatalogue}
      />
    </QueryClientProvider>,
  );
  return { ...view, onSelectProduct, onBackToCatalogue, queryClient };
}

function priceMatcher(cents: number) {
  const expected = formatZarCents(cents).replace(/\u00a0/g, " ");
  return (_content: string, element: Element | null) =>
    element?.textContent?.replace(/\u00a0/g, " ") === expected;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("public catalogue", () => {
  it("renders backend categories, products, and integer-cent ZAR prices", async () => {
    installApi((url) => {
      if (url.pathname.endsWith("/categories")) return jsonResponse({ categories: [category] });
      if (url.pathname.endsWith("/products")) return jsonResponse(productList);
      return jsonResponse({ error: "Not found" }, 404);
    });
    const { onSelectProduct } = renderCatalogue();

    expect(await screen.findByRole("heading", { name: "Explore the catalogue" })).toBeVisible();
    expect(await screen.findByRole("button", { name: "Botanical care" })).toBeVisible();
    expect(await screen.findByText(product.name)).toBeVisible();
    expect(
      screen.getByText(
        (_, element) =>
          element?.textContent?.replace(/\u00a0/g, " ") ===
          formatZarCents(product.priceCents).replace(/\u00a0/g, " "),
      ),
    ).toBeVisible();
    expect(screen.getByText(product.shortDescription)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "View details for Aloe product" }));
    expect(onSelectProduct).toHaveBeenCalledWith("aloe-product");
  }, 15000);

  it("uses backend sale and stock fields without inventing inventory data", async () => {
    const catalogueProduct = withProductFields({ salePriceCents: 10000, stockQuantity: 4 });
    installApi((url) => {
      if (url.pathname.endsWith("/categories")) return jsonResponse({ categories: [category] });
      return jsonResponse({
        products: [catalogueProduct],
        pagination: productList.pagination,
      });
    });
    renderCatalogue();

    expect(await screen.findByText("SALE")).toBeVisible();
    expect(screen.getByText(priceMatcher(product.priceCents), { selector: "del" })).toBeVisible();
    expect(screen.getByText(priceMatcher(10000), { selector: "strong" })).toBeVisible();
    const saving = `Save ${formatZarCents(product.priceCents - 10000)}`.replace(/\u00a0/g, " ");
    expect(
      screen.getByText(
        (_, element) => element?.textContent?.replace(/\u00a0/g, " ") === saving,
      ),
    ).toBeVisible();
    expect(screen.getByText("Only 4 left in stock")).toBeVisible();
  });

  it("labels zero-stock products and allows adding them to a cart", async () => {
    const catalogueProduct = withProductFields({ stockQuantity: 0 });
    installApi((url) => {
      if (url.pathname.endsWith("/categories")) return jsonResponse({ categories: [category] });
      return jsonResponse({
        products: [catalogueProduct],
        pagination: productList.pagination,
      });
    });
    renderCatalogue();

    expect(
      await screen.findByText("Out of stock", { selector: ".product-stock-notice" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeVisible();
  });

  it("shows a backend-unavailable product while keeping add-to-cart available", async () => {
    const unavailableProduct = withProductFields({ isAvailable: false });
    installApi((url) => {
      if (url.pathname.endsWith("/categories")) return jsonResponse({ categories: [category] });
      return jsonResponse({
        products: [unavailableProduct],
        pagination: productList.pagination,
      });
    });
    renderCatalogue();

    expect(await screen.findByText(/Currently unavailable\./, { selector: ".product-stock-notice" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeVisible();
    expect(screen.queryByText("Out of stock")).not.toBeInTheDocument();
  });

  it("rejects malformed sale prices and stock counts", async () => {
    installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : jsonResponse({
            products: [withProductFields({ salePriceCents: product.priceCents, stockQuantity: -1 })],
            pagination: productList.pagination,
          }),
    );
    renderCatalogue();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend returned an invalid catalogue response.",
    );
  });

  it("keeps an unpriced product in the catalogue without exposing a fabricated price", async () => {
    const unpricedProduct = {
      ...productListing,
      priceCents: null,
      priceConfirmed: false,
      isAvailable: false,
    };
    installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : jsonResponse({
            products: [productListing, unpricedProduct],
            pagination: { ...productList.pagination, total: 2 },
          }),
    );
    renderCatalogue();

    expect(await screen.findByText("Price unavailable")).toBeVisible();
    expect(screen.getByText("This product is not currently available to purchase.")).toBeVisible();
    expect(screen.getByText(product.name)).toBeVisible();
    const addButtons = screen.getAllByRole("button", { name: "Add to cart" });
    expect(addButtons[0]).toBeEnabled();
    expect(addButtons[1]).toBeDisabled();
    expect(getSellingPriceCents({
      priceCents: null,
      priceConfirmed: false,
    })).toBeUndefined();
  });

  it("prioritizes only the first catalogue image and lazy-loads later cards", async () => {
    const products = [0, 1, 2].map((index) => ({
      ...productListing,
      id: `product-${index + 1}`,
      name: `Aloe product ${index + 1}`,
      slug: `aloe-product-${index + 1}`,
      primaryImageReference:
        `https://res.cloudinary.com/healthyways/image/upload/aloe-${index + 1}.jpg`,
    }));
    installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : jsonResponse({
            products,
            pagination: { ...productList.pagination, total: products.length },
          }),
    );
    renderCatalogue();

    const first = await screen.findByRole("img", { name: "Aloe product 1 product image" });
    const second = screen.getByRole("img", { name: "Aloe product 2 product image" });
    const third = screen.getByRole("img", { name: "Aloe product 3 product image" });
    expect(first).toHaveAttribute("loading", "eager");
    expect(first).toHaveAttribute("fetchPriority", "high");
    expect(second).toHaveAttribute("loading", "eager");
    expect(second).toHaveAttribute("fetchPriority", "auto");
    expect(third).toHaveAttribute("loading", "lazy");
    expect(third).toHaveAttribute("fetchPriority", "auto");
    expect(first).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/healthyways/image/upload/f_auto,q_auto,c_fill,g_auto,w_240,h_240/aloe-1.jpg",
    );
  });

  it("shows an empty state when category and product results are empty", async () => {
    installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [] })
        : jsonResponse({
            products: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          }),
    );
    renderCatalogue();

    expect(
      await screen.findByText("There are no products in the catalogue right now."),
    ).toBeVisible();
    expect(screen.getByText("No categories are available right now.")).toBeVisible();
  });

  it("treats inactive entries in the public category response as a contract error", async () => {
    installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [{ ...category, isActive: false }] })
        : jsonResponse(productList),
    );
    renderCatalogue();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend returned an invalid catalogue response.",
    );
  });

  it("shows loading feedback while the product list request is pending", async () => {
    let resolveProducts: ((response: Response) => void) | undefined;
    installApi((url) => {
      if (url.pathname.endsWith("/categories")) return jsonResponse({ categories: [category] });
      return new Promise<Response>((resolve) => {
        resolveProducts = resolve;
      });
    });
    renderCatalogue();

    expect(await screen.findByText("Loading catalogue…")).toBeVisible();
    await act(async () => {
      resolveProducts?.(jsonResponse(productList));
    });
    expect(await screen.findByText(product.name)).toBeVisible();
  });

  it("shows a recoverable API error and retries the failed product request", async () => {
    let productAttempts = 0;
    const fetcher = installApi((url) => {
      if (url.pathname.endsWith("/categories")) return jsonResponse({ categories: [category] });
      productAttempts += 1;
      return productAttempts === 1
        ? jsonResponse({ error: "Catalogue temporarily unavailable." }, 503)
        : jsonResponse(productList);
    });
    renderCatalogue();

    expect(
      await screen.findByText("The catalogue is unavailable: Catalogue temporarily unavailable."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Retry catalogue" }));

    expect(await screen.findByText(product.name)).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("does not display an arbitrary non-JSON proxy error body", async () => {
    installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : new Response("<h1>internal proxy detail</h1>", {
            status: 503,
            headers: { "content-type": "text/html" },
          }),
    );
    renderCatalogue();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The catalogue is unavailable (HTTP 503).",
    );
    expect(screen.queryByText(/internal proxy detail/i)).not.toBeInTheDocument();
  });

  it("rejects malformed required product fields instead of attempting to render them", async () => {
    installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : jsonResponse({
            products: [{ ...productListing, category: null }],
            pagination: productList.pagination,
          }),
    );
    renderCatalogue();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend returned an invalid catalogue response.",
    );
    expect(screen.queryByText(product.name)).not.toBeInTheDocument();
  });

  it("requests only the documented category filter and page/sort parameters", async () => {
    const fetcher = installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : jsonResponse(productList),
    );
    renderCatalogue();
    await screen.findByText(product.name);

    fireEvent.click(screen.getByRole("button", { name: "Botanical care" }));
    await waitFor(() => {
      const productRequest = fetcher.mock.calls
        .map(([input]) => new URL(String(input)))
        .find((url) => url.pathname.endsWith("/products") && url.searchParams.has("categoryId"));
      expect(productRequest?.searchParams.get("categoryId")).toBe(category.id);
      expect(productRequest?.searchParams.get("page")).toBe("1");
      expect(productRequest?.searchParams.get("limit")).toBe("20");
      expect(productRequest?.searchParams.get("sortBy")).toBe("name");
      expect(productRequest?.searchParams.get("sortOrder")).toBe("asc");
    });
  });

  it("applies documented search, integer-cent price filters, and sorting", async () => {
    const fetcher = installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : jsonResponse(productList),
    );
    renderCatalogue();
    await screen.findByText(product.name);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search products" }), {
      target: { value: " aloe " },
    });
    fireEvent.change(screen.getByLabelText("Minimum price (ZAR)"), {
      target: { value: "15.50" },
    });
    fireEvent.change(screen.getByLabelText("Maximum price (ZAR)"), {
      target: { value: "30" },
    });
    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "priceCents" } });
    fireEvent.change(screen.getByLabelText("Sort order"), { target: { value: "desc" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() => {
      const request = fetcher.mock.calls
        .map(([input]) => new URL(String(input)))
        .find(
          (url) =>
            url.pathname.endsWith("/products") &&
            url.searchParams.get("q") === "aloe" &&
            url.searchParams.has("minPriceCents"),
        );
      expect(request?.searchParams.get("minPriceCents")).toBe("1550");
      expect(request?.searchParams.get("maxPriceCents")).toBe("3000");
      expect(request?.searchParams.get("sortBy")).toBe("priceCents");
      expect(request?.searchParams.get("sortOrder")).toBe("desc");
      expect(request?.searchParams.get("page")).toBe("1");
    });
  });

  it("rejects malformed price filters without sending another request", async () => {
    const fetcher = installApi((url) =>
      url.pathname.endsWith("/categories")
        ? jsonResponse({ categories: [category] })
        : jsonResponse(productList),
    );
    renderCatalogue();
    await screen.findByText(product.name);
    const productRequestsBeforeSubmit = fetcher.mock.calls.filter(([input]) =>
      String(input).includes("/products?"),
    ).length;

    fireEvent.change(screen.getByLabelText("Minimum price (ZAR)"), {
      target: { value: "15.999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter prices with up to two decimal places.",
    );
    expect(
      fetcher.mock.calls.filter(([input]) => String(input).includes("/products?")),
    ).toHaveLength(productRequestsBeforeSubmit);
  });

  it("loads product detail by slug and omits absent optional packaging", async () => {
    const fetcher = installApi(() => jsonResponse({ product }));
    const { onBackToCatalogue } = renderCatalogue(product.slug);

    expect(await screen.findByRole("heading", { name: product.name })).toBeVisible();
    expect(
      screen.getByText(
        (_, element) =>
          element?.textContent?.replace(/\u00a0/g, " ") ===
          formatZarCents(product.priceCents).replace(/\u00a0/g, " "),
      ),
    ).toBeVisible();
    expect(screen.getByText(product.description)).toBeVisible();
    expect(screen.queryByText(/packaging/i)).not.toBeInTheDocument();
    expect(fetcher.mock.calls[0]?.[0]).toBe("http://localhost:3000/api/v1/products/aloe-product");

    fireEvent.click(screen.getByRole("button", { name: "Back to catalogue" }));
    expect(onBackToCatalogue).toHaveBeenCalledOnce();
  });

  it("renders documented optional packaging without requiring it", async () => {
    const packagedProduct = { ...product, packaging: { amount: 120, unit: "ml" } };
    installApi(() => jsonResponse({ product: packagedProduct }));
    renderCatalogue(product.slug);

    expect(await screen.findByText("120 ml")).toBeVisible();
  });

  it("renders only approved image URLs and replaces failed gallery images accessibly", async () => {
    vi.stubEnv("VITE_PRODUCT_IMAGE_ALLOWED_HOSTS", "images.example.test");
    const productWithImages = {
      ...product,
      imageReferences: [
        "https://images.example.test/aloe-front.jpg",
        "https://unapproved.example.test/aloe-side.jpg",
        "https://images.example.test/aloe-side.jpg",
      ],
    };
    installApi(() => jsonResponse({ product: productWithImages }));
    renderCatalogue(product.slug);

    const images = await screen.findAllByRole("img", { name: /Aloe product image \d/ });
    expect(images).toHaveLength(2);
    fireEvent.error(images[0]!);

    expect(
      await screen.findByRole("img", { name: "Aloe product image 1 unavailable" }),
    ).toBeVisible();
    expect(screen.getByRole("img", { name: "Aloe product image 2" })).toBeVisible();
  });

  it("renders the standard Cloudinary image host without requiring a frontend host entry", async () => {
    vi.stubEnv("VITE_PRODUCT_IMAGE_ALLOWED_HOSTS", "");
    const cloudinaryProduct = {
      ...product,
      imageReferences: ["https://res.cloudinary.com/healthyways/image/upload/aloe.jpg"],
    };
    installApi(() => jsonResponse({ product: cloudinaryProduct }));
    renderCatalogue(product.slug);

    expect(await screen.findByRole("img", { name: "Aloe product image 1" })).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/healthyways/image/upload/f_auto,q_auto,c_fill,g_auto,w_240,h_240/aloe.jpg",
    );
  });

  it("uses the selected primary image without reordering gallery references", async () => {
    vi.stubEnv("VITE_PRODUCT_IMAGE_ALLOWED_HOSTS", "images.example.test");
    const firstImage = "https://images.example.test/aloe-front.jpg";
    const primaryImage = "https://images.example.test/aloe-primary.jpg";
    const productWithPrimaryImage = {
      ...product,
      imageReferences: [firstImage, primaryImage],
      primaryImageReference: primaryImage,
    };
    installApi(() => jsonResponse({ product: productWithPrimaryImage }));
    renderCatalogue(product.slug);

    const images = await screen.findAllByRole("img", { name: /Aloe product image \d/ });
    expect(images[0]).toHaveAttribute("src", firstImage);
    expect(images[1]).toHaveAttribute("src", primaryImage);
    expect(images[1]).toHaveAttribute("fetchPriority", "high");
  });

  it("transforms only Cloudinary image URLs and preserves the original for other allowed hosts", () => {
    const cloudinary = getResponsiveProductImage(
      "https://res.cloudinary.com/healthyways/image/upload/v123/products/aloe.jpg",
      [240, 480],
    );
    expect(cloudinary?.src).toBe(
      "https://res.cloudinary.com/healthyways/image/upload/f_auto,q_auto,c_fill,g_auto,w_240,h_240/v123/products/aloe.jpg",
    );
    expect(cloudinary?.srcSet).toContain("w_480,h_480/v123/products/aloe.jpg 480w");
    expect(
      getResponsiveProductImage("https://images.example.test/aloe.jpg", [240]),
    ).toBeUndefined();
    expect(
      getPrimaryProductImageUrl(
        "https://images.example.test/removed.jpg",
        ["https://images.example.test/aloe.jpg"],
      ),
    ).toBe("https://images.example.test/aloe.jpg");
  });

  it("accepts configured approved hosts when they are supplied as full HTTPS URLs", async () => {
    vi.stubEnv("VITE_PRODUCT_IMAGE_ALLOWED_HOSTS", "https://images.example.test, https://cdn.example.test");
    const configuredHostProduct = {
      ...product,
      imageReferences: ["https://images.example.test/aloe-front.jpg"],
    };
    installApi(() => jsonResponse({ product: configuredHostProduct }));
    renderCatalogue(product.slug);

    expect(await screen.findByRole("img", { name: "Aloe product image 1" })).toHaveAttribute(
      "src",
      "https://images.example.test/aloe-front.jpg",
    );
  });

  it("rejects malformed packaging values instead of displaying them", async () => {
    const malformedProduct = { ...product, packaging: { amount: -1, unit: "ml" } };
    installApi(() => jsonResponse({ product: malformedProduct }));
    renderCatalogue(product.slug);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend returned an invalid catalogue response.",
    );
    expect(screen.queryByText("-1 ml")).not.toBeInTheDocument();
  });

  it("shows the documented unavailable state for a missing product", async () => {
    installApi(() => jsonResponse({ error: "Not found" }, 404));
    renderCatalogue(product.slug);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This product is not currently available.",
    );
    expect(screen.getByRole("button", { name: "Back to catalogue" })).toBeVisible();
  });

  it("rejects a malformed product detail response", async () => {
    installApi(() => jsonResponse({ product: { ...product, priceCents: -14550 } }));
    renderCatalogue(product.slug);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Backend returned an invalid catalogue response.",
    );
    expect(screen.queryByText(product.name)).not.toBeInTheDocument();
  });

  it("preserves the launch hero, countdown, contact actions, and catalogue entry point", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-02T12:00:00+02:00"));

    render(<LaunchExperience />);

    expect(
      screen.getByRole("heading", { name: /Natural wellness, beautifully renewed/i }),
    ).toBeVisible();
    expect(screen.getByText("3 NOVEMBER 2026")).toBeVisible();
    expect(screen.getByRole("timer")).toBeVisible();
    expect(screen.getByRole("img", { name: /Sunlit green botanical leaves/i })).toBeVisible();
    expect(screen.getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute(
      "href",
      "https://wa.me/27796871118",
    );
    expect(screen.getByRole("link", { name: "Email Us" })).toHaveAttribute(
      "href",
      "mailto:info@healtywayssa.co.za",
    );
    expect(screen.getByRole("link", { name: /079 687 1118/ })).toHaveAttribute(
      "href",
      "tel:+27796871118",
    );
    expect(
      screen.queryByRole("link", { name: "Explore the development preview" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /open cart/i })).not.toBeInTheDocument();
  });
});
