import { Eye, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { useToast } from "../contexts/ToastContext";
import { discountPercent, formatTZS, PLACEHOLDER_IMG } from "../lib/format";
import type { Product } from "../types";

export function ProductImg({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  return (
    <img
      src={src || PLACEHOLDER_IMG}
      alt={alt}
      loading="lazy"
      className={className}
      onError={(e) => ((e.target as HTMLImageElement).src = PLACEHOLDER_IMG)}
    />
  );
}

export default function ProductCard({ product, onQuickView }: { product: Product; onQuickView?: (p: Product) => void }) {
  const { add } = useCart();
  const toast = useToast();
  const off = discountPercent(product.price, product.compare_at_price);

  return (
    <div className="group flex flex-col">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-gray-100">
        <Link to={`/products/${product.slug}`}>
          <ProductImg
            src={product.images[0]?.url}
            alt={product.name}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        </Link>
        <div className="absolute left-3 top-3 flex flex-col gap-1">
          {off && <span className="badge bg-red-600 text-white">-{off}%</span>}
          {!product.in_stock && <span className="badge bg-gray-900 text-white">Sold out</span>}
        </div>
        {onQuickView && (
          <button
            onClick={() => onQuickView(product)}
            className="absolute right-3 top-3 rounded-full bg-white/90 p-2 opacity-0 shadow transition group-hover:opacity-100 max-md:opacity-100"
            aria-label={`Quick view ${product.name}`}
          >
            <Eye className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-1 flex-col">
        <p className="text-xs uppercase tracking-wide text-gray-500">{product.category?.name}</p>
        <Link to={`/products/${product.slug}`} className="mt-1 line-clamp-2 text-sm font-medium hover:underline">
          {product.name}
        </Link>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="font-semibold">{formatTZS(product.price)}</span>
          {product.compare_at_price && (
            <span className="text-xs text-gray-400 line-through">{formatTZS(product.compare_at_price)}</span>
          )}
        </div>
        <p className={`mt-1 text-xs ${product.in_stock ? "text-green-700" : "text-gray-400"}`}>
          {product.in_stock ? (product.quantity < 10 ? `Only ${product.quantity} left` : "In stock") : "Out of stock"}
        </p>
        <button
          disabled={!product.in_stock}
          onClick={() => {
            add(product);
            toast("success", `${product.name} added to cart`);
          }}
          className="btn-secondary mt-3 w-full"
        >
          <ShoppingBag className="h-4 w-4" /> Add to cart
        </button>
      </div>
    </div>
  );
}
