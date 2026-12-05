import { ApiResponseError, createConfiguredApiClient, type createApiClient } from "./client";

export interface AdminInventoryItem {
  productId: string;
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  status: "draft" | "active" | "inactive" | "archived";
  stockQuantity: number;
  updatedAt: string;
}

export interface AdminUploadedImage {
  url: string;
  publicId: string;
  originalFilename: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
}

export interface AdminShippingParcel {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  weightGrams: number;
  verified: boolean;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
  isActive: boolean;
  imageReference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  categoryId: string;
  shortDescription?: string;
  priceCents: number | null;
  salePriceCents?: number;
  costCents?: number;
  priceConfirmed?: boolean;
  primaryImageReference?: string;
  packaging?: { amount: number; unit: string };
  shippingParcel?: AdminShippingParcel | null;
  lowStockThreshold?: number;
  status: "draft" | "active" | "inactive" | "archived";
  imageReferences: string[];
  isMockData?: boolean;
  requiresConfirmation?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductList {
  products: AdminProduct[];
  pagination: InventoryList["pagination"];
}

export interface InventoryList {
  inventory: AdminInventoryItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface InventoryAdjustmentResult {
  adjustment: {
    id: string;
    productId: string;
    quantityDelta: number;
    resultingQuantity: number;
    reason: string;
    adjustedBy: string;
    movementType: "manual" | "order-reservation" | "order-release";
    referenceOrderId?: string;
    createdAt: string;
  };
  replayed: boolean;
}

export interface AdminOrderSummary {
  id: string;
  orderNumber: string;
  isGuest?: boolean;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  subtotalCents?: number;
  deliveryAddress?: {
    recipientName?: string;
    phoneNumber?: string;
    addressLine1?: string;
    addressLine2?: string;
    localArea?: string;
    city?: string;
    province?: string;
    postalCode?: string;
    country?: string;
    deliveryInstructions?: string;
  };
  items?: AdminOrderItem[];
  shippingQuote?: { chargeCents: number };
  fulfillmentNotes?: string;
  courierName?: string;
  waybillNumber?: string;
  dispatchEmailStatus?: "not_sent" | "sending" | "sent" | "failed";
  dispatchEmailSentAt?: string;
  shipmentTracking?: {
    provider: "shiplogic" | "manual";
    reference?: string;
    trackingUrl?: string;
    status?: string;
    statusUpdatedAt?: string;
    bookedAt?: string;
    dispatchedAt?: string;
    deliveredAt?: string;
  };
  status: string;
  fulfillmentStatus: string;
  fulfillmentMethod: "delivery" | "collection" | "pickup";
  pickupPoint?: {
    id: string;
    provider: "tcg-locker";
    name: string;
    type?: "locker" | "counter" | "point";
    address?: string;
  };
  collectionLocation?: {
    name: string;
    address: string;
    instructions?: string;
    contactName?: string;
    contactEmail?: string;
    contactMobile?: string;
  };
  totalCents: number;
  currency: "ZAR";
  createdAt: string;
  archivedAt?: string;
  archivedBy?: string;
  cancellation?: {
    reason: string;
    cancelledBy?: string;
    cancelledAt: string;
    wasPaid?: boolean;
  };
  archiveHistory?: Array<{
    action: "archived" | "restored";
    administratorId: string;
    occurredAt: string;
  }>;
  shipmentBooking: null | {
    status: string;
    attempts: number;
    providerShipmentId?: string;
    trackingReference?: string;
    lastErrorCode?: string;
    bookedAt?: string;
  };
}

export interface AdminOrderItem {
  productId: string;
  name: string;
  sku?: string;
  description?: string;
  quantity: number;
  unitPriceCents: number;
  lineSubtotalCents: number;
  imageUrl?: string;
}

export interface AdminOrderMetrics {
  totalOrders: number;
  awaitingPayment: number;
  paidToFulfil: number;
  dispatched: number;
  completed: number;
}

export interface AdminOrderFilters {
  q?: string;
  archiveStatus?: "active" | "archived" | "all";
  paymentStatus?: string;
  fulfillmentStatus?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface AdminOrderDetail extends AdminOrderSummary {
  items: AdminOrderItem[];
  paymentAttempts: Array<{
    id: string;
    merchantReference: string;
    status: string;
    amountCents: number;
    currency: "ZAR";
    transactionId?: string;
    paymentStatus?: string;
    createdAt: string;
    updatedAt: string;
    completedAt?: string;
  }>;
  dispatchEmailHistory: Array<{
    status: "sent" | "failed";
    recipient: string;
    attemptedAt: string;
    providerMessageId?: string;
    failureCode?: "provider_rejected" | "provider_error";
  }>;
}

export interface AdminDispatchEmailPreview {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface AdminOrderListResponse {
  orders: AdminOrderSummary[];
  pagination: InventoryList["pagination"];
  metrics?: AdminOrderMetrics;
}

export type AdminApiClient = Pick<ReturnType<typeof createApiClient>, "request">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function parseAdminCancellation(
  value: unknown,
): AdminOrderSummary["cancellation"] | undefined {
  if (value === undefined || value === null) return undefined;
  if (
    !isRecord(value) ||
    typeof value["reason"] !== "string" ||
    typeof value["cancelledAt"] !== "string" ||
    (value["cancelledBy"] !== undefined && typeof value["cancelledBy"] !== "string") ||
    (value["wasPaid"] !== undefined && typeof value["wasPaid"] !== "boolean")
  )
    return invalidAdminResponse();
  return {
    reason: value["reason"],
    cancelledAt: value["cancelledAt"],
    ...(typeof value["cancelledBy"] === "string" ? { cancelledBy: value["cancelledBy"] } : {}),
    ...(typeof value["wasPaid"] === "boolean" ? { wasPaid: value["wasPaid"] } : {}),
  };
}

function parseAdminArchiveHistory(
  value: unknown,
): NonNullable<AdminOrderSummary["archiveHistory"]> {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return invalidAdminResponse();
  return value.map((event) => {
    if (
      !isRecord(event) ||
      (event["action"] !== "archived" && event["action"] !== "restored") ||
      typeof event["administratorId"] !== "string" ||
      typeof event["occurredAt"] !== "string"
    )
      return invalidAdminResponse();
    return {
      action: event["action"],
      administratorId: event["administratorId"],
      occurredAt: event["occurredAt"],
    };
  });
}

function parseAdminOrderItems(value: unknown): AdminOrderItem[] {
  if (!Array.isArray(value)) return invalidAdminResponse();
  return value.map((item): AdminOrderItem => {
    if (
      !isRecord(item) ||
      typeof item["productId"] !== "string" ||
      typeof item["name"] !== "string" ||
      !isSafeInteger(item["quantity"]) ||
      !isSafeInteger(item["unitPriceCents"]) ||
      !isSafeInteger(item["lineSubtotalCents"]) ||
      (item["sku"] !== undefined &&
        item["sku"] !== null &&
        typeof item["sku"] !== "string") ||
      (item["description"] !== undefined &&
        item["description"] !== null &&
        typeof item["description"] !== "string") ||
      (item["imageUrl"] !== undefined &&
        item["imageUrl"] !== null &&
        typeof item["imageUrl"] !== "string")
    )
      return invalidAdminResponse();
    return {
      productId: item["productId"],
      name: item["name"],
      ...(typeof item["sku"] === "string" ? { sku: item["sku"] } : {}),
      ...(typeof item["description"] === "string" ? { description: item["description"] } : {}),
      quantity: item["quantity"],
      unitPriceCents: item["unitPriceCents"],
      lineSubtotalCents: item["lineSubtotalCents"],
      ...(typeof item["imageUrl"] === "string" ? { imageUrl: item["imageUrl"] } : {}),
    };
  });
}

function parseAdminDeliveryAddress(
  value: unknown,
): AdminOrderSummary["deliveryAddress"] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value)) return invalidAdminResponse();
  const fields = [
    "recipientName",
    "phoneNumber",
    "addressLine1",
    "addressLine2",
    "localArea",
    "city",
    "province",
    "postalCode",
    "country",
    "deliveryInstructions",
  ] as const;
  if (
    fields.some(
      (field) =>
        value[field] !== undefined &&
        value[field] !== null &&
        typeof value[field] !== "string",
    )
  )
    return invalidAdminResponse();
  return {
    ...(typeof value["recipientName"] === "string"
      ? { recipientName: value["recipientName"] }
      : {}),
    ...(typeof value["phoneNumber"] === "string" ? { phoneNumber: value["phoneNumber"] } : {}),
    ...(typeof value["addressLine1"] === "string"
      ? { addressLine1: value["addressLine1"] }
      : {}),
    ...(typeof value["addressLine2"] === "string" ? { addressLine2: value["addressLine2"] } : {}),
    ...(typeof value["localArea"] === "string" ? { localArea: value["localArea"] } : {}),
    ...(typeof value["city"] === "string" ? { city: value["city"] } : {}),
    ...(typeof value["province"] === "string" ? { province: value["province"] } : {}),
    ...(typeof value["postalCode"] === "string" ? { postalCode: value["postalCode"] } : {}),
    ...(typeof value["country"] === "string" ? { country: value["country"] } : {}),
    ...(typeof value["deliveryInstructions"] === "string"
      ? { deliveryInstructions: value["deliveryInstructions"] }
      : {}),
  };
}

function parseAdminOrderDetail(value: unknown): AdminOrderDetail {
  if (
    !isRecord(value) ||
    typeof value["id"] !== "string" ||
    typeof value["orderNumber"] !== "string" ||
    typeof value["status"] !== "string" ||
    typeof value["fulfillmentStatus"] !== "string" ||
    !isSafeInteger(value["totalCents"]) ||
    value["currency"] !== "ZAR" ||
    typeof value["createdAt"] !== "string" ||
    !Array.isArray(value["paymentAttempts"]) ||
    !Array.isArray(value["dispatchEmailHistory"])
  )
    return invalidAdminResponse();

  const fulfillmentMethod = value["fulfillmentMethod"] ?? "delivery";
  if (
    fulfillmentMethod !== "delivery" &&
    fulfillmentMethod !== "collection" &&
    fulfillmentMethod !== "pickup"
  )
    return invalidAdminResponse();

  const paymentAttempts = value["paymentAttempts"].map((attempt) => {
    if (
      !isRecord(attempt) ||
      typeof attempt["id"] !== "string" ||
      typeof attempt["merchantReference"] !== "string" ||
      typeof attempt["status"] !== "string" ||
      !isSafeInteger(attempt["amountCents"]) ||
      attempt["currency"] !== "ZAR" ||
      typeof attempt["createdAt"] !== "string" ||
      typeof attempt["updatedAt"] !== "string"
    )
      return invalidAdminResponse();
    return {
      id: attempt["id"],
      merchantReference: attempt["merchantReference"],
      status: attempt["status"],
      amountCents: attempt["amountCents"],
      currency: "ZAR" as const,
      ...(typeof attempt["transactionId"] === "string"
        ? { transactionId: attempt["transactionId"] }
        : {}),
      ...(typeof attempt["paymentStatus"] === "string"
        ? { paymentStatus: attempt["paymentStatus"] }
        : {}),
      createdAt: attempt["createdAt"],
      updatedAt: attempt["updatedAt"],
      ...(typeof attempt["completedAt"] === "string"
        ? { completedAt: attempt["completedAt"] }
        : {}),
    };
  });
  const dispatchEmailHistory = value["dispatchEmailHistory"].map((attempt) => {
    if (
      !isRecord(attempt) ||
      (attempt["status"] !== "sent" && attempt["status"] !== "failed") ||
      typeof attempt["recipient"] !== "string" ||
      typeof attempt["attemptedAt"] !== "string" ||
      (attempt["providerMessageId"] !== undefined &&
        typeof attempt["providerMessageId"] !== "string") ||
      (attempt["failureCode"] !== undefined &&
        attempt["failureCode"] !== "provider_rejected" &&
        attempt["failureCode"] !== "provider_error")
    )
      return invalidAdminResponse();
    return {
      status: attempt["status"],
      recipient: attempt["recipient"],
      attemptedAt: attempt["attemptedAt"],
      ...(typeof attempt["providerMessageId"] === "string"
        ? { providerMessageId: attempt["providerMessageId"] }
        : {}),
      ...(attempt["failureCode"] === "provider_rejected" ||
      attempt["failureCode"] === "provider_error"
        ? { failureCode: attempt["failureCode"] }
        : {}),
    };
  });

  let dispatchEmailStatus: AdminOrderSummary["dispatchEmailStatus"];
  if (value["dispatchEmailStatus"] !== undefined && value["dispatchEmailStatus"] !== null) {
    if (
      value["dispatchEmailStatus"] !== "not_sent" &&
      value["dispatchEmailStatus"] !== "sending" &&
      value["dispatchEmailStatus"] !== "sent" &&
      value["dispatchEmailStatus"] !== "failed"
    )
      return invalidAdminResponse();
    dispatchEmailStatus = value["dispatchEmailStatus"];
  }
  let shipmentTracking: AdminOrderSummary["shipmentTracking"];
  if (value["shipmentTracking"] !== undefined && value["shipmentTracking"] !== null) {
    const tracking = value["shipmentTracking"];
    if (
      !isRecord(tracking) ||
      (tracking["provider"] !== "shiplogic" && tracking["provider"] !== "manual")
    )
      return invalidAdminResponse();
    shipmentTracking = {
      provider: tracking["provider"],
      ...(typeof tracking["reference"] === "string" ? { reference: tracking["reference"] } : {}),
      ...(typeof tracking["trackingUrl"] === "string"
        ? { trackingUrl: tracking["trackingUrl"] }
        : {}),
      ...(typeof tracking["status"] === "string" ? { status: tracking["status"] } : {}),
      ...(typeof tracking["statusUpdatedAt"] === "string"
        ? { statusUpdatedAt: tracking["statusUpdatedAt"] }
        : {}),
      ...(typeof tracking["bookedAt"] === "string" ? { bookedAt: tracking["bookedAt"] } : {}),
      ...(typeof tracking["dispatchedAt"] === "string"
        ? { dispatchedAt: tracking["dispatchedAt"] }
        : {}),
      ...(typeof tracking["deliveredAt"] === "string"
        ? { deliveredAt: tracking["deliveredAt"] }
        : {}),
    };
  }
  const deliveryAddress = parseAdminDeliveryAddress(value["deliveryAddress"]);
  let pickupPoint: AdminOrderSummary["pickupPoint"];
  if (value["pickupPoint"] !== undefined && value["pickupPoint"] !== null) {
    const raw = value["pickupPoint"];
    if (
      !isRecord(raw) ||
      typeof raw["id"] !== "string" ||
      raw["provider"] !== "tcg-locker" ||
      typeof raw["name"] !== "string"
    )
      return invalidAdminResponse();
    pickupPoint = {
      id: raw["id"],
      provider: "tcg-locker",
      name: raw["name"],
      ...(raw["type"] === "locker" || raw["type"] === "counter" || raw["type"] === "point"
        ? { type: raw["type"] }
        : {}),
      ...(typeof raw["address"] === "string" ? { address: raw["address"] } : {}),
    };
  }
  let collectionLocation: AdminOrderSummary["collectionLocation"];
  if (value["collectionLocation"] !== undefined && value["collectionLocation"] !== null) {
    const raw = value["collectionLocation"];
    if (
      !isRecord(raw) ||
      typeof raw["name"] !== "string" ||
      typeof raw["address"] !== "string"
    )
      return invalidAdminResponse();
    collectionLocation = {
      name: raw["name"],
      address: raw["address"],
      ...(typeof raw["instructions"] === "string" ? { instructions: raw["instructions"] } : {}),
      ...(typeof raw["contactName"] === "string" ? { contactName: raw["contactName"] } : {}),
      ...(typeof raw["contactEmail"] === "string" ? { contactEmail: raw["contactEmail"] } : {}),
      ...(typeof raw["contactMobile"] === "string" ? { contactMobile: raw["contactMobile"] } : {}),
    };
  }
  let shipmentBooking: AdminOrderSummary["shipmentBooking"] = null;
  const booking = value["shipmentBooking"];
  if (booking !== undefined && booking !== null) {
    if (!isRecord(booking) || typeof booking["status"] !== "string")
      return invalidAdminResponse();
    shipmentBooking = {
      status: booking["status"],
      attempts: isSafeInteger(booking["attempts"]) ? booking["attempts"] : 0,
      ...(typeof booking["providerShipmentId"] === "string"
        ? { providerShipmentId: booking["providerShipmentId"] }
        : {}),
      ...(typeof booking["trackingReference"] === "string"
        ? { trackingReference: booking["trackingReference"] }
        : {}),
      ...(typeof booking["lastErrorCode"] === "string"
        ? { lastErrorCode: booking["lastErrorCode"] }
        : {}),
      ...(typeof booking["bookedAt"] === "string" ? { bookedAt: booking["bookedAt"] } : {}),
    };
  }
  const cancellation = parseAdminCancellation(value["cancellation"]);
  const archiveHistory = parseAdminArchiveHistory(value["archiveHistory"]);

  return {
    id: value["id"],
    orderNumber: value["orderNumber"],
    ...(typeof value["isGuest"] === "boolean" ? { isGuest: value["isGuest"] } : {}),
    ...(typeof value["customerName"] === "string" ? { customerName: value["customerName"] } : {}),
    ...(typeof value["customerPhone"] === "string" ? { customerPhone: value["customerPhone"] } : {}),
    ...(typeof value["customerEmail"] === "string"
      ? { customerEmail: value["customerEmail"] }
      : {}),
    ...(isSafeInteger(value["subtotalCents"]) ? { subtotalCents: value["subtotalCents"] } : {}),
    ...(deliveryAddress === undefined ? {} : { deliveryAddress }),
    items: parseAdminOrderItems(value["items"]),
    ...(isRecord(value["shippingQuote"]) && isSafeInteger(value["shippingQuote"]["chargeCents"])
      ? { shippingQuote: { chargeCents: value["shippingQuote"]["chargeCents"] } }
      : {}),
    ...(typeof value["fulfillmentNotes"] === "string"
      ? { fulfillmentNotes: value["fulfillmentNotes"] }
      : {}),
    ...(typeof value["courierName"] === "string" ? { courierName: value["courierName"] } : {}),
    ...(typeof value["waybillNumber"] === "string" ? { waybillNumber: value["waybillNumber"] } : {}),
    ...(dispatchEmailStatus === undefined ? {} : { dispatchEmailStatus }),
    ...(typeof value["dispatchEmailSentAt"] === "string"
      ? { dispatchEmailSentAt: value["dispatchEmailSentAt"] }
      : {}),
    ...(shipmentTracking === undefined ? {} : { shipmentTracking }),
    status: value["status"],
    fulfillmentStatus: value["fulfillmentStatus"],
    fulfillmentMethod,
    ...(pickupPoint === undefined ? {} : { pickupPoint }),
    ...(collectionLocation === undefined ? {} : { collectionLocation }),
    totalCents: value["totalCents"],
    currency: "ZAR",
    createdAt: value["createdAt"],
    shipmentBooking,
    ...(typeof value["archivedAt"] === "string" ? { archivedAt: value["archivedAt"] } : {}),
    ...(typeof value["archivedBy"] === "string" ? { archivedBy: value["archivedBy"] } : {}),
    ...(cancellation === undefined ? {} : { cancellation }),
    archiveHistory,
    paymentAttempts,
    dispatchEmailHistory,
  };
}

function isAdminStatus(value: unknown): value is AdminInventoryItem["status"] {
  return value === "draft" || value === "active" || value === "inactive" || value === "archived";
}

function isInventoryMovementType(
  value: unknown,
): value is InventoryAdjustmentResult["adjustment"]["movementType"] {
  return value === "manual" || value === "order-reservation" || value === "order-release";
}

function invalidAdminResponse(): never {
  throw new ApiResponseError(200, "Backend returned an invalid administrator response.");
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function parseUploadedImages(value: unknown): AdminUploadedImage[] {
  if (!isRecord(value) || !Array.isArray(value["images"])) return invalidAdminResponse();
  return value["images"].map((entry) => {
    if (
      !isRecord(entry) ||
      typeof entry["url"] !== "string" ||
      !isHttpsUrl(entry["url"]) ||
      typeof entry["publicId"] !== "string" ||
      typeof entry["originalFilename"] !== "string" ||
      typeof entry["format"] !== "string" ||
      !isSafeInteger(entry["width"]) ||
      !isSafeInteger(entry["height"]) ||
      !isSafeInteger(entry["bytes"])
    ) {
      return invalidAdminResponse();
    }
    return {
      url: entry["url"],
      publicId: entry["publicId"],
      originalFilename: entry["originalFilename"],
      format: entry["format"],
      width: entry["width"],
      height: entry["height"],
      bytes: entry["bytes"],
    };
  });
}

function parseCategories(value: unknown): AdminCategory[] {
  if (!isRecord(value) || !Array.isArray(value["categories"])) return invalidAdminResponse();
  return value["categories"].map((category): AdminCategory => {
    if (
      !isRecord(category) ||
      typeof category["id"] !== "string" ||
      typeof category["name"] !== "string" ||
      typeof category["slug"] !== "string" ||
      typeof category["isActive"] !== "boolean" ||
      typeof category["createdAt"] !== "string" ||
      typeof category["updatedAt"] !== "string" ||
      (category["description"] !== undefined && typeof category["description"] !== "string") ||
      (category["displayOrder"] !== undefined && !isSafeInteger(category["displayOrder"])) ||
      (category["imageReference"] !== undefined && typeof category["imageReference"] !== "string")
    ) {
      invalidAdminResponse();
    }
    return {
      id: category["id"],
      name: category["name"],
      slug: category["slug"],
      isActive: category["isActive"],
      createdAt: category["createdAt"],
      updatedAt: category["updatedAt"],
      ...(typeof category["description"] === "string"
        ? { description: category["description"] }
        : {}),
      ...(isSafeInteger(category["displayOrder"])
        ? { displayOrder: category["displayOrder"] }
        : {}),
      ...(typeof category["imageReference"] === "string"
        ? { imageReference: category["imageReference"] }
        : {}),
    };
  });
}

function parseInventory(value: unknown): InventoryList {
  if (!isRecord(value) || !Array.isArray(value["inventory"]) || !isRecord(value["pagination"])) {
    return invalidAdminResponse();
  }
  const pagination = value["pagination"];
  if (
    !isSafeInteger(pagination["page"]) ||
    !isSafeInteger(pagination["limit"]) ||
    !isSafeInteger(pagination["total"]) ||
    !isSafeInteger(pagination["totalPages"])
  ) {
    return invalidAdminResponse();
  }
  const inventory = value["inventory"].map((entry): AdminInventoryItem => {
    if (
      !isRecord(entry) ||
      typeof entry["productId"] !== "string" ||
      typeof entry["name"] !== "string" ||
      typeof entry["slug"] !== "string" ||
      typeof entry["sku"] !== "string" ||
      typeof entry["categoryId"] !== "string" ||
      !isAdminStatus(entry["status"]) ||
      !isSafeInteger(entry["stockQuantity"]) ||
      entry["stockQuantity"] < 0 ||
      typeof entry["updatedAt"] !== "string"
    ) {
      invalidAdminResponse();
    }
    return {
      productId: entry["productId"],
      name: entry["name"],
      slug: entry["slug"],
      sku: entry["sku"],
      categoryId: entry["categoryId"],
      status: entry["status"],
      stockQuantity: entry["stockQuantity"],
      updatedAt: entry["updatedAt"],
    };
  });
  return {
    inventory,
    pagination: {
      page: pagination["page"],
      limit: pagination["limit"],
      total: pagination["total"],
      totalPages: pagination["totalPages"],
    },
  };
}

function parseAdminProduct(value: unknown): AdminProduct {
  if (!isRecord(value) || !isRecord(value["product"])) return invalidAdminResponse();
  const product = value["product"];
  if (
    typeof product["id"] !== "string" ||
    typeof product["name"] !== "string" ||
    typeof product["slug"] !== "string" ||
    typeof product["sku"] !== "string" ||
    typeof product["description"] !== "string" ||
    typeof product["categoryId"] !== "string" ||
    (product["priceCents"] !== null &&
      (!isSafeInteger(product["priceCents"]) || product["priceCents"] <= 0)) ||
    !isAdminStatus(product["status"]) ||
    !Array.isArray(product["imageReferences"]) ||
    !product["imageReferences"].every((entry) => typeof entry === "string") ||
    (product["shortDescription"] !== undefined &&
      typeof product["shortDescription"] !== "string") ||
    (product["salePriceCents"] !== undefined &&
      (!isSafeInteger(product["salePriceCents"]) || product["salePriceCents"] <= 0)) ||
    (product["costCents"] !== undefined &&
      (!isSafeInteger(product["costCents"]) || product["costCents"] < 0)) ||
    (product["priceConfirmed"] !== undefined && typeof product["priceConfirmed"] !== "boolean") ||
    (product["primaryImageReference"] !== undefined &&
      typeof product["primaryImageReference"] !== "string") ||
    (product["lowStockThreshold"] !== undefined &&
      (!isSafeInteger(product["lowStockThreshold"]) || product["lowStockThreshold"] < 0)) ||
    (product["packaging"] !== undefined &&
      (!isRecord(product["packaging"]) ||
        typeof product["packaging"]["amount"] !== "number" ||
        !Number.isFinite(product["packaging"]["amount"]) ||
        product["packaging"]["amount"] <= 0 ||
        typeof product["packaging"]["unit"] !== "string")) ||
    (product["shippingParcel"] !== undefined &&
      product["shippingParcel"] !== null &&
      (!isRecord(product["shippingParcel"]) ||
        typeof product["shippingParcel"]["lengthCm"] !== "number" ||
        !Number.isFinite(product["shippingParcel"]["lengthCm"]) ||
        product["shippingParcel"]["lengthCm"] <= 0 ||
        typeof product["shippingParcel"]["widthCm"] !== "number" ||
        !Number.isFinite(product["shippingParcel"]["widthCm"]) ||
        product["shippingParcel"]["widthCm"] <= 0 ||
        typeof product["shippingParcel"]["heightCm"] !== "number" ||
        !Number.isFinite(product["shippingParcel"]["heightCm"]) ||
        product["shippingParcel"]["heightCm"] <= 0 ||
        !isSafeInteger(product["shippingParcel"]["weightGrams"]) ||
        product["shippingParcel"]["weightGrams"] <= 0 ||
        typeof product["shippingParcel"]["verified"] !== "boolean")) ||
    (product["isMockData"] !== undefined && typeof product["isMockData"] !== "boolean") ||
    (product["requiresConfirmation"] !== undefined &&
      (!Array.isArray(product["requiresConfirmation"]) ||
        !product["requiresConfirmation"].every((entry) => typeof entry === "string"))) ||
    typeof product["createdAt"] !== "string" ||
    typeof product["updatedAt"] !== "string"
  ) {
    return invalidAdminResponse();
  }
  return {
    id: product["id"],
    name: product["name"],
    slug: product["slug"],
    sku: product["sku"],
    description: product["description"],
    categoryId: product["categoryId"],
    priceCents: typeof product["priceCents"] === "number" ? product["priceCents"] : null,
    status: product["status"],
    imageReferences: product["imageReferences"],
    ...(typeof product["shortDescription"] === "string"
      ? { shortDescription: product["shortDescription"] }
      : {}),
    ...(isSafeInteger(product["salePriceCents"])
      ? { salePriceCents: product["salePriceCents"] }
      : {}),
    ...(isSafeInteger(product["costCents"]) ? { costCents: product["costCents"] } : {}),
    ...(typeof product["priceConfirmed"] === "boolean"
      ? { priceConfirmed: product["priceConfirmed"] }
      : {}),
    ...(typeof product["primaryImageReference"] === "string"
      ? { primaryImageReference: product["primaryImageReference"] }
      : {}),
    ...(isRecord(product["packaging"])
      ? {
          packaging: {
            amount: Number(product["packaging"]["amount"]),
            unit: String(product["packaging"]["unit"]),
          },
        }
      : {}),
    ...(product["shippingParcel"] === null
      ? { shippingParcel: null }
      : isRecord(product["shippingParcel"])
        ? {
            shippingParcel: {
              lengthCm: Number(product["shippingParcel"]["lengthCm"]),
              widthCm: Number(product["shippingParcel"]["widthCm"]),
              heightCm: Number(product["shippingParcel"]["heightCm"]),
              weightGrams: Number(product["shippingParcel"]["weightGrams"]),
              verified: Boolean(product["shippingParcel"]["verified"]),
            },
          }
        : {}),
    ...(isSafeInteger(product["lowStockThreshold"])
      ? { lowStockThreshold: product["lowStockThreshold"] }
      : {}),
    ...(typeof product["isMockData"] === "boolean" ? { isMockData: product["isMockData"] } : {}),
    ...(Array.isArray(product["requiresConfirmation"])
      ? {
          requiresConfirmation: product["requiresConfirmation"].filter(
            (entry): entry is string => typeof entry === "string",
          ),
        }
      : {}),
    createdAt: product["createdAt"],
    updatedAt: product["updatedAt"],
  };
}

function parsePagination(value: unknown): InventoryList["pagination"] {
  if (
    !isRecord(value) ||
    !isSafeInteger(value["page"]) ||
    !isSafeInteger(value["limit"]) ||
    !isSafeInteger(value["total"]) ||
    !isSafeInteger(value["totalPages"])
  ) {
    return invalidAdminResponse();
  }
  return {
    page: value["page"],
    limit: value["limit"],
    total: value["total"],
    totalPages: value["totalPages"],
  };
}

function parseProducts(value: unknown): AdminProductList {
  if (!isRecord(value) || !Array.isArray(value["products"])) return invalidAdminResponse();
  return {
    products: value["products"].map((product) => parseAdminProduct({ product })),
    pagination: parsePagination(value["pagination"]),
  };
}

function buildQuery(options: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : "";
}

function parseInventoryAdjustment(value: unknown): InventoryAdjustmentResult {
  if (!isRecord(value) || !isRecord(value["adjustment"])) return invalidAdminResponse();
  const adjustment = value["adjustment"];
  if (
    typeof adjustment["id"] !== "string" ||
    typeof adjustment["productId"] !== "string" ||
    !isSafeInteger(adjustment["quantityDelta"]) ||
    adjustment["quantityDelta"] === 0 ||
    !isSafeInteger(adjustment["resultingQuantity"]) ||
    adjustment["resultingQuantity"] < 0 ||
    typeof adjustment["reason"] !== "string" ||
    typeof adjustment["adjustedBy"] !== "string" ||
    !isInventoryMovementType(adjustment["movementType"]) ||
    (adjustment["referenceOrderId"] !== undefined &&
      typeof adjustment["referenceOrderId"] !== "string") ||
    typeof adjustment["createdAt"] !== "string" ||
    typeof value["replayed"] !== "boolean"
  ) {
    return invalidAdminResponse();
  }
  return {
    adjustment: {
      id: adjustment["id"],
      productId: adjustment["productId"],
      quantityDelta: adjustment["quantityDelta"],
      resultingQuantity: adjustment["resultingQuantity"],
      reason: adjustment["reason"],
      adjustedBy: adjustment["adjustedBy"],
      movementType: adjustment["movementType"],
      ...(typeof adjustment["referenceOrderId"] === "string"
        ? { referenceOrderId: adjustment["referenceOrderId"] }
        : {}),
      createdAt: adjustment["createdAt"],
    },
    replayed: value["replayed"],
  };
}

export function createAdminApi(client: AdminApiClient) {
  return {
    async getCategories() {
      return parseCategories(await client.request<unknown>("/admin/categories"));
    },
    async getProducts(options: {
      page: number;
      limit?: number;
      q?: string;
      categoryId?: string;
      status?: AdminProduct["status"];
    }) {
      return parseProducts(
        await client.request<unknown>(
          `/admin/products${buildQuery({
            page: options.page,
            limit: options.limit ?? 20,
            q: options.q,
            categoryId: options.categoryId,
            status: options.status,
          })}`,
        ),
      );
    },
    async getProduct(productId: string) {
      return parseAdminProduct(
        await client.request<unknown>(`/admin/products/${encodeURIComponent(productId)}`),
      );
    },
    async uploadProductImages(files: File[]): Promise<AdminUploadedImage[]> {
      const body = new FormData();
      for (const file of files) body.append("images", file);
      const response = await client.request<unknown>("/admin/uploads/images", {
        method: "POST",
        body,
      });
      return parseUploadedImages(response);
    },
    async getInventory(options: {
      page: number;
      limit?: number;
      q?: string;
      categoryId?: string;
      status?: AdminInventoryItem["status"];
      lowStockBelow?: number;
      sortBy?: "updatedAt" | "name" | "stockQuantity";
      sortOrder?: "asc" | "desc";
    }) {
      return parseInventory(
        await client.request<unknown>(
          `/admin/inventory${buildQuery({
            page: options.page,
            limit: options.limit ?? 20,
            q: options.q,
            categoryId: options.categoryId,
            status: options.status,
            lowStockBelow: options.lowStockBelow,
            sortBy: options.sortBy ?? "updatedAt",
            sortOrder: options.sortOrder ?? "desc",
          })}`,
        ),
      );
    },
    async getInventoryAdjustments(options: { page?: number; limit?: number } = {}) {
      return client.request<unknown>(
        `/admin/inventory/adjustments${buildQuery({
          page: options.page ?? 1,
          limit: options.limit ?? 20,
        })}`,
      );
    },
    async getProductInventoryAdjustments(
      productId: string,
      options: { page?: number; limit?: number } = {},
    ) {
      return client.request<unknown>(
        `/admin/products/${encodeURIComponent(productId)}/inventory-adjustments${buildQuery({
          page: options.page ?? 1,
          limit: options.limit ?? 20,
        })}`,
      );
    },
    async getAnalytics(
      report: "overview" | "sales" | "products" | "inventory" | "categories",
      options: {
        start?: string;
        end?: string;
        groupBy?: "day" | "week" | "month";
        page?: number;
        limit?: number;
        q?: string;
        categoryId?: string;
        status?: AdminProduct["status"];
      } = {},
    ) {
      return client.request<unknown>(
        `/admin/analytics/${report}${buildQuery({
          start: options.start,
          end: options.end,
          groupBy: options.groupBy,
          page: options.page,
          limit: options.limit,
          q: options.q,
          categoryId: options.categoryId,
          status: options.status,
        })}`,
      );
    },
    async getOrders(
      page = 1,
      limit = 20,
      filters: AdminOrderFilters = {},
    ): Promise<AdminOrderListResponse> {
      const response = await client.request<unknown>(
        `/admin/orders${buildQuery({
          page,
          limit,
          archiveStatus: filters.archiveStatus,
          q: filters.q,
          paymentStatus: filters.paymentStatus,
          fulfillmentStatus: filters.fulfillmentStatus,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
        })}`,
        { cache: "no-store", retryNotModified: true },
      );
      if (
        !isRecord(response) ||
        !Array.isArray(response["orders"]) ||
        !isRecord(response["pagination"])
      )
        return invalidAdminResponse();
      const pagination = response["pagination"];
      if (
        !isSafeInteger(pagination["page"]) ||
        !isSafeInteger(pagination["limit"]) ||
        !isSafeInteger(pagination["total"]) ||
        !isSafeInteger(pagination["totalPages"])
      )
        return invalidAdminResponse();
      let metrics: AdminOrderMetrics | undefined;
      if (response["metrics"] !== undefined && response["metrics"] !== null) {
        const rawMetrics = response["metrics"];
        if (
          !isRecord(rawMetrics) ||
          !isSafeInteger(rawMetrics["totalOrders"]) ||
          !isSafeInteger(rawMetrics["awaitingPayment"]) ||
          !isSafeInteger(rawMetrics["paidToFulfil"]) ||
          !isSafeInteger(rawMetrics["dispatched"]) ||
          !isSafeInteger(rawMetrics["completed"])
        )
          return invalidAdminResponse();
        metrics = {
          totalOrders: rawMetrics["totalOrders"],
          awaitingPayment: rawMetrics["awaitingPayment"],
          paidToFulfil: rawMetrics["paidToFulfil"],
          dispatched: rawMetrics["dispatched"],
          completed: rawMetrics["completed"],
        };
      }
      const orders = response["orders"].map((order): AdminOrderSummary => {
        if (
          !isRecord(order) ||
          typeof order["id"] !== "string" ||
          typeof order["orderNumber"] !== "string" ||
          typeof order["status"] !== "string" ||
          typeof order["fulfillmentStatus"] !== "string" ||
          !isSafeInteger(order["totalCents"]) ||
          order["currency"] !== "ZAR" ||
          typeof order["createdAt"] !== "string" ||
          !Array.isArray(order["items"])
        )
          return invalidAdminResponse();
        const fulfillmentMethod = order["fulfillmentMethod"] ?? "delivery";
        if (
          fulfillmentMethod !== "delivery" &&
          fulfillmentMethod !== "collection" &&
          fulfillmentMethod !== "pickup"
        )
          return invalidAdminResponse();
        let pickupPoint: AdminOrderSummary["pickupPoint"];
        if (order["pickupPoint"] !== undefined && order["pickupPoint"] !== null) {
          const raw = order["pickupPoint"];
          if (
            !isRecord(raw) ||
            typeof raw["id"] !== "string" ||
            raw["provider"] !== "tcg-locker" ||
            typeof raw["name"] !== "string"
          )
            return invalidAdminResponse();
          pickupPoint = {
            id: raw["id"],
            provider: "tcg-locker",
            name: raw["name"],
            ...(raw["type"] === "locker" || raw["type"] === "counter" || raw["type"] === "point"
              ? { type: raw["type"] }
              : {}),
            ...(typeof raw["address"] === "string" ? { address: raw["address"] } : {}),
          };
        }
        let collectionLocation: AdminOrderSummary["collectionLocation"];
        if (order["collectionLocation"] !== undefined && order["collectionLocation"] !== null) {
          if (
            !isRecord(order["collectionLocation"]) ||
            typeof order["collectionLocation"]["name"] !== "string" ||
            typeof order["collectionLocation"]["address"] !== "string" ||
            (order["collectionLocation"]["instructions"] !== undefined &&
              typeof order["collectionLocation"]["instructions"] !== "string") ||
            (order["collectionLocation"]["contactName"] !== undefined &&
              typeof order["collectionLocation"]["contactName"] !== "string") ||
            (order["collectionLocation"]["contactEmail"] !== undefined &&
              typeof order["collectionLocation"]["contactEmail"] !== "string") ||
            (order["collectionLocation"]["contactMobile"] !== undefined &&
              typeof order["collectionLocation"]["contactMobile"] !== "string")
          )
            return invalidAdminResponse();
          collectionLocation = {
            name: order["collectionLocation"]["name"],
            address: order["collectionLocation"]["address"],
            ...(typeof order["collectionLocation"]["instructions"] === "string"
              ? { instructions: order["collectionLocation"]["instructions"] }
              : {}),
            ...(typeof order["collectionLocation"]["contactName"] === "string"
              ? { contactName: order["collectionLocation"]["contactName"] }
              : {}),
            ...(typeof order["collectionLocation"]["contactEmail"] === "string"
              ? { contactEmail: order["collectionLocation"]["contactEmail"] }
              : {}),
            ...(typeof order["collectionLocation"]["contactMobile"] === "string"
              ? { contactMobile: order["collectionLocation"]["contactMobile"] }
              : {}),
          };
        }
        let shipmentBooking: AdminOrderSummary["shipmentBooking"] = null;
        if (order["shipmentBooking"] !== undefined && order["shipmentBooking"] !== null) {
          if (
            !isRecord(order["shipmentBooking"]) ||
            typeof order["shipmentBooking"]["status"] !== "string"
          )
            return invalidAdminResponse();
          shipmentBooking = {
            status: order["shipmentBooking"]["status"],
            attempts: isSafeInteger(order["shipmentBooking"]["attempts"])
              ? order["shipmentBooking"]["attempts"]
              : 0,
            ...(typeof order["shipmentBooking"]["providerShipmentId"] === "string"
              ? { providerShipmentId: order["shipmentBooking"]["providerShipmentId"] }
              : {}),
            ...(typeof order["shipmentBooking"]["trackingReference"] === "string"
              ? { trackingReference: order["shipmentBooking"]["trackingReference"] }
              : {}),
            ...(typeof order["shipmentBooking"]["lastErrorCode"] === "string"
              ? { lastErrorCode: order["shipmentBooking"]["lastErrorCode"] }
              : {}),
            ...(typeof order["shipmentBooking"]["bookedAt"] === "string"
              ? { bookedAt: order["shipmentBooking"]["bookedAt"] }
              : {}),
          };
        }
        let dispatchEmailStatus: AdminOrderSummary["dispatchEmailStatus"];
        if (
          order["dispatchEmailStatus"] !== undefined &&
          order["dispatchEmailStatus"] !== null
        ) {
          if (
            order["dispatchEmailStatus"] !== "not_sent" &&
            order["dispatchEmailStatus"] !== "sending" &&
            order["dispatchEmailStatus"] !== "sent" &&
            order["dispatchEmailStatus"] !== "failed"
          )
            return invalidAdminResponse();
          dispatchEmailStatus = order["dispatchEmailStatus"];
        }
        let shipmentTracking: AdminOrderSummary["shipmentTracking"];
        if (order["shipmentTracking"] !== undefined && order["shipmentTracking"] !== null) {
          const rawTracking = order["shipmentTracking"];
          if (
            !isRecord(rawTracking) ||
            (rawTracking["provider"] !== "manual" && rawTracking["provider"] !== "shiplogic")
          )
            return invalidAdminResponse();
          shipmentTracking = {
            provider: rawTracking["provider"],
            ...(typeof rawTracking["reference"] === "string"
              ? { reference: rawTracking["reference"] }
              : {}),
            ...(typeof rawTracking["trackingUrl"] === "string"
              ? { trackingUrl: rawTracking["trackingUrl"] }
              : {}),
            ...(typeof rawTracking["status"] === "string"
              ? { status: rawTracking["status"] }
              : {}),
            ...(typeof rawTracking["statusUpdatedAt"] === "string"
              ? { statusUpdatedAt: rawTracking["statusUpdatedAt"] }
              : {}),
            ...(typeof rawTracking["bookedAt"] === "string"
              ? { bookedAt: rawTracking["bookedAt"] }
              : {}),
            ...(typeof rawTracking["dispatchedAt"] === "string"
              ? { dispatchedAt: rawTracking["dispatchedAt"] }
              : {}),
            ...(typeof rawTracking["deliveredAt"] === "string"
              ? { deliveredAt: rawTracking["deliveredAt"] }
              : {}),
          };
        }
        const cancellation = parseAdminCancellation(order["cancellation"]);
        const deliveryAddress = parseAdminDeliveryAddress(order["deliveryAddress"]);
        return {
          id: order["id"],
          orderNumber: order["orderNumber"],
          ...(typeof order["isGuest"] === "boolean" ? { isGuest: order["isGuest"] } : {}),
          ...(typeof order["customerName"] === "string" ? { customerName: order["customerName"] } : {}),
          ...(typeof order["customerPhone"] === "string" ? { customerPhone: order["customerPhone"] } : {}),
          ...(typeof order["customerEmail"] === "string"
            ? { customerEmail: order["customerEmail"] }
            : {}),
          ...(isSafeInteger(order["subtotalCents"]) ? { subtotalCents: order["subtotalCents"] } : {}),
          items: parseAdminOrderItems(order["items"]),
          ...(deliveryAddress === undefined ? {} : { deliveryAddress }),
          ...(isRecord(order["shippingQuote"]) && isSafeInteger(order["shippingQuote"]["chargeCents"])
            ? { shippingQuote: { chargeCents: order["shippingQuote"]["chargeCents"] } }
            : {}),
          ...(typeof order["fulfillmentNotes"] === "string" ? { fulfillmentNotes: order["fulfillmentNotes"] } : {}),
          ...(typeof order["courierName"] === "string" ? { courierName: order["courierName"] } : {}),
          ...(typeof order["waybillNumber"] === "string" ? { waybillNumber: order["waybillNumber"] } : {}),
          ...(dispatchEmailStatus === undefined ? {} : { dispatchEmailStatus }),
          ...(typeof order["dispatchEmailSentAt"] === "string"
            ? { dispatchEmailSentAt: order["dispatchEmailSentAt"] }
            : {}),
          ...(shipmentTracking === undefined ? {} : { shipmentTracking }),
          status: order["status"],
          fulfillmentStatus: order["fulfillmentStatus"],
          fulfillmentMethod,
          ...(collectionLocation === undefined ? {} : { collectionLocation }),
          ...(pickupPoint === undefined ? {} : { pickupPoint }),
          totalCents: order["totalCents"],
          currency: "ZAR",
          createdAt: order["createdAt"],
          shipmentBooking,
          ...(typeof order["archivedAt"] === "string" ? { archivedAt: order["archivedAt"] } : {}),
          ...(typeof order["archivedBy"] === "string" ? { archivedBy: order["archivedBy"] } : {}),
          ...(cancellation === undefined ? {} : { cancellation }),
        };
      });
      return {
        orders,
        pagination: {
          page: pagination["page"],
          limit: pagination["limit"],
          total: pagination["total"],
          totalPages: pagination["totalPages"],
        },
        ...(metrics === undefined ? {} : { metrics }),
      };
    },
    async getOrder(orderId: string): Promise<AdminOrderDetail> {
      return parseAdminOrderDetail(
        await client.request<unknown>(`/admin/orders/${encodeURIComponent(orderId)}`),
      );
    },
    async cancelOrder(orderId: string, reason: string): Promise<void> {
      const response = await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/cancel`,
        { method: "POST", json: { reason } },
      );
      if (!isRecord(response) || !isRecord(response["order"]) || typeof response["replayed"] !== "boolean")
        return invalidAdminResponse();
    },
    async archiveOrder(orderId: string): Promise<void> {
      const response = await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/archive`,
        { method: "POST", json: {} },
      );
      if (!isRecord(response) || !isRecord(response["order"]) || typeof response["replayed"] !== "boolean")
        return invalidAdminResponse();
    },
    async restoreOrder(orderId: string): Promise<void> {
      const response = await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/restore`,
        { method: "POST", json: {} },
      );
      if (!isRecord(response) || !isRecord(response["order"]) || typeof response["replayed"] !== "boolean")
        return invalidAdminResponse();
    },
    async saveManualShipment(
      orderId: string,
      input: {
        courierName: string;
        waybillNumber: string;
        trackingUrl: string;
        dispatchDate: string;
        fulfillmentNotes?: string;
      },
    ): Promise<void> {
      await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/shipment/manual`,
        { method: "PUT", json: input },
      );
    },
    async getDispatchEmailPreview(orderId: string): Promise<AdminDispatchEmailPreview> {
      const response = await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/dispatch-email/preview`,
      );
      if (
        !isRecord(response) ||
        typeof response["to"] !== "string" ||
        typeof response["subject"] !== "string" ||
        typeof response["text"] !== "string" ||
        typeof response["html"] !== "string"
      )
        return invalidAdminResponse();
      return {
        to: response["to"],
        subject: response["subject"],
        text: response["text"],
        html: response["html"],
      };
    },
    async retryShipmentBooking(orderId: string): Promise<void> {
      await client.request<unknown>(`/admin/orders/${encodeURIComponent(orderId)}/shipment/retry`, {
        method: "POST",
        json: {},
      });
    },
    async cancelShipment(orderId: string): Promise<void> {
      await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/shipment/cancel`,
        { method: "POST", json: {} },
      );
    },
    async getShipmentWaybill(orderId: string): Promise<string> {
      const response = await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/shipment/waybill`,
      );
      if (!isRecord(response) || typeof response.url !== "string" || !isHttpsUrl(response.url))
        return invalidAdminResponse();
      return response.url;
    },
    async updateOrderFulfillment(
      orderId: string,
      fulfillmentStatus:
        | "processing"
        | "ready_for_dispatch"
        | "shipped"
        | "delivered"
        | "ready_for_collection"
        | "collected",
      details?: {
        courierName?: string;
        waybillNumber?: string;
        trackingUrl?: string;
        trackingReference?: string;
        fulfillmentNotes?: string;
      },
    ): Promise<void> {
      await client.request<unknown>(`/admin/orders/${encodeURIComponent(orderId)}/fulfillment`, {
        method: "PATCH",
        json: {
          fulfillmentStatus,
          ...(details?.courierName ? { courierName: details.courierName } : {}),
          ...(details?.waybillNumber ? { waybillNumber: details.waybillNumber } : {}),
          ...(details?.trackingUrl ? { trackingUrl: details.trackingUrl } : {}),
          ...(details?.trackingReference ? { trackingReference: details.trackingReference } : {}),
          ...(details?.fulfillmentNotes ? { fulfillmentNotes: details.fulfillmentNotes } : {}),
        },
      });
    },
    async createProduct(payload: Record<string, unknown>) {
      return parseAdminProduct(
        await client.request<unknown>("/admin/products", { method: "POST", json: payload }),
      );
    },
    async updateProduct(productId: string, payload: Record<string, unknown>) {
      return parseAdminProduct(
        await client.request<unknown>(`/admin/products/${encodeURIComponent(productId)}`, {
          method: "PATCH",
          json: payload,
        }),
      );
    },
    async sendDispatchEmail(
      orderId: string,
      payload: { resend?: boolean },
    ): Promise<{ sent: boolean }> {
      const response = await client.request<unknown>(
        `/admin/orders/${encodeURIComponent(orderId)}/dispatch-email`,
        { method: "POST", json: payload },
      );
      return isRecord(response) && typeof response["sent"] === "boolean"
        ? { sent: response["sent"] }
        : invalidAdminResponse();
    },
    async createCategory(payload: Record<string, unknown>) {
      const response = await client.request<unknown>("/admin/categories", {
        method: "POST",
        json: payload,
      });
      if (!isRecord(response) || !isRecord(response["category"])) return invalidAdminResponse();
      const category = parseCategories({ categories: [response["category"]] })[0];
      if (!category) return invalidAdminResponse();
      return category;
    },
    async updateCategory(categoryId: string, payload: Record<string, unknown>) {
      const response = await client.request<unknown>(
        `/admin/categories/${encodeURIComponent(categoryId)}`,
        { method: "PATCH", json: payload },
      );
      if (!isRecord(response) || !isRecord(response["category"])) return invalidAdminResponse();
      const category = parseCategories({ categories: [response["category"]] })[0];
      if (!category) return invalidAdminResponse();
      return category;
    },
    async adjustInventory(
      productId: string,
      payload: { quantityDelta: number; reason: string },
      idempotencyKey = crypto.randomUUID(),
    ) {
      return parseInventoryAdjustment(
        await client.request<unknown>(
          `/admin/products/${encodeURIComponent(productId)}/inventory-adjustments`,
          {
            method: "POST",
            headers: { "Idempotency-Key": idempotencyKey },
            json: payload,
          },
        ),
      );
    },
  };
}

let configuredAdminApi: ReturnType<typeof createAdminApi> | undefined;

function getConfiguredAdminApi() {
  configuredAdminApi ??= createAdminApi(createConfiguredApiClient());
  return configuredAdminApi;
}

export const adminApi = {
  getCategories: () => getConfiguredAdminApi().getCategories(),
  getProducts: (options: Parameters<ReturnType<typeof createAdminApi>["getProducts"]>[0]) =>
    getConfiguredAdminApi().getProducts(options),
  getProduct: (productId: string) => getConfiguredAdminApi().getProduct(productId),
  uploadProductImages: (files: File[]) => getConfiguredAdminApi().uploadProductImages(files),
  getInventory: (options: Parameters<ReturnType<typeof createAdminApi>["getInventory"]>[0]) =>
    getConfiguredAdminApi().getInventory(options),
  getInventoryAdjustments: (
    options?: Parameters<ReturnType<typeof createAdminApi>["getInventoryAdjustments"]>[0],
  ) => getConfiguredAdminApi().getInventoryAdjustments(options),
  getProductInventoryAdjustments: (
    productId: string,
    options?: Parameters<ReturnType<typeof createAdminApi>["getProductInventoryAdjustments"]>[1],
  ) => getConfiguredAdminApi().getProductInventoryAdjustments(productId, options),
  getAnalytics: (
    report: Parameters<ReturnType<typeof createAdminApi>["getAnalytics"]>[0],
    options?: Parameters<ReturnType<typeof createAdminApi>["getAnalytics"]>[1],
  ) => getConfiguredAdminApi().getAnalytics(report, options),
  getOrders: (...options: Parameters<ReturnType<typeof createAdminApi>["getOrders"]>) =>
    getConfiguredAdminApi().getOrders(...options),
  getOrder: (orderId: string) => getConfiguredAdminApi().getOrder(orderId),
  cancelOrder: (orderId: string, reason: string) =>
    getConfiguredAdminApi().cancelOrder(orderId, reason),
  archiveOrder: (orderId: string) => getConfiguredAdminApi().archiveOrder(orderId),
  restoreOrder: (orderId: string) => getConfiguredAdminApi().restoreOrder(orderId),
  saveManualShipment: (
    orderId: string,
    input: Parameters<ReturnType<typeof createAdminApi>["saveManualShipment"]>[1],
  ) => getConfiguredAdminApi().saveManualShipment(orderId, input),
  getDispatchEmailPreview: (orderId: string) =>
    getConfiguredAdminApi().getDispatchEmailPreview(orderId),
  retryShipmentBooking: (orderId: string) => getConfiguredAdminApi().retryShipmentBooking(orderId),
  cancelShipment: (orderId: string) => getConfiguredAdminApi().cancelShipment(orderId),
  getShipmentWaybill: (orderId: string) => getConfiguredAdminApi().getShipmentWaybill(orderId),
  updateOrderFulfillment: (
    orderId: string,
    fulfillmentStatus:
      | "processing"
      | "ready_for_dispatch"
      | "shipped"
      | "delivered"
      | "ready_for_collection"
      | "collected",
    details?: {
      courierName?: string;
      waybillNumber?: string;
      trackingUrl?: string;
      trackingReference?: string;
      fulfillmentNotes?: string;
    },
  ) => getConfiguredAdminApi().updateOrderFulfillment(orderId, fulfillmentStatus, details),
  sendDispatchEmail: (
    orderId: string,
    payload: Parameters<ReturnType<typeof createAdminApi>["sendDispatchEmail"]>[1],
  ) => getConfiguredAdminApi().sendDispatchEmail(orderId, payload),
  createProduct: (payload: Record<string, unknown>) =>
    getConfiguredAdminApi().createProduct(payload),
  updateProduct: (productId: string, payload: Record<string, unknown>) =>
    getConfiguredAdminApi().updateProduct(productId, payload),
  createCategory: (payload: Record<string, unknown>) =>
    getConfiguredAdminApi().createCategory(payload),
  updateCategory: (categoryId: string, payload: Record<string, unknown>) =>
    getConfiguredAdminApi().updateCategory(categoryId, payload),
  adjustInventory: (
    productId: string,
    payload: { quantityDelta: number; reason: string },
    idempotencyKey?: string,
  ) => getConfiguredAdminApi().adjustInventory(productId, payload, idempotencyKey),
};
