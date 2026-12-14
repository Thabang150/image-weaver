import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Leaf, Pause, Play } from "lucide-react";

import { CartAddButton } from "@/components/storefront/cart";
import {
  ProductPrice,
  ProductStockNotice,
} from "@/components/storefront/catalogue";
import {
  getSellingPriceCents,
  type PublicProductListing,
} from "@/lib/api/catalogue";
import {
  getPrimaryProductImageUrl,
  getResponsiveProductImage,
} from "@/lib/image-url";

import "./featured-products-carousel.css";

export function getAvailableFeaturedProducts(products: PublicProductListing[]) {
  return products
    .filter(
      (product) =>
        product.isAvailable === true &&
        typeof product.stockQuantity === "number" &&
        product.stockQuantity > 0 &&
        getSellingPriceCents(product) !== undefined,
    )
    .slice(0, 4);
}

export function FeaturedProductsCarousel({
  products,
  onSelectProduct,
  showAddToCart = false,
}: {
  products: PublicProductListing[];
  onSelectProduct: (slug: string) => void;
  showAddToCart?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const loopDistanceRef = useRef(0);
  const trackId = useId();
  const [shouldLoop, setShouldLoop] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [interactionPaused, setInteractionPaused] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => {
      setPrefersReducedMotion(motionQuery.matches);
      if (motionQuery.matches) setAutoScrollPaused(true);
    };

    updateMotionPreference();
    motionQuery.addEventListener("change", updateMotionPreference);
    return () => motionQuery.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const updateMeasurements = () => {
      const firstCard = track.querySelector<HTMLElement>("[data-featured-card-start='original']");
      const firstClone = track.querySelector<HTMLElement>("[data-featured-card-start='clone']");
      const sequenceWidth = firstCard && firstClone
        ? firstClone.offsetLeft - firstCard.offsetLeft
        : track.scrollWidth;
      const needsLoop = products.length > 1 && sequenceWidth > track.clientWidth + 1;
      loopDistanceRef.current = needsLoop ? sequenceWidth : 0;
      setShouldLoop(needsLoop);
    };
    updateMeasurements();

    const resizeObserver = typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(updateMeasurements);
    resizeObserver?.observe(track);
    window.addEventListener("resize", updateMeasurements);

    const intersectionObserver = typeof IntersectionObserver === "undefined"
      ? undefined
      : new IntersectionObserver(([entry]) => {
          setIsVisible(entry?.isIntersecting === true);
        });
    intersectionObserver?.observe(track);
    if (!intersectionObserver) setIsVisible(true);

    return () => {
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener("resize", updateMeasurements);
    };
  }, [products.length, shouldLoop]);

  useEffect(() => {
    const track = trackRef.current;
    if (
      !track ||
      !shouldLoop ||
      prefersReducedMotion ||
      autoScrollPaused ||
      interactionPaused ||
      !isVisible
    ) {
      return;
    }

    let animationFrame: number | undefined;
    let lastFrameTime = 0;
    const speed = 28;

    const animate = (timestamp: number) => {
      if (document.hidden) {
        animationFrame = undefined;
        lastFrameTime = 0;
        return;
      }

      const delta = lastFrameTime === 0
        ? 0
        : Math.min((timestamp - lastFrameTime) / 1000, 0.05);
      lastFrameTime = timestamp;

      const loopDistance = loopDistanceRef.current;
      if (loopDistance > 0) {
        track.scrollLeft = (track.scrollLeft + speed * delta) % loopDistance;
      }
      animationFrame = requestAnimationFrame(animate);
    };

    const startAnimation = () => {
      if (animationFrame === undefined && !document.hidden) {
        animationFrame = requestAnimationFrame(animate);
      }
    };
    const stopAnimation = () => {
      if (animationFrame !== undefined) {
        cancelAnimationFrame(animationFrame);
        animationFrame = undefined;
      }
      lastFrameTime = 0;
    };
    const onVisibilityChange = () => {
      if (document.hidden) stopAnimation();
      else startAnimation();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    startAnimation();
    return () => {
      stopAnimation();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    autoScrollPaused,
    interactionPaused,
    isVisible,
    prefersReducedMotion,
    shouldLoop,
  ]);

  return (
    <div className="hw-featured-carousel">
      {shouldLoop && !prefersReducedMotion ? (
        <button
          className="hw-featured-carousel-toggle"
          type="button"
          aria-label={`${autoScrollPaused ? "Resume" : "Pause"} featured product auto-scroll`}
          aria-controls={trackId}
          aria-pressed={!autoScrollPaused}
          onClick={() => setAutoScrollPaused((paused) => !paused)}
        >
          {autoScrollPaused
            ? <Play aria-hidden="true" size={14} />
            : <Pause aria-hidden="true" size={14} />}
          <span>{autoScrollPaused ? "Resume" : "Pause"}</span>
        </button>
      ) : null}
      <div
        ref={trackRef}
        id={trackId}
        className="hw-featured-carousel-track"
        role="region"
        aria-label="Featured products"
        tabIndex={0}
        data-product-count={products.length}
        onMouseEnter={() => setInteractionPaused(true)}
        onMouseLeave={() => setInteractionPaused(false)}
        onFocusCapture={() => setInteractionPaused(true)}
        onBlurCapture={(event) => {
          const nextTarget = event.relatedTarget;
          if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
          setInteractionPaused(false);
        }}
        onTouchStart={() => setAutoScrollPaused(true)}
      >
        {products.map((product, index) => (
          <FeaturedProductCard
            key={product.id}
            product={product}
            onSelectProduct={onSelectProduct}
            showAddToCart={showAddToCart}
            isClone={false}
            cardStart={index === 0 ? "original" : undefined}
          />
        ))}
        {shouldLoop
          ? products.map((product, index) => (
              <FeaturedProductCard
                key={`clone-${product.id}`}
                product={product}
                onSelectProduct={onSelectProduct}
                showAddToCart={showAddToCart}
                isClone
                cardStart={index === 0 ? "clone" : undefined}
              />
            ))
          : null}
      </div>
    </div>
  );
}

function FeaturedProductCard({
  product,
  onSelectProduct,
  showAddToCart,
  isClone,
  cardStart,
}: {
  product: PublicProductListing;
  onSelectProduct: (slug: string) => void;
  showAddToCart: boolean;
  isClone: boolean;
  cardStart?: "original" | "clone";
}) {
  const sellingPriceCents = getSellingPriceCents(product);

  return (
    <article
      className="hw-featured-product-card"
      aria-hidden={isClone || undefined}
      inert={isClone || undefined}
      data-featured-card-start={cardStart}
    >
      <button
        className="hw-featured-product-image"
        type="button"
        onClick={() => onSelectProduct(product.slug)}
        aria-label={`View ${product.name}`}
        tabIndex={isClone ? -1 : undefined}
      >
        <FeaturedProductImage product={product} />
      </button>
      <div className="hw-featured-product-content">
        <p className="hw-featured-product-category">{product.category.name}</p>
        <button
          className="hw-featured-product-name"
          type="button"
          onClick={() => onSelectProduct(product.slug)}
          tabIndex={isClone ? -1 : undefined}
        >
          {product.name}
        </button>
        {product.shortDescription.trim() ? (
          <p className="hw-featured-product-description">{product.shortDescription}</p>
        ) : null}
        <ProductStockNotice product={product} />
        <ProductPrice product={product} className="hw-featured-product-price" />
        <div className="hw-featured-product-actions">
          <button
            type="button"
            onClick={() => onSelectProduct(product.slug)}
            tabIndex={isClone ? -1 : undefined}
          >
            View product <ArrowRight aria-hidden="true" size={15} />
          </button>
          {showAddToCart ? (
            <CartAddButton
              product={{
                id: product.id,
                name: product.name,
                slug: product.slug,
                ...(sellingPriceCents === undefined
                  ? {}
                  : { priceCents: sellingPriceCents }),
                ...(product.stockQuantity === undefined
                  ? {}
                  : { stockQuantity: product.stockQuantity }),
                isAvailable: product.isAvailable,
              }}
              quantity={1}
              disabled={sellingPriceCents === undefined}
            >
              Add to cart
            </CartAddButton>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function FeaturedProductImage({ product }: { product: PublicProductListing }) {
  const [failed, setFailed] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const image = getPrimaryProductImageUrl(product.primaryImageReference);
  const responsiveImage = image
    ? getResponsiveProductImage(image, [320, 480, 640], { aspectRatio: 1.28 })
    : undefined;

  if (!image || failed) {
    return (
      <span className="hw-featured-product-image-fallback" role="img" aria-label={`${product.name} image unavailable`}>
        <Leaf aria-hidden="true" size={24} />
        <span>Image unavailable</span>
      </span>
    );
  }

  return (
    <img
      src={useOriginal ? image : responsiveImage?.src ?? image}
      srcSet={useOriginal ? undefined : responsiveImage?.srcSet}
      sizes="(max-width: 760px) 84vw, 360px"
      alt={product.name}
      width={480}
      height={375}
      loading="lazy"
      onError={() => {
        if (!useOriginal && responsiveImage) {
          setUseOriginal(true);
          return;
        }
        setFailed(true);
      }}
    />
  );
}
