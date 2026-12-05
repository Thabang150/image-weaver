import {
  ApiResponseError,
  createConfiguredApiClient,
  type createApiClient,
} from "./client";

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProductCard {
  id: string;
  name: string;
  slug: string;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  priceCents: number | null;
  priceConfirmed: boolean;
  salePriceCents?: number;
  stockQuantity?: number;
  isAvailable: boolean;
  primaryImageReference?: string;
}

export interface PublicProductListing extends PublicProductCard {
  shortDescription: string;
  packaging?: {
    amount: number;
    unit: string;
  };
}

export interface PublicProduct extends PublicProductCard {
  description: string;
  imageReferences: string[];
  shortDescription?: string;
  productForm?: "capsules";
  isMockData?: boolean;
  requiresConfirmation?: string[];
  packaging?: {
    amount: number;
    unit: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ProductPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProductList {
  products: PublicProductListing[];
  pagination: ProductPagination;
}

export function getSellingPriceCents(product: Pick<PublicProductCard, "priceCents" | "salePriceCents" | "priceConfirmed">): number | undefined {
  if (
    !product.priceConfirmed ||
    product.priceCents === null ||
    !Number.isSafeInteger(product.priceCents) ||
    product.priceCents <= 0
  ) {
    return undefined;
  }
  return product.salePriceCents ?? product.priceCents;
}

export type CatalogueApiClient = Pick<ReturnType<typeof createApiClient>, "request">;
export type CatalogueReadOptions = { signal?: AbortSignal };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function isSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isValidPricing(value: Record<string, unknown>): boolean {
  const priceConfirmed = value["priceConfirmed"];
  const priceCents = value["priceCents"];
  const salePriceCents = value["salePriceCents"];
  if (typeof priceConfirmed !== "boolean") return false;
  if (!priceConfirmed) {
    return priceCents === null &&
      (salePriceCents === undefined ||
        (isSafeInteger(salePriceCents) && salePriceCents > 0));
  }
  if (!isSafeInteger(priceCents) || priceCents <= 0) return false;
  return salePriceCents === undefined ||
    (isSafeInteger(salePriceCents) &&
      salePriceCents > 0 &&
      salePriceCents < priceCents);
}

function isProductPagination(value: unknown): value is ProductPagination {
  return (
    isRecord(value) &&
    isSafeInteger(value["page"]) &&
    value["page"] >= 1 &&
    isSafeInteger(value["limit"]) &&
    value["limit"] >= 1 &&
    isSafeInteger(value["total"]) &&
    value["total"] >= 0 &&
    isSafeInteger(value["totalPages"]) &&
    value["totalPages"] >= 0
  );
}

function isPublicCategory(value: unknown): value is PublicCategory {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    typeof value["name"] === "string" &&
    typeof value["slug"] === "string" &&
    (value["description"] === undefined || typeof value["description"] === "string") &&
    value["isActive"] === true &&
    typeof value["createdAt"] === "string" &&
    typeof value["updatedAt"] === "string"
  );
}

function isPublicProduct(value: unknown): value is PublicProduct {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    typeof value["name"] !== "string" ||
    typeof value["slug"] !== "string" ||
    typeof value["description"] !== "string" ||
    !isValidPricing(value) ||
    (value["stockQuantity"] !== undefined &&
      (!isSafeInteger(value["stockQuantity"]) || value["stockQuantity"] < 0)) ||
    typeof value["isAvailable"] !== "boolean" ||
    !isStringArray(value["imageReferences"]) ||
    typeof value["createdAt"] !== "string" ||
    typeof value["updatedAt"] !== "string"
  ) {
    return false;
  }

  const category = value["category"];
  const packaging = value["packaging"];
  return (
    isRecord(category) &&
    typeof category["id"] === "string" &&
    typeof category["name"] === "string" &&
    typeof category["slug"] === "string" &&
    (value["primaryImageReference"] === undefined ||
      typeof value["primaryImageReference"] === "string") &&
    (value["shortDescription"] === undefined || typeof value["shortDescription"] === "string") &&
    (value["productForm"] === undefined || value["productForm"] === "capsules") &&
    (value["isMockData"] === undefined || typeof value["isMockData"] === "boolean") &&
    (value["requiresConfirmation"] === undefined ||
      (Array.isArray(value["requiresConfirmation"]) &&
        value["requiresConfirmation"].every((entry) => typeof entry === "string"))) &&
    (packaging === undefined ||
      (isRecord(packaging) &&
        typeof packaging["amount"] === "number" &&
        Number.isFinite(packaging["amount"]) &&
        packaging["amount"] > 0 &&
        typeof packaging["unit"] === "string"))
  );
}

function isPublicProductListing(value: unknown): value is PublicProductListing {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    typeof value["name"] !== "string" ||
    typeof value["slug"] !== "string" ||
    typeof value["shortDescription"] !== "string" ||
    !isValidPricing(value) ||
    (value["stockQuantity"] !== undefined &&
      (!isSafeInteger(value["stockQuantity"]) || value["stockQuantity"] < 0)) ||
    typeof value["isAvailable"] !== "boolean" ||
    (value["primaryImageReference"] !== undefined &&
      typeof value["primaryImageReference"] !== "string")
  ) {
    return false;
  }

  const category = value["category"];
  const packaging = value["packaging"];
  return (
    isRecord(category) &&
    typeof category["id"] === "string" &&
    typeof category["name"] === "string" &&
    typeof category["slug"] === "string" &&
    (packaging === undefined ||
      (isRecord(packaging) &&
        typeof packaging["amount"] === "number" &&
        Number.isFinite(packaging["amount"]) &&
        packaging["amount"] > 0 &&
        typeof packaging["unit"] === "string"))
  );
}

function invalidResponse(): never {
  throw new ApiResponseError(200, "Backend returned an invalid catalogue response.");
}

function parseCategories(value: unknown): { categories: PublicCategory[] } {
  if (!isRecord(value) || !Array.isArray(value["categories"])) return invalidResponse();
  const categories: PublicCategory[] = [];
  for (const category of value["categories"]) {
    if (!isPublicCategory(category)) return invalidResponse();
    categories.push(category);
  }
  return { categories };
}

function parseProductList(value: unknown): ProductList {
  if (!isRecord(value) || !Array.isArray(value["products"])) {
    return invalidResponse();
  }

  const products: PublicProductListing[] = [];
  for (const product of value["products"]) {
    if (!isPublicProductListing(product)) return invalidResponse();
    products.push(product);
  }

  const pagination = value["pagination"];
  if (!isProductPagination(pagination)) return invalidResponse();
  return { products, pagination };
}

function parseProduct(value: unknown): { product: PublicProduct } {
  if (!isRecord(value) || !isPublicProduct(value["product"])) return invalidResponse();
  return { product: value["product"] };
}

export function createCatalogueApi(client: CatalogueApiClient) {
  return {
    async getCategories(options: CatalogueReadOptions = {}) {
      return parseCategories(await client.request<unknown>("/categories", {
        signal: options.signal,
        retryNotModified: true,
      }));
    },

    async getProducts(
      options: {
        page: number;
        limit?: number;
        q?: string;
        categoryId?: string;
        minPriceCents?: number;
        maxPriceCents?: number;
        sortBy?: "createdAt" | "name" | "priceCents";
        sortOrder?: "asc" | "desc";
      },
      readOptions: CatalogueReadOptions = {},
    ) {
      const query = new URLSearchParams({
        page: String(options.page),
        limit: String(options.limit ?? 20),
        sortBy: options.sortBy ?? "name",
        sortOrder: options.sortOrder ?? "asc",
      });
      if (options.q) query.set("q", options.q);
      if (options.categoryId) query.set("categoryId", options.categoryId);
      if (options.minPriceCents !== undefined) {
        query.set("minPriceCents", String(options.minPriceCents));
      }
      if (options.maxPriceCents !== undefined) {
        query.set("maxPriceCents", String(options.maxPriceCents));
      }

      return parseProductList(await client.request<unknown>(`/products?${query.toString()}`, {
        signal: readOptions.signal,
        retryNotModified: true,
      }));
    },

    async getProductBySlug(slug: string, readOptions: CatalogueReadOptions = {}) {
      return parseProduct(await client.request<unknown>(
        `/products/${encodeURIComponent(slug)}`,
        {
          signal: readOptions.signal,
          retryNotModified: true,
        },
      ));
    },
  };
}

function getCatalogueApi() {
  return createCatalogueApi(createConfiguredApiClient());
}

export const catalogueApi = {
  getCategories: (readOptions?: CatalogueReadOptions) =>
    getCatalogueApi().getCategories(readOptions),
  getProducts: (
    options: Parameters<ReturnType<typeof createCatalogueApi>["getProducts"]>[0],
    readOptions?: CatalogueReadOptions,
  ) => getCatalogueApi().getProducts(options, readOptions),
  getProductBySlug: (slug: string, readOptions?: CatalogueReadOptions) =>
    getCatalogueApi().getProductBySlug(slug, readOptions),
};
