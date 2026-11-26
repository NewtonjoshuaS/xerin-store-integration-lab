import { X } from "lucide-react";
import { Link } from "react-router-dom";
import { useCart } from "../contexts/CartContext";
import { useToast } from "../contexts/ToastContext";
import { formatTZS } from "../lib/format";
import type { Product } from "../types";
import { ProductImg } from "./ProductCard";

export default function QuickView({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { add } = useCart();
  const toast = useToast();
  if (!product) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card relative grid w-full max-w-3xl gap-6 p-6 md:grid-cols-2" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute right-3 top-3 rounded-full p-1.5 hover:bg-gray-100" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        <ProductImg src={product.images[0]?.url} alt={product.name} className="aspect-square w-full rounded-lg object-cover" />
        <div className="flex flex-col">
          <p className="text-xs uppercase tracking-wide text-gray-500">{product.category?.name}</p>
          <h3 className="mt-1 text-xl font-semibold">{product.name}</h3>
          <p className="mt-2 text-lg font-semibold">{formatTZS(product.price)}</p>
          <p className="mt-3 line-clamp-5 text-sm text-gray-600">{product.description}</p>
          <div className="mt-auto flex gap-2 pt-6">
            <button
              className="btn-primary flex-1"
              disabled={!product.in_stock}
              onClick={() => {
                add(product);
                toast("success", `${product.name} added to cart`);
                onClose();
              }}
            >
              {product.in_stock ? "Add to cart" : "Out of stock"}
            </button>
            <Link to={`/products/${product.slug}`} className="btn-secondary" onClick={onClose}>
              Details
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
