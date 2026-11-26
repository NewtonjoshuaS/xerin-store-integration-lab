export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  product_count?: number;
}

export interface ProductImage {
  id: number;
  url: string;
  alt_text: string;
  position: number;
}

export interface SyncInfo {
  status: "pending" | "synced" | "failed" | "not_configured" | "not_synced";
  xerin_id?: string;
  last_synced_at?: string | null;
  last_error?: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  slug: string;
  description: string;
  specifications: Record<string, string>;
  price: string;
  compare_at_price: string | null;
  quantity: number;
  in_stock: boolean;
  category: Category | null;
  status: "draft" | "published" | "archived";
  is_featured: boolean;
  is_bestseller: boolean;
  images: ProductImage[];
  created_at: string;
  updated_at: string;
  sync: SyncInfo | null;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface OrderItem {
  id: number;
  product: number | null;
  product_name: string;
  sku: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  image_url: string;
}

export type OrderStatus = "pending" | "confirmed" | "shipped" | "completed" | "cancelled";

export interface Order {
  id: number;
  number: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  region: string;
  district: string;
  instructions: string;
  payment_method: "cod" | "online_placeholder";
  payment_status: "unpaid" | "awaiting_provider" | "paid";
  status: OrderStatus;
  subtotal: string;
  shipping: string;
  total: string;
  items: OrderItem[];
  created_at: string;
}

export interface Customer {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  created_at: string;
  order_count: number;
  total_spent: string | null;
  orders: { number: string; total: string; status: OrderStatus; created_at: string }[] | null;
}

export interface StoreSettings {
  store_name: string;
  logo_url: string | null;
  description: string;
  currency: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  delivery_info: string;
}

export interface User {
  id: number;
  username: string;
  email: string;
  is_staff: boolean;
}

export type TestResultStatus = "PASSED" | "FAILED" | "PENDING" | "NOT CONFIGURED" | "UNSUPPORTED";

export interface ApiTestResult {
  id: number;
  name: string;
  category: string;
  mode: "MOCK" | "LIVE_SANDBOX" | "LIVE_PRODUCTION";
  method: string;
  endpoint: string;
  request_payload: unknown;
  request_headers: Record<string, string> | null;
  http_status: number | null;
  response_headers: Record<string, string> | null;
  response_body: string;
  duration_ms: number | null;
  result: TestResultStatus;
  error: string;
  created_at: string;
}

export interface XerinEndpoint {
  key: string;
  category: string;
  method: string;
  path: string;
  description: string;
  verified: boolean;
}

export interface CartLine {
  productId: number;
  slug: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
  maxQuantity: number;
}
