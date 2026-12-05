function normalizeAllowedHost(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const candidate = trimmed.toLowerCase().replace(/^https?:\/\//, "");
  const hostname = candidate.split("/")[0].split(":")[0];
  const normalized = hostname.replace(/^\.+/, "").replace(/\.+$/, "");

  if (!normalized || !/^[a-z0-9.-]+$/.test(normalized)) {
    return null;
  }

  return normalized;
}

function getAllowedHosts() {
  const configuredHosts = (import.meta.env.VITE_PRODUCT_IMAGE_ALLOWED_HOSTS ?? "")
    .split(",")
    .map(normalizeAllowedHost)
    .filter((host): host is string => host !== null);
  return new Set(["res.cloudinary.com", ...configuredHosts]);
}

export function isAllowedProductImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      getAllowedHosts().has(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export function getAllowedProductImageUrls(values: readonly string[]): string[] {
  return values.filter(isAllowedProductImageUrl);
}

export function getPrimaryProductImageUrl(
  primaryImageReference: string | null | undefined,
  imageReferences: readonly string[] = [],
): string | undefined {
  const allowedImages = getAllowedProductImageUrls(imageReferences);
  if (
    primaryImageReference &&
    isAllowedProductImageUrl(primaryImageReference) &&
    (imageReferences.length === 0 || imageReferences.includes(primaryImageReference))
  ) {
    return primaryImageReference;
  }
  return allowedImages[0];
}

export interface ResponsiveProductImage {
  src: string;
  srcSet: string;
}

export function getResponsiveProductImage(
  value: string,
  widths: readonly number[],
  options: { crop?: "fill" | "limit"; aspectRatio?: number } = {},
): ResponsiveProductImage | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }

  const uploadPath = "/image/upload/";
  const uploadIndex = url.pathname.indexOf(uploadPath);
  if (
    url.protocol !== "https:" ||
    url.hostname.toLowerCase() !== "res.cloudinary.com" ||
    url.port ||
    url.username ||
    url.password ||
    uploadIndex < 0 ||
    url.pathname.slice(uploadIndex + uploadPath.length).split("/").some((part) => part.startsWith("s--"))
  ) {
    return undefined;
  }

  const validWidths = [...new Set(widths)].filter(
    (width) => Number.isSafeInteger(width) && width > 0,
  ).sort((left, right) => left - right);
  if (validWidths.length === 0) return undefined;

  const crop = options.crop ?? "fill";
  const aspectRatio = options.aspectRatio ?? 1;
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) return undefined;

  const transform = (width: number) => {
    const height = Math.round(width * aspectRatio);
    const transformations = [
      "f_auto",
      "q_auto",
      `c_${crop}`,
      ...(crop === "fill" ? ["g_auto"] : []),
      `w_${width}`,
      ...(crop === "fill" ? [`h_${height}`] : []),
    ].join(",");
    const transformed = new URL(url);
    transformed.pathname = `${url.pathname.slice(0, uploadIndex + uploadPath.length)}${transformations}/${url.pathname.slice(uploadIndex + uploadPath.length)}`;
    return transformed.toString();
  };

  const src = transform(validWidths[0]!);
  return {
    src,
    srcSet: validWidths.map((width) => `${transform(width)} ${width}w`).join(", "),
  };
}
