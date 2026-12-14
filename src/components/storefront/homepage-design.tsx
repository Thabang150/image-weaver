import { useEffect, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Headphones,
  Leaf,
  Pause,
  Phone,
  Play,
  ShoppingBag,
  X,
} from "lucide-react";

import { CartAddButton } from "@/components/storefront/cart";
import {
  ProductPrice,
  ProductStockNotice,
} from "@/components/storefront/catalogue";
import {
  getSellingPriceCents,
  type PublicCategory,
  type PublicProductListing,
} from "@/lib/api/catalogue";
import {
  getPrimaryProductImageUrl,
  getResponsiveProductImage,
} from "@/lib/image-url";

const CONSULTATION_PHONE = "tel:0611478485";
const SUPPORT_PHONE = "tel:0796871118";
const SUPPORT_EMAIL = "mailto:info@healtywayssa.co.za";

export interface HomepageDesignProps {
  categories: PublicCategory[];
  categoriesLoading: boolean;
  categoriesError: boolean;
  onRetryCategories: () => void;
  products: PublicProductListing[];
  productsLoading: boolean;
  productsError: boolean;
  onRetryProducts: () => void;
  onNavigate: (view: "shop" | "about" | "contact") => void;
  onSelectProduct: (slug: string) => void;
}

export function HomepageDesign(props: HomepageDesignProps) {
  return (
    <div className="hw-homepage">
      <a className="hw-skip-link" href="#main-content">
        Skip to content
      </a>
      <main id="main-content">
        <HeroSection onNavigate={props.onNavigate} />
        <PathSelector onNavigate={props.onNavigate} />
        <ProductDiscovery
          categories={props.categories}
          categoriesLoading={props.categoriesLoading}
          categoriesError={props.categoriesError}
          onRetryCategories={props.onRetryCategories}
          products={props.products}
          productsLoading={props.productsLoading}
          productsError={props.productsError}
          onRetryProducts={props.onRetryProducts}
          onNavigate={props.onNavigate}
          onSelectProduct={props.onSelectProduct}
        />
        <TrustSection onNavigate={props.onNavigate} />
        <ConsultationSection />
        <InformationSection onNavigate={props.onNavigate} />
        <FinalCTA onNavigate={props.onNavigate} />
      </main>
      <FloatingHelp />
    </div>
  );
}

function HeroSection({
  onNavigate,
}: {
  onNavigate: HomepageDesignProps["onNavigate"];
}) {
  return (
    <section className="hw-hero hw-container" aria-labelledby="hw-hero-title">
      <div className="hw-hero-copy">
        <p className="hw-eyebrow">
          <span className="hw-eyebrow-dot" aria-hidden="true" />
          Natural wellness, made personal
        </p>
        <h1 id="hw-hero-title">
          Find your way to <span>feeling well.</span>
        </h1>
        <p className="hw-hero-description">
          Explore natural wellness products or talk with someone who can help you
          choose with confidence. We’ve been here for 20 years.
        </p>
        <div className="hw-hero-actions">
          <a className="hw-button hw-button-primary hw-consultation-cta" href={CONSULTATION_PHONE}>
            Speak to a Consultant
            <ArrowUpRight aria-hidden="true" size={18} />
          </a>
          <button
            className="hw-button hw-button-outline"
            type="button"
            onClick={() => onNavigate("shop")}
          >
            Explore Products
            <ArrowDownRight aria-hidden="true" size={17} />
          </button>
        </div>
        <div className="hw-hero-proof">
          <span className="hw-proof-icon" aria-hidden="true">
            <Check size={16} />
          </span>
          <span>
            <strong>20 years</strong> of experience in natural wellness
          </span>
        </div>
      </div>

      <div className="hw-hero-visual">
        <img
          className="hw-hero-image"
          src="/images/wellness-home-hero.jpg"
          alt="A sunlit botanical still life with an amber wellness bottle and natural stone"
          width={1920}
          height={1080}
          fetchPriority="high"
        />
        <AmbientHeroCanvas />
        <div className="hw-image-note">
          <span className="hw-image-note-icon" aria-hidden="true">
            <Leaf size={18} />
          </span>
          <span>
            <strong>A thoughtful start</strong>
            <small>Guidance that begins with you</small>
          </span>
        </div>
        <span className="hw-visual-caption">Healthy Ways SA · Est. 2006</span>
      </div>
    </section>
  );
}

interface AmbientOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  phase: number;
  color: readonly [number, number, number];
}

const AMBIENT_ORB_COLORS: ReadonlyArray<readonly [number, number, number]> = [
  [146, 182, 96],
  [198, 218, 101],
  [226, 190, 126],
  [248, 239, 204],
];

function AmbientHeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    let isVisible = false;
    let animationFrame: number | undefined;
    let lastFrameTime = 0;
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let orbs: AmbientOrb[] = [];

    const makeOrbs = (): AmbientOrb[] => {
      const count = width < 500 ? 8 : 11;
      return Array.from({ length: count }, () => {
        const radius = 12 + Math.random() * 10;
        let x = radius;
        let y = radius;
        for (let attempt = 0; attempt < 18; attempt += 1) {
          x = radius + Math.random() * Math.max(0, width - radius * 2);
          y = radius + Math.random() * Math.max(0, height - radius * 2);
          const spaced = orbs.every((orb) => {
            const dx = x - orb.x;
            const dy = y - orb.y;
            const minimumDistance = radius + orb.radius + 10;
            return dx * dx + dy * dy >= minimumDistance * minimumDistance;
          });
          if (spaced) break;
        }
        const angle = Math.random() * Math.PI * 2;
        const speed = 5 + Math.random() * 8;
        return {
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius,
          opacity: 0.54 + Math.random() * 0.16,
          phase: Math.random() * Math.PI * 2,
          color: AMBIENT_ORB_COLORS[
            Math.floor(Math.random() * AMBIENT_ORB_COLORS.length)
          ]!,
        };
      });
    };

    const clearCanvas = () => {
      context.clearRect(0, 0, width, height);
    };

    const resizeCanvas = () => {
      const bounds = canvas.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;

      const previousWidth = width;
      const previousHeight = height;
      width = bounds.width;
      height = bounds.height;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      if (orbs.length === 0 || previousWidth === 0 || previousHeight === 0) {
        orbs = makeOrbs();
      } else {
        const scaleX = width / previousWidth;
        const scaleY = height / previousHeight;
        for (const orb of orbs) {
          orb.x *= scaleX;
          orb.y *= scaleY;
          orb.x = Math.max(orb.radius, Math.min(width - orb.radius, orb.x));
          orb.y = Math.max(orb.radius, Math.min(height - orb.radius, orb.y));
        }
      }
      clearCanvas();
      startAnimation();
    };

    const drawOrb = (orb: AmbientOrb, timestamp: number) => {
      const [red, green, blue] = orb.color;
      const breathe = 0.94 + Math.sin(timestamp * 0.00045 + orb.phase) * 0.06;
      const alpha = orb.opacity * breathe;
      const haloRadius = orb.radius * 3.1;
      const gradient = context.createRadialGradient(
        orb.x,
        orb.y,
        0,
        orb.x,
        orb.y,
        haloRadius,
      );
      gradient.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${alpha * 0.72})`);
      gradient.addColorStop(0.35, `rgba(${red}, ${green}, ${blue}, ${alpha * 0.4})`);
      gradient.addColorStop(0.72, `rgba(${red}, ${green}, ${blue}, ${alpha * 0.12})`);
      gradient.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(orb.x, orb.y, haloRadius, 0, Math.PI * 2);
      context.fill();

      const core = context.createRadialGradient(
        orb.x - orb.radius * 0.22,
        orb.y - orb.radius * 0.22,
        0,
        orb.x,
        orb.y,
        orb.radius,
      );
      core.addColorStop(0, `rgba(255, 250, 224, ${alpha * 0.62})`);
      core.addColorStop(0.58, `rgba(${red}, ${green}, ${blue}, ${alpha * 0.42})`);
      core.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
      context.fillStyle = core;
      context.beginPath();
      context.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      context.fill();
    };

    const animate = (timestamp: number) => {
      if (!isVisible || reducedMotion || document.hidden) {
        animationFrame = undefined;
        return;
      }

      const delta = lastFrameTime === 0
        ? 0
        : Math.min((timestamp - lastFrameTime) / 1000, 0.05);
      lastFrameTime = timestamp;
      clearCanvas();

      for (const orb of orbs) {
        orb.x += orb.vx * delta;
        orb.y += orb.vy * delta;
        if (orb.x < orb.radius || orb.x > width - orb.radius) {
          orb.x = Math.max(orb.radius, Math.min(width - orb.radius, orb.x));
          orb.vx *= -1;
        }
        if (orb.y < orb.radius || orb.y > height - orb.radius) {
          orb.y = Math.max(orb.radius, Math.min(height - orb.radius, orb.y));
          orb.vy *= -1;
        }
      }

      for (let first = 0; first < orbs.length; first += 1) {
        const orb = orbs[first]!;
        for (let second = first + 1; second < orbs.length; second += 1) {
          const other = orbs[second]!;
          const dx = other.x - orb.x;
          const dy = other.y - orb.y;
          const minimumDistance = orb.radius + other.radius;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared >= minimumDistance * minimumDistance) continue;

          const distance = Math.sqrt(distanceSquared) || 0.001;
          const normalX = dx / distance;
          const normalY = dy / distance;
          const overlap = (minimumDistance - distance) / 2;
          orb.x -= normalX * overlap;
          orb.y -= normalY * overlap;
          other.x += normalX * overlap;
          other.y += normalY * overlap;

          const closingSpeed =
            (orb.vx - other.vx) * normalX +
            (orb.vy - other.vy) * normalY;
          if (closingSpeed > 0) {
            orb.vx -= closingSpeed * normalX;
            orb.vy -= closingSpeed * normalY;
            other.vx += closingSpeed * normalX;
            other.vy += closingSpeed * normalY;
          }
        }
      }

      for (const orb of orbs) drawOrb(orb, timestamp);
      animationFrame = requestAnimationFrame(animate);
    };

    function startAnimation() {
      if (
        animationFrame === undefined &&
        isVisible &&
        !reducedMotion &&
        !document.hidden
      ) {
        lastFrameTime = 0;
        animationFrame = requestAnimationFrame(animate);
      }
    }

    const stopAnimation = () => {
      if (animationFrame !== undefined) {
        cancelAnimationFrame(animationFrame);
        animationFrame = undefined;
      }
      lastFrameTime = 0;
    };

    const onMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        stopAnimation();
        clearCanvas();
      } else {
        startAnimation();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopAnimation();
      else startAnimation();
    };

    resizeCanvas();
    const resizeObserver = typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(resizeCanvas);
    resizeObserver?.observe(canvas);

    const intersectionObserver = typeof IntersectionObserver === "undefined"
      ? undefined
      : new IntersectionObserver(([entry]) => {
          isVisible = entry?.isIntersecting === true;
          if (isVisible) startAnimation();
          else stopAnimation();
        });
    intersectionObserver?.observe(canvas);
    if (!intersectionObserver) isVisible = true;

    window.addEventListener("resize", resizeCanvas);
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery.addEventListener("change", onMotionChange);
    startAnimation();

    return () => {
      stopAnimation();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener("resize", resizeCanvas);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="hw-ambient-canvas" aria-hidden="true" />;
}

function PathSelector({
  onNavigate,
}: {
  onNavigate: HomepageDesignProps["onNavigate"];
}) {
  return (
    <section className="hw-path-section" aria-labelledby="hw-path-title">
      <div className="hw-container">
        <div className="hw-section-heading hw-path-heading">
          <div>
            <p className="hw-eyebrow">A simple place to begin</p>
            <h2 id="hw-path-title">How can we help?</h2>
          </div>
          <p>Choose the next step that feels right for you.</p>
        </div>
        <div className="hw-path-grid">
          <article className="hw-path-card hw-path-card-guidance">
            <div className="hw-path-icon" aria-hidden="true">
              <Headphones size={22} />
            </div>
            <div className="hw-path-card-copy">
              <h3>I Need Guidance</h3>
              <p>
                Not sure what you need? Get product advice and personal wellness
                guidance from our team.
              </p>
              <a className="hw-text-link hw-consultation-cta" href={CONSULTATION_PHONE}>
                Speak to a Consultant <ArrowUpRight aria-hidden="true" size={17} />
              </a>
            </div>
          </article>
          <article className="hw-path-card hw-path-card-shop">
            <div className="hw-path-icon hw-path-icon-lime" aria-hidden="true">
              <ShoppingBag size={21} />
            </div>
            <div className="hw-path-card-copy">
              <h3>I Know What I’m Looking For</h3>
              <p>
                Ready to browse? Explore the Healthy Ways SA product catalogue
                and find what you came for.
              </p>
              <button
                className="hw-text-link"
                type="button"
                onClick={() => onNavigate("shop")}
              >
                Explore Products <ArrowRight aria-hidden="true" size={17} />
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

function ProductDiscovery({
  categories,
  categoriesLoading,
  categoriesError,
  onRetryCategories,
  products,
  productsLoading,
  productsError,
  onRetryProducts,
  onNavigate,
  onSelectProduct,
}: HomepageDesignProps) {
  return (
    <section className="hw-discovery-section" id="discover" aria-labelledby="hw-discovery-title">
      <div className="hw-container">
        <div className="hw-category-intro">
          <div>
            <p className="hw-eyebrow">Discover the catalogue</p>
            <h2 id="hw-discovery-title">A little help finding your way.</h2>
            <p className="hw-section-copy">
              Start with a category that fits what you’re looking for.
            </p>
          </div>
          {categoriesLoading ? (
            <p className="hw-category-empty" role="status" aria-busy="true">
              Loading catalogue categories…
            </p>
          ) : categoriesError ? (
            <div className="hw-category-error" role="alert">
              <p>Categories could not be loaded.</p>
              <button type="button" onClick={onRetryCategories}>Try again</button>
            </div>
          ) : categories.length > 0 ? (
            <ul className="hw-category-list" aria-label="Product categories">
              {categories.map((category) => (
                <li className="hw-category-chip" key={category.id}>
                  {category.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="hw-category-empty" role="status">
              No catalogue categories are available right now.
            </p>
          )}
        </div>

        <div className="hw-featured-products" id="products">
          <div className="hw-featured-heading">
            <div>
              <p className="hw-eyebrow">Selected for you</p>
              <h2>Featured products</h2>
            </div>
            <button
              className="hw-text-link"
              type="button"
              onClick={() => onNavigate("shop")}
            >
              View all products <ArrowRight aria-hidden="true" size={17} />
            </button>
          </div>

          {productsLoading ? (
            <div className="hw-product-grid" role="status" aria-busy="true" aria-label="Loading featured products">
              {Array.from({ length: 4 }, (_, index) => (
                <div className="hw-product-skeleton" key={index} />
              ))}
            </div>
          ) : productsError ? (
            <div className="hw-products-error" role="alert">
              <p>The collection could not be loaded just now.</p>
              <button type="button" onClick={onRetryProducts}>Try again</button>
            </div>
          ) : products.length > 0 ? (
            <FeaturedProductCarousel
              products={products}
              onSelectProduct={onSelectProduct}
            />
          ) : (
            <div className="hw-catalogue-empty" role="status">
              <div className="hw-empty-illustration" aria-hidden="true">
                <Leaf size={25} />
              </div>
              <div>
                <h3>No featured products are available right now</h3>
                <p>
                  Please check back soon, or speak with a consultant for product
                  guidance.
                </p>
              </div>
              <a className="hw-button hw-button-dark hw-consultation-cta" href={CONSULTATION_PHONE}>
                Ask for product advice <ArrowUpRight aria-hidden="true" size={17} />
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function FeaturedProductCarousel({
  products,
  onSelectProduct,
}: {
  products: PublicProductListing[];
  onSelectProduct: (slug: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState(false);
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

    const updateScrollability = () => {
      setCanScroll(track.scrollWidth > track.clientWidth + 1);
    };
    updateScrollability();

    const resizeObserver = typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(updateScrollability);
    resizeObserver?.observe(track);
    window.addEventListener("resize", updateScrollability);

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
      window.removeEventListener("resize", updateScrollability);
    };
  }, [products.length]);

  useEffect(() => {
    if (
      !canScroll ||
      prefersReducedMotion ||
      autoScrollPaused ||
      interactionPaused ||
      !isVisible ||
      products.length < 2
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      const track = trackRef.current;
      const firstCard = track?.querySelector<HTMLElement>(".hw-product-card");
      if (!track || !firstCard || document.hidden) return;

      const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
      const step = firstCard.getBoundingClientRect().width + gap;
      const maxScroll = track.scrollWidth - track.clientWidth;
      if (maxScroll <= 1) return;

      const nextScroll = track.scrollLeft + step;
      let target = nextScroll;
      if (nextScroll >= maxScroll - 2) {
        target = track.scrollLeft >= maxScroll - 2 ? 0 : maxScroll;
      }
      track.scrollTo({ left: target, behavior: "smooth" });
    }, 4500);

    return () => window.clearInterval(interval);
  }, [
    autoScrollPaused,
    canScroll,
    interactionPaused,
    isVisible,
    prefersReducedMotion,
    products.length,
  ]);

  return (
    <div className="hw-featured-carousel">
      {canScroll && !prefersReducedMotion ? (
        <button
          className="hw-carousel-toggle"
          type="button"
          aria-label={`${autoScrollPaused ? "Resume" : "Pause"} featured product auto-scroll`}
          aria-controls="hw-featured-product-track"
          aria-pressed={!autoScrollPaused}
          onClick={() => setAutoScrollPaused((paused) => !paused)}
        >
          {autoScrollPaused
            ? <Play aria-hidden="true" size={15} />
            : <Pause aria-hidden="true" size={15} />}
          <span>{autoScrollPaused ? "Resume" : "Pause"}</span>
        </button>
      ) : null}
      <div
        ref={trackRef}
        id="hw-featured-product-track"
        className="hw-product-track"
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
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onSelectProduct={onSelectProduct}
          />
        ))}
      </div>
    </div>
  );
}

function ProductCard({
  product,
  onSelectProduct,
}: {
  product: PublicProductListing;
  onSelectProduct: (slug: string) => void;
}) {
  const sellingPriceCents = getSellingPriceCents(product);

  return (
    <article className="hw-product-card">
      <button
        className="hw-product-image-wrap"
        type="button"
        onClick={() => onSelectProduct(product.slug)}
        aria-label={`View ${product.name}`}
      >
        <ProductImage product={product} />
      </button>
      <div className="hw-product-content">
        <p className="hw-product-category">{product.category.name}</p>
        <button
          className="hw-product-name"
          type="button"
          onClick={() => onSelectProduct(product.slug)}
        >
          {product.name}
        </button>
        <p className="hw-product-description">{product.shortDescription}</p>
        <ProductStockNotice product={product} />
        <ProductPrice product={product} className="hw-product-price" />
        <div className="hw-product-actions">
          <button
            type="button"
            onClick={() => onSelectProduct(product.slug)}
          >
            View product
          </button>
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
        </div>
      </div>
    </article>
  );
}

function ProductImage({ product }: { product: PublicProductListing }) {
  const [failed, setFailed] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const image = getPrimaryProductImageUrl(product.primaryImageReference);
  const responsiveImage = image
    ? getResponsiveProductImage(image, [320, 480, 640], { aspectRatio: 1.18 })
    : undefined;

  if (!image || failed) {
    return (
      <span className="hw-product-image-fallback" role="img" aria-label={`${product.name} image unavailable`}>
        Image unavailable
      </span>
    );
  }

  return (
    <img
      src={useOriginal ? image : responsiveImage?.src ?? image}
      srcSet={useOriginal ? undefined : responsiveImage?.srcSet}
      sizes="(max-width: 760px) calc(100vw - 48px), 280px"
      alt={product.name}
      width={480}
      height={406}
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

function TrustSection({
  onNavigate,
}: {
  onNavigate: HomepageDesignProps["onNavigate"];
}) {
  return (
    <section className="hw-trust-section" id="story" aria-labelledby="hw-trust-title">
      <div className="hw-container hw-trust-layout">
        <div className="hw-trust-intro">
          <p className="hw-eyebrow">Rooted in experience</p>
          <h2 id="hw-trust-title">
            A familiar name.<br />
            <span>Here for 20 years.</span>
          </h2>
          <p>
            For two decades, Healthy Ways SA has been part of people’s search
            for a more natural approach to everyday wellness. We believe good
            guidance begins by listening.
          </p>
          <button
            className="hw-text-link"
            type="button"
            onClick={() => onNavigate("about")}
          >
            Get to know us <ArrowUpRight aria-hidden="true" size={17} />
          </button>
        </div>
        <div className="hw-trust-stat" aria-label="20 years of experience">
          <span className="hw-stat-number">20</span>
          <span className="hw-stat-rule" />
          <span className="hw-stat-label">years of experience</span>
          <p>Thoughtful wellness guidance, one conversation at a time.</p>
          <span className="hw-stat-stamp" aria-hidden="true">
            <Leaf size={22} />
          </span>
        </div>
      </div>
    </section>
  );
}

function ConsultationSection() {
  const steps = [
    { number: "01", title: "Get in touch", copy: "Call our team when it suits you." },
    { number: "02", title: "Tell us what you need", copy: "Share what you’re looking for." },
    { number: "03", title: "Get personal help", copy: "Receive guidance from a consultant." },
  ];

  return (
    <section className="hw-consult-section" aria-labelledby="hw-consult-title">
      <div className="hw-container">
        <div className="hw-section-heading hw-consult-heading">
          <div>
            <p className="hw-eyebrow">Personal support, made simple</p>
            <h2 id="hw-consult-title">A conversation can be a good first step.</h2>
          </div>
          <a className="hw-button hw-button-primary hw-consultation-cta" href={CONSULTATION_PHONE}>
            Speak to a Consultant <ArrowUpRight aria-hidden="true" size={18} />
          </a>
        </div>
        <ol className="hw-consult-steps">
          {steps.map((step) => (
            <li key={step.number}>
              <span className="hw-step-number">{step.number}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function InformationSection({
  onNavigate,
}: {
  onNavigate: HomepageDesignProps["onNavigate"];
}) {
  return (
    <section className="hw-info-section" id="contact" aria-labelledby="hw-info-title">
      <div className="hw-container hw-info-layout">
        <div className="hw-info-intro">
          <p className="hw-eyebrow">Good to know</p>
          <h2 id="hw-info-title">Here when you need us.</h2>
          <p>Whether you’re choosing a product or need a hand with an order.</p>
          <button
            className="hw-text-link"
            type="button"
            onClick={() => onNavigate("contact")}
          >
            Contact our team <ArrowRight aria-hidden="true" size={17} />
          </button>
        </div>
        <div className="hw-info-items">
          <div className="hw-info-item">
            <span className="hw-info-number">01</span>
            <div>
              <h3>Not sure what to choose?</h3>
              <p>Call for personal product advice and wellness guidance.</p>
            </div>
            <a className="hw-consultation-cta" href={CONSULTATION_PHONE} aria-label="Call a consultant">
              <ArrowUpRight aria-hidden="true" size={18} />
            </a>
          </div>
          <div className="hw-info-item">
            <span className="hw-info-number">02</span>
            <div>
              <h3>Need customer support?</h3>
              <p>For order or website help, call or email our support team.</p>
              <div className="hw-support-links">
                <a href={SUPPORT_PHONE}>079 687 1118</a>
                <a href={SUPPORT_EMAIL}>info@healtywayssa.co.za</a>
              </div>
            </div>
            <a href={SUPPORT_EMAIL} aria-label="Email customer support">
              <ArrowUpRight aria-hidden="true" size={18} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCTA({
  onNavigate,
}: {
  onNavigate: HomepageDesignProps["onNavigate"];
}) {
  return (
    <section className="hw-final-section" aria-labelledby="hw-final-title">
      <div className="hw-container">
        <div className="hw-final-card">
          <div className="hw-final-copy">
            <p className="hw-eyebrow hw-eyebrow-light">Your next step starts here</p>
            <h2 id="hw-final-title">Let’s find a way forward, together.</h2>
            <p>Talk to a consultant for friendly, personal wellness guidance.</p>
            <div className="hw-final-actions">
              <a className="hw-button hw-button-lime hw-consultation-cta" href={CONSULTATION_PHONE}>
                <Phone aria-hidden="true" size={17} />
                Speak to a Consultant
              </a>
              <button
                className="hw-final-shop-link"
                type="button"
                onClick={() => onNavigate("shop")}
              >
                Explore Products <ArrowRight aria-hidden="true" size={17} />
              </button>
            </div>
          </div>
          <div className="hw-final-number">
            <span>Call us directly</span>
            <a className="hw-consultation-cta" href={CONSULTATION_PHONE}>061 147 8485</a>
            <span className="hw-final-number-line" aria-hidden="true" />
            <Leaf className="hw-final-leaf" aria-hidden="true" size={42} />
          </div>
        </div>
      </div>
    </section>
  );
}

function FloatingHelp() {
  const [open, setOpen] = useState(false);

  return (
    <div className="hw-floating-help">
      {open ? (
        <div className="hw-help-panel" id="hw-help-panel" aria-labelledby="hw-help-title">
          <div className="hw-help-panel-heading">
            <div>
              <p className="hw-eyebrow">Healthy Ways SA</p>
              <h2 id="hw-help-title">How can we help?</h2>
            </div>
            <button
              className="hw-help-close"
              type="button"
              aria-label="Close help options"
              onClick={() => setOpen(false)}
            >
              <X aria-hidden="true" size={19} />
            </button>
          </div>
          <div className="hw-help-option">
            <span className="hw-help-option-icon" aria-hidden="true">
              <Leaf size={18} />
            </span>
            <div>
              <h3>Wellness Guidance</h3>
              <p>Unsure what to choose? Need product advice or personal guidance?</p>
              <a className="hw-consultation-cta" href={CONSULTATION_PHONE}>Call 061 147 8485</a>
            </div>
          </div>
          <div className="hw-help-option">
            <span className="hw-help-option-icon hw-help-support-icon" aria-hidden="true">
              <Headphones size={18} />
            </span>
            <div>
              <h3>Customer Support</h3>
              <p>Having trouble with an order, website or technical issue?</p>
              <a href={SUPPORT_PHONE}>079 687 1118</a>
              <a className="hw-help-email" href={SUPPORT_EMAIL}>
                info@healtywayssa.co.za
              </a>
            </div>
          </div>
        </div>
      ) : null}
      <button
        className="hw-help-trigger"
        type="button"
        aria-expanded={open}
        aria-controls="hw-help-panel"
        aria-label={open ? "Close help options" : "Need help?"}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <X aria-hidden="true" size={19} /> : <Headphones aria-hidden="true" size={19} />}
        <span>{open ? "Close" : "Need help?"}</span>
      </button>
    </div>
  );
}
