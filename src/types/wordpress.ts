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

// ── Menu Types ───────────────────────────────────────────────────────────────

export interface WPMenu {
  id: number;
  description: string;
  name: string;
  slug: string;
  meta: Record<string, unknown>;
  locations: string[];
  count?: number;
  items?: WPMenuItem[];
}

export interface WPMenuItem {
  id: number;
  title: { rendered: string; raw?: string };
  status: string;
  url: string;
  attr_title: string;
  description: string;
  type: string;
  type_label: string;
  object: string;
  object_id: number;
  parent: number;
  menu_order: number;
  target: "" | "_blank";
  classes: string[];
  xfn: string[];
  invalid: boolean;
  menus: number;
}

export interface WPMenuLocation {
  name: string;
  description: string;
  menu: number;
}

// ── Navigation (Block-based) ─────────────────────────────────────────────────

export interface WPNavigation {
  id: number;
  date: string;
  modified: string;
  slug: string;
  status: WPPostStatus;
  type: string;
  link?: string;
  title: { rendered: string; raw?: string };
  content: { rendered: string; raw?: string };
  author: number;
}

// ── Template Types ───────────────────────────────────────────────────────────

export interface WPTemplate {
  id: string;
  slug: string;
  theme: string;
  type: string;
  source: "theme" | "custom" | "plugin";
  origin: string;
  content: { rendered: string; raw?: string; block_version?: number };
  title: { rendered: string; raw?: string };
  description: string;
  status: WPPostStatus;
  wp_id: number;
  has_theme_file: boolean;
  is_custom: boolean;
  author: number;
  modified: string;
}

export interface WPTemplatePart extends WPTemplate {
  area: string;
  area_label: string;
}

// ── Widget & Sidebar Types ───────────────────────────────────────────────────

export interface WPSidebar {
  id: string;
  name: string;
  description: string;
  class: string;
  before_widget: string;
  after_widget: string;
  before_title: string;
  after_title: string;
  status: "active" | "inactive";
  widgets: string[];
}

export interface WPWidget {
  id: string;
  id_base: string;
  sidebar: string;
  rendered: string;
  rendered_form: string;
  instance: {
    encoded: string;
    hash: string;
    raw?: Record<string, unknown>;
  };
  form_data: string;
}

export interface WPWidgetType {
  id: string;
  name: string;
  description: string;
  is_multi: boolean;
}

// ── Theme Types ──────────────────────────────────────────────────────────────

export interface WPTheme {
  stylesheet: string;
  template: string;
  name: { rendered: string; raw?: string };
  description: { rendered: string; raw?: string };
  author: { rendered: string; raw?: string };
  author_uri: { rendered: string; raw?: string };
  theme_uri: { rendered: string; raw?: string };
  tags: { rendered: string[]; raw?: string[] };
  version: string;
  text_domain: string;
  status: "active" | "inactive";
  screenshot: string;
  requires_wp?: string;
  requires_php?: string;
  is_block_theme?: boolean;
}

// ── Plugin Types ─────────────────────────────────────────────────────────────

export interface WPPlugin {
  plugin: string;
  status: "active" | "inactive" | "dropin" | "mustuse";
  name: string;
  plugin_uri: string;
  author: { rendered: string; raw?: string } | string;
  author_uri: string;
  description: { rendered: string; raw?: string };
  version: string;
  network_only: boolean;
  requires_wp: string;
  requires_php: string;
  textdomain: string;
}

// ── Block Pattern Types ──────────────────────────────────────────────────────

export interface WPBlockPattern {
  name: string;
  title: string;
  content: string;
  description?: string;
  viewport_width?: number;
  inserter?: boolean;
  categories?: string[];
  keywords?: string[];
  block_types?: string[];
  source?: string;
}

export interface WPBlockPatternCategory {
  name: string;
  label: string;
  description?: string;
}

// ── Font Types ───────────────────────────────────────────────────────────────

export interface WPFontFace {
  id: number;
  font_family_id: number;
  font_style: string;
  font_weight: string;
  font_display: string;
  src: string | string[];
  font_stretch?: string;
  font_variant?: string;
  font_feature_settings?: string;
  font_variation_settings?: string;
}

export interface WPFontFamily {
  id: number;
  theme_json_name: string;
  name: string;
  slug: string;
  font_face: WPFontFace[];
  font_family_settings: {
    slug: string;
    name: string;
    fontFamily: string;
    preview?: string;
    fontFace?: WPFontFace[];
  };
}

// ── Global Styles ────────────────────────────────────────────────────────────

export interface WPGlobalStyles {
  id: string;
  title: { rendered: string; raw?: string };
  settings: Record<string, unknown>;
  styles: Record<string, unknown>;
  _links?: Record<string, unknown>;
}

// ── Site Health ──────────────────────────────────────────────────────────────

export interface SiteHealthTestResult {
  label: string;
  status: "good" | "recommended" | "critical" | "informational";
  badge: {
    label: string;
    color: "blue" | "orange" | "red" | "green" | "purple" | "gray";
  };
  description: string;
  actions: string;
  test: string;
}

export interface SiteHealthDirectorySizes {
  wordpress_size?: { size: number; size_on_disk: number; debug: string; percent: number };
  themes_size?: { size: number; size_on_disk: number; debug: string; percent: number };
  plugins_size?: { size: number; size_on_disk: number; debug: string; percent: number };
  uploads_size?: { size: number; size_on_disk: number; debug: string; percent: number };
  database_size?: { size: number; size_on_disk: number; debug: string; percent: number };
  total_size?: { size: number; debug: string; percent: number };
}

// ── OpenRouter / Agent Types ─────────────────────────────────────────────────

export interface OpenRouterModel {
  id: string;
  name: string;
  description?: string;
  context_length: number;
  pricing: {
    prompt: string;
    completion: string;
  };
  top_provider?: {
    max_completion_tokens?: number;
  };
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCall?: {
    id: string;
    name: string;
    arguments: Record<string, unknown>;
  };
  toolResult?: unknown;
  timestamp: number;
  isLoading?: boolean;
}
