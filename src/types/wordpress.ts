// WordPress REST API Types

export interface WPSite {
  id: string;
  url: string;
  name: string;
  username: string;
  restBase: string;
  capabilities: Record<string, unknown>;
  wooEnabled: boolean;
  createdAt: number;
  lastSeen?: number;
}

export interface WPUser {
  id: number;
  name: string;
  username?: string;
  email?: string;
  url?: string;
  description?: string;
  link?: string;
  slug: string;
  roles?: string[];
  registered_date?: string;
  capabilities?: Record<string, boolean>;
  extra_capabilities?: Record<string, boolean>;
  avatar_urls?: Record<string, string>;
  meta?: unknown;
}

export interface WPPost {
  id: number;
  date: string;
  date_gmt?: string;
  modified: string;
  modified_gmt?: string;
  slug: string;
  status: WPPostStatus;
  type: string;
  link?: string;
  title: { rendered: string; raw?: string };
  content: { rendered: string; raw?: string; protected?: boolean };
  excerpt: { rendered: string; raw?: string; protected?: boolean };
  author: number;
  featured_media: number;
  comment_status: "open" | "closed";
  ping_status: "open" | "closed";
  sticky?: boolean;
  format?: string;
  meta?: Record<string, unknown>;
  categories?: number[];
  tags?: number[];
  password?: string;
  parent?: number;
  menu_order?: number;
  template?: string;
}

export type WPPostStatus =
  | "publish"
  | "draft"
  | "pending"
  | "private"
  | "future"
  | "trash"
  | "auto-draft"
  | "inherit";

export interface WPPage extends WPPost {
  parent: number;
  menu_order: number;
  template: string;
}

export interface WPMedia {
  id: number;
  date: string;
  modified: string;
  slug: string;
  status: string;
  type: string;
  link?: string;
  title: { rendered: string; raw?: string };
  author: number;
  caption: { rendered: string; raw?: string };
  description: { rendered: string; raw?: string };
  alt_text: string;
  media_type: "image" | "file";
  mime_type: string;
  media_details: {
    width?: number;
    height?: number;
    file?: string;
    filesize?: number;
    sizes?: Record<string, { file: string; width: number; height: number; source_url: string }>;
  };
  source_url: string;
}

export interface WPComment {
  id: number;
  post: number;
  parent: number;
  author: number;
  author_name: string;
  author_email?: string;
  author_url?: string;
  author_ip?: string;
  author_avatar_urls?: Record<string, string>;
  date: string;
  content: { rendered: string; raw?: string };
  link: string;
  status: "approved" | "hold" | "spam" | "trash";
  type: string;
  meta?: Record<string, unknown>;
}

export interface WPCategory {
  id: number;
  description: string;
  link: string;
  name: string;
  slug: string;
  taxonomy: string;
  parent: number;
  count: number;
  meta?: Record<string, unknown>;
}

export interface WPTag {
  id: number;
  description: string;
  link: string;
  name: string;
  slug: string;
  taxonomy: string;
  count: number;
  meta?: Record<string, unknown>;
}

export interface WPSettings {
  title?: string;
  description?: string;
  url?: string;
  email?: string;
  timezone?: string;
  timezone_string?: string;
  date_format?: string;
  time_format?: string;
  start_of_week?: number;
  language?: string;
  use_smilies?: boolean;
  default_category?: number;
  default_post_format?: string;
  posts_per_page?: number;
  show_on_front?: string;
  page_on_front?: number;
  page_for_posts?: number;
  default_ping_status?: string;
  default_comment_status?: string;
}

export interface WPRevision {
  id: number;
  parent: number;
  author: number;
  date: string;
  date_gmt: string;
  modified: string;
  modified_gmt: string;
  slug: string;
  title: { rendered: string };
  content: { rendered: string };
  excerpt: { rendered: string };
}

export interface WPPostType {
  capabilities?: Record<string, string>;
  description?: string;
  hierarchical?: boolean;
  labels?: Record<string, string>;
  name: string;
  slug: string;
  supports?: Record<string, boolean>;
  taxonomies?: string[];
  rest_base: string;
  rest_namespace?: string;
}

// WooCommerce Types

export interface WCProduct {
  id: number;
  name: string;
  slug: string;
  date_created: string;
  date_modified: string;
  type: "simple" | "grouped" | "external" | "variable";
  status: "draft" | "pending" | "private" | "publish";
  featured: boolean;
  description: string;
  short_description: string;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  purchasable: boolean;
  total_sales: number;
  virtual: boolean;
  downloadable: boolean;
  manage_stock: boolean;
  stock_quantity: number | null;
  stock_status: "instock" | "outofstock" | "onbackorder";
  backorders: "no" | "notify" | "yes";
  low_stock_amount: number | null;
  categories: Array<{ id: number; name: string; slug: string }>;
  tags: Array<{ id: number; name: string; slug: string }>;
  images: Array<{ id: number; src: string; name: string; alt: string }>;
  attributes: WCAttribute[];
  variations: number[];
  weight?: string;
  permalink?: string;
}

export interface WCAttribute {
  id: number;
  name: string;
  position: number;
  visible: boolean;
  variation: boolean;
  options: string[];
}

export interface WCOrder {
  id: number;
  parent_id: number;
  number: string;
  order_key: string;
  created_via: string;
  status: WCOrderStatus;
  currency: string;
  date_created: string;
  date_modified: string;
  discount_total: string;
  discount_tax: string;
  shipping_total: string;
  shipping_tax: string;
  cart_tax: string;
  total: string;
  total_tax: string;
  customer_id: number;
  customer_note: string;
  billing: WCAddress;
  shipping: WCAddress;
  payment_method: string;
  payment_method_title: string;
  transaction_id: string;
  line_items: WCLineItem[];
  shipping_lines: WCShippingLine[];
  meta_data: Array<{ id: number; key: string; value: unknown }>;
}

export type WCOrderStatus =
  | "pending"
  | "processing"
  | "on-hold"
  | "completed"
  | "cancelled"
  | "refunded"
  | "failed"
  | "trash";

export interface WCAddress {
  first_name: string;
  last_name: string;
  company: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  email?: string;
  phone?: string;
}

export interface WCLineItem {
  id: number;
  name: string;
  product_id: number;
  variation_id: number;
  quantity: number;
  tax_class: string;
  subtotal: string;
  subtotal_tax: string;
  total: string;
  total_tax: string;
  sku: string;
  price: number;
  image?: { id: number; src: string };
}

export interface WCShippingLine {
  id: number;
  method_title: string;
  method_id: string;
  total: string;
  total_tax: string;
}

export interface WCCustomer {
  id: number;
  date_created: string;
  date_modified: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  username: string;
  billing: WCAddress;
  shipping: WCAddress;
  is_paying_customer: boolean;
  avatar_url: string;
  meta_data: Array<{ key: string; value: unknown }>;
  orders_count?: number;
  total_spent?: string;
}

export interface WCCoupon {
  id: number;
  code: string;
  amount: string;
  date_created: string;
  date_expires: string | null;
  discount_type: "percent" | "fixed_cart" | "fixed_product";
  description: string;
  usage_count: number;
  individual_use: boolean;
  product_ids: number[];
  excluded_product_ids: number[];
  usage_limit: number | null;
  usage_limit_per_user: number | null;
  limit_usage_to_x_items: number | null;
  free_shipping: boolean;
  minimum_amount: string;
  maximum_amount: string;
  email_restrictions: string[];
  used_by: string[];
}

export interface WCSalesReport {
  total_sales: string;
  net_revenue: string;
  average_sales: string;
  total_orders: number;
  total_items: number;
  total_tax: string;
  total_shipping: string;
  total_refunds: number;
  total_discount: string;
  total_customers: number;
  refunded_revenue: string;
  totals: Record<string, { sales: string; orders: number }>;
}

export interface WCTopSeller {
  title: string;
  product_id: number;
  quantity: number;
}

// App State Types

export interface AppSession {
  isLocked: boolean;
  isFirstRun: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  totalPages: number;
}

export interface ApiError {
  message: string;
  code?: number;
}

export interface WPTaxonomy {
  name: string;
  slug: string;
  description?: string;
  rest_base: string;
  rest_namespace?: string;
  types: string[];
  hierarchical: boolean;
}

export interface SiteCapabilities {
  hasWooCommerce: boolean;
  customPostTypes: WPPostType[];
  customTaxonomies: WPTaxonomy[];
  namespaces: string[];
}
