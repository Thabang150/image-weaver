import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, Leaf } from "lucide-react";
import { useState } from "react";

import { ProductPrice } from "@/components/storefront/catalogue";
import { Button } from "@/components/ui/button";
import {
  catalogueApi,
  getSellingPriceCents,
  type PublicProductListing,
} from "@/lib/api/catalogue";
import { shouldRetryApiQuery } from "@/lib/api/client";
import {
  getPrimaryProductImageUrl,
  getResponsiveProductImage,
} from "@/lib/image-url";

import "./public-pages.css";

const CONSULTATION_PHONE = "tel:0611478485";
const SUPPORT_PHONE = "tel:0796871118";
const SUPPORT_EMAIL = "mailto:info@healtywayssa.co.za";

function DiscoverProductCard({
  product,
  onSelectProduct,
}: {
  product: PublicProductListing;
  onSelectProduct: (slug: string) => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = getPrimaryProductImageUrl(product.primaryImageReference);
  const responsiveImage = imageUrl
    ? getResponsiveProductImage(imageUrl, [320, 480, 640], { crop: "limit" })
    : undefined;

  return (
    <article className="hw-discover-product-card">
      <button
        type="button"
        className="hw-discover-product-image"
        aria-label={`View details for ${product.name}`}
        onClick={() => onSelectProduct(product.slug)}
      >
        {imageUrl && !imageFailed ? (
          <img
            src={responsiveImage?.src ?? imageUrl}
            srcSet={responsiveImage?.srcSet}
            sizes="(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 25vw"
            alt={product.name}
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span className="hw-discover-product-fallback" role="img" aria-label={`${product.name} image unavailable`}>
            <Leaf aria-hidden="true" size={28} />
            <span>Product image unavailable</span>
          </span>
        )}
      </button>
      <div className="hw-discover-product-copy">
        <p className="hw-discover-product-category">{product.category.name}</p>
        <h3>{product.name}</h3>
        {product.shortDescription.trim() ? (
          <p className="hw-discover-product-description">{product.shortDescription}</p>
        ) : null}
        <ProductPrice product={product} className="hw-discover-product-price" />
        <button
          type="button"
          className="hw-discover-product-link"
          onClick={() => onSelectProduct(product.slug)}
        >
          View product <ArrowUpRight aria-hidden="true" size={16} />
        </button>
      </div>
    </article>
  );
}

export function DiscoverPage({
  onNavigate,
  onSelectProduct,
}: {
  onNavigate: (view: "shop" | "contact") => void;
  onSelectProduct: (slug: string) => void;
}) {
  const productsQuery = useQuery({
    queryKey: ["catalogue", "discover-products"],
    queryFn: ({ signal }) =>
      catalogueApi.getProducts(
        { page: 1, limit: 20, sortBy: "name", sortOrder: "asc" },
        { signal },
      ),
    staleTime: 60 * 1000,
    retry: shouldRetryApiQuery,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const products =
    productsQuery.data?.products
      .filter(
        (product) =>
          product.isAvailable === true &&
          typeof product.stockQuantity === "number" &&
          product.stockQuantity > 0 &&
          getSellingPriceCents(product) !== undefined,
      )
      .slice(0, 4) ?? [];

  return (
    <main className="hw-public-page hw-discover-page">
      <section className="hw-discover-hero" aria-labelledby="hw-discover-title">
        <div className="hw-discover-hero-copy">
          <p className="hw-public-eyebrow">Healthy Ways SA · Thoughtful wellness</p>
          <h1 id="hw-discover-title">Discover a more considered approach to wellness.</h1>
          <p className="hw-discover-hero-intro">
            Explore wellness products with clearer information and practical human guidance,
            at a pace that feels right for you.
          </p>
          <div className="hw-public-actions">
            <Button
              className="hw-public-button hw-public-button-primary"
              onClick={() => onNavigate("shop")}
            >
              Explore the Shop <ArrowRight aria-hidden="true" size={17} />
            </Button>
            <a className="hw-public-button hw-public-button-secondary hw-consultation-cta" href={CONSULTATION_PHONE}>
              Speak to a consultant
            </a>
          </div>
        </div>
        <div className="hw-discover-hero-image">
          <img
            src="/images/wellness-botanicals.jpg"
            alt="A wellness jar set among botanical leaves and seeds"
            fetchPriority="high"
          />
          <p>Make space for informed, personal choices.</p>
        </div>
      </section>

      <section className="hw-discover-story hw-public-container" aria-labelledby="hw-story-title">
        <div className="hw-discover-experience">
          <span>20</span>
          <p>years of business experience</p>
        </div>
        <div className="hw-discover-story-copy">
          <p className="hw-public-eyebrow">Our story</p>
          <h2 id="hw-story-title">A steady presence in a changing wellness world.</h2>
          <p>
            With 20 years of business experience, Healthy Ways SA brings continuity and care
            to the way people explore wellness products. We believe a useful conversation starts
            with listening, clear information and room for questions.
          </p>
          <p>
            Our role is to help make the range easier to explore and to connect customers with
            human guidance when they need it.
          </p>
        </div>
      </section>

      <section className="hw-discover-approach" aria-labelledby="hw-approach-title">
        <div className="hw-public-container">
          <div className="hw-discover-section-heading">
            <p className="hw-public-eyebrow">Our approach</p>
            <h2 id="hw-approach-title">Wellness is personal. Exploring it can feel clearer.</h2>
          </div>
          <div className="hw-discover-approach-grid">
            <article>
              <span>01</span>
              <h3>Start with your needs</h3>
              <p>
                Everyone comes with different questions. Take time to understand what matters to
                you before comparing products.
              </p>
            </article>
            <article>
              <span>02</span>
              <h3>Explore the information</h3>
              <p>
                Product details can help you understand what is offered and what questions you
                may want to ask before making a choice.
              </p>
            </article>
            <article>
              <span>03</span>
              <h3>Ask for human guidance</h3>
              <p>
                If you are unsure where to begin, our team can help you navigate product
                information and the options available.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="hw-discover-range hw-public-container" aria-labelledby="hw-range-title">
        <div className="hw-discover-section-heading hw-discover-range-heading">
          <div>
            <p className="hw-public-eyebrow">Explore the range</p>
            <h2 id="hw-range-title">A few products from the catalogue.</h2>
            <p>Browse current products and use their details to learn more.</p>
          </div>
          <Button
            className="hw-public-button hw-public-button-secondary"
            onClick={() => onNavigate("shop")}
          >
            View the full Shop <ArrowRight aria-hidden="true" size={17} />
          </Button>
        </div>

        {productsQuery.isPending ? (
          <p className="hw-discover-query-message" role="status">Loading products from the catalogue…</p>
        ) : productsQuery.isError ? (
          <div className="hw-discover-query-message" role="alert">
            <p>Products could not be loaded right now. You can try again or browse the Shop.</p>
            <Button
              className="hw-public-button hw-public-button-secondary"
              onClick={() => void productsQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : products.length > 0 ? (
          <div className="hw-discover-products">
            {products.map((product) => (
              <DiscoverProductCard
                key={product.id}
                product={product}
                onSelectProduct={onSelectProduct}
              />
            ))}
          </div>
        ) : (
          <p className="hw-discover-query-message">
            No currently available products are shown here. Visit the Shop for the latest
            catalogue availability.
          </p>
        )}
      </section>

      <section className="hw-discover-learning" aria-labelledby="hw-learning-title">
        <div className="hw-discover-learning-image">
          <img
            src="/images/botanical-hero.webp"
            alt="Botanical leaves in soft natural light"
            loading="lazy"
          />
        </div>
        <div className="hw-discover-learning-copy">
          <p className="hw-public-eyebrow">Learn and discover</p>
          <h2 id="hw-learning-title">Good choices begin with good questions.</h2>
          <p>
            Explore the information provided with each product and take time to consider what
            you want to understand. We are growing this space for practical, carefully considered
            learning resources.
          </p>
          <p>
            For personal medical advice, speak with a qualified healthcare professional.
          </p>
          <Button
            className="hw-public-button hw-public-button-secondary"
            onClick={() => onNavigate("shop")}
          >
            Explore product information <ArrowRight aria-hidden="true" size={17} />
          </Button>
        </div>
      </section>

      <section className="hw-discover-guidance" aria-labelledby="hw-guidance-title">
        <div>
          <p className="hw-public-eyebrow">Human guidance</p>
          <h2 id="hw-guidance-title">Prefer to talk it through?</h2>
          <p>Speak to us about your wellness goals and the product information you would like to understand.</p>
        </div>
        <a className="hw-public-button hw-public-button-light hw-consultation-cta" href={CONSULTATION_PHONE}>
          Call 061 147 8485 <ArrowUpRight aria-hidden="true" size={17} />
        </a>
      </section>

      <section className="hw-discover-final hw-public-container" aria-labelledby="hw-final-title">
        <div>
          <p className="hw-public-eyebrow">Your next step</p>
          <h2 id="hw-final-title">Explore at your own pace.</h2>
        </div>
        <div className="hw-public-actions">
          <Button
            className="hw-public-button hw-public-button-primary"
            onClick={() => onNavigate("shop")}
          >
            Explore the Shop <ArrowRight aria-hidden="true" size={17} />
          </Button>
          <Button
            className="hw-public-button hw-public-button-secondary"
            onClick={() => onNavigate("contact")}
          >
            Contact us
          </Button>
        </div>
      </section>
    </main>
  );
}

export function ContactPage({
  onNavigate,
}: {
  onNavigate: (view: "shop") => void;
}) {
  return (
    <main className="hw-public-page hw-contact-page">
      <header className="hw-contact-hero">
        <div className="hw-public-container">
          <p className="hw-public-eyebrow">Contact Healthy Ways SA</p>
          <h1>We’re here to help.</h1>
          <p>
            Choose the team that best fits your question, so your enquiry reaches the right
            place.
          </p>
        </div>
      </header>

      <section
        className="hw-contact-options hw-public-container"
        aria-label="Contact options"
      >
        <article className="hw-contact-card hw-contact-wellness">
          <p className="hw-public-eyebrow">Wellness guidance</p>
          <h2>Product questions and consultation enquiries.</h2>
          <p>
            Speak with us about wellness products, understanding product options or general
            consultation enquiries.
          </p>
          <a className="hw-contact-phone hw-consultation-cta" href={CONSULTATION_PHONE}>061 147 8485</a>
          <a className="hw-public-button hw-public-button-primary hw-consultation-cta" href={CONSULTATION_PHONE}>
            Speak to a wellness advisor <ArrowRight aria-hidden="true" size={17} />
          </a>
        </article>

        <article className="hw-contact-card hw-contact-support">
          <p className="hw-public-eyebrow">Customer and order support</p>
          <h2>Orders, website issues and general support.</h2>
          <p>
            Contact this team about an order, technical issue or other customer-service matter.
          </p>
          <a className="hw-contact-phone" href={SUPPORT_PHONE}>079 687 1118</a>
          <a className="hw-contact-email" href={SUPPORT_EMAIL}>info@healtywayssa.co.za</a>
          <div className="hw-contact-actions">
            <a className="hw-public-button hw-public-button-light" href={SUPPORT_PHONE}>
              Call support <ArrowUpRight aria-hidden="true" size={17} />
            </a>
            <a className="hw-public-button hw-public-button-outline-light" href={SUPPORT_EMAIL}>
              Email support
            </a>
          </div>
        </article>
      </section>

      <section className="hw-contact-closing hw-public-container">
        <div>
          <p className="hw-public-eyebrow">Here when you need us</p>
          <h2>Take a look around, or get in touch.</h2>
        </div>
        <Button
          className="hw-public-button hw-public-button-secondary"
          onClick={() => onNavigate("shop")}
        >
          Browse the Shop <ArrowRight aria-hidden="true" size={17} />
        </Button>
      </section>
    </main>
  );
}
