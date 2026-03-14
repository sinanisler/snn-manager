# SNN WordPress Manager — Agent Reference

> **Purpose**: This file is the single source of truth for any AI agent (or developer) resuming work on this project. Read this before touching anything.

---

## 1. What Is This Project

**SNN WordPress Manager** is a production-quality **native desktop app** for managing WordPress sites — posts, pages, media, comments, users, taxonomy, settings, and WooCommerce — all without exposing credentials to the browser.

- **Stack**: Tauri v2 + React 19 + TypeScript 5 (strict) + Tailwind CSS v4
- **Security model**: App password stored in OS Keychain (via Rust `keyring` crate). All WP REST API calls go through Rust. No credentials ever reach JavaScript.
- **Encryption**: Argon2id (m=51200 KiB / t=3 / p=4) derives a 32-byte key stored only in RAM. Zeroized on lock.
- **Platform**: Windows primary (tested), macOS/Linux should work via `keyring` crate.
- **Workspace path**: `C:\WWW\snn-manager`

---

## 2. Technology Stack & Key Versions

| Layer | Technology | Version |
|-------|-----------|---------|
| Desktop runtime | Tauri | 2.10.x |
| Frontend framework | React | 19 |
| Build tool | Vite | 6 |
| Language (frontend) | TypeScript | 5 strict |
| CSS framework | Tailwind CSS | v4 (via `@tailwindcss/vite`, NOT postcss) |
| State management | Zustand | v5 + `persist` middleware |
| Server state | React Query (`@tanstack/react-query`) | v5 |
| Routing | React Router | v7 (MemoryRouter — no BrowserRouter, Tauri has no URL bar) |
| Charts | Recharts | latest |
| Icons | Lucide React | latest |
| Backend language | Rust | 1.94+ |
| HTTP client (Rust) | reqwest | 0.12 (NOT 0.13 — `rustls-tls` feature name changed) |
| Crypto | argon2 crate | 0.5.3 |
| OS credential store | keyring | 3.6.3 |
| Secure zero-wipe | zeroize | 1.8.2 |
| RNG | rand_core | 0.6 + `getrandom` feature |

---

## 3. Project Structure

```
snn-manager/
├── src/                        ← React/TypeScript frontend
│   ├── App.tsx                 ← Root router (MemoryRouter + all routes)
│   ├── main.tsx                ← Entry point
│   ├── index.css               ← Full CSS design system (CSS variables)
│   ├── App.css                 ← Intentionally minimal (1 line comment)
│   ├── api/
│   │   └── client.ts           ← All Tauri invoke() calls, wpRequest(), auth, keychain
│   ├── store/
│   │   ├── session.ts          ← isLocked, isFirstRun, isInitializing
│   │   ├── sites.ts            ← sites[], activeSiteId, capabilities, clearSites
│   │   └── ui.ts               ← theme, autoLockTimeout, sidebarCollapsed, onboardingComplete
│   ├── types/
│   │   └── wordpress.ts        ← All WPSite, WPPost, WPUser, WCOrder, etc. types
│   ├── lib/
│   │   └── utils.ts            ← formatCurrency, formatRelativeTime, formatDate, truncate, stripHtml, normalizeUrl, parseWpError, formatBytes
│   ├── hooks/
│   │   └── useAutoLock.ts      ← Idle timer auto-lock hook
│   ├── components/
│   │   ├── ui/
│   │   │   ├── Button.tsx      ← variant: primary|outline|ghost|destructive; size: sm|md|lg; loading, icon props
│   │   │   ├── Input.tsx       ← label, hint, error props
│   │   │   ├── Badge.tsx       ← variant: default|green|blue|amber|red; statusToBadgeVariant()
│   │   │   ├── Toast.tsx       ← ToastProvider, useToast() → toast({type, title, description})
│   │   │   └── Skeleton.tsx    ← Skeleton, SkeletonTable, SkeletonCard
│   │   └── layout/
│   │       ├── AppShell.tsx    ← Page wrapper with title + optional actions slot
│   │       ├── Sidebar.tsx     ← Navigation sidebar with site switcher
│   │       └── Topbar.tsx      ← Top bar (used inside AppShell)
│   └── modules/
│       ├── auth/
│       │   ├── SplashScreen.tsx     ← Bootstraps app: checks isFirstRun / locked state
│       │   └── LockScreen.tsx       ← Master password unlock UI
│       ├── onboarding/
│       │   ├── OnboardingScreens.tsx ← WelcomeScreen, MasterPasswordScreen
│       │   └── SiteConnect.tsx      ← SiteUrlScreen, AppPasswordScreen, ConnectionVerifyScreen
│       ├── dashboard/
│       │   └── DashboardScreen.tsx  ← Site stats, recent posts, pending comments
│       ├── posts/
│       │   ├── PostsScreen.tsx      ← List (posts or pages) with status tabs, search, pagination
│       │   └── PostEditor.tsx       ← Full editor: title, content, sidebar, auto-save, Ctrl+S
│       ├── media/
│       │   └── MediaScreen.tsx      ← Grid view, upload, detail panel, copy URL, delete
│       ├── comments/
│       │   └── CommentsScreen.tsx   ← Approve/spam/delete, bulk actions
│       ├── users/
│       │   └── UsersScreen.tsx      ← Role filter, edit role modal, avatar
│       ├── taxonomy/
│       │   └── TaxonomyScreen.tsx   ← Categories + tags (type prop), inline create/edit
│       ├── settings/
│       │   ├── SiteSettingsScreen.tsx ← WP REST /settings fetch+save
│       │   └── AppSettingsScreen.tsx  ← Theme, auto-lock, keyboard shortcuts, reset app
│       └── woocommerce/
│           ├── ProductsScreen.tsx   ← Products grid, type/status filters, stock badges
│           ├── OrdersScreen.tsx     ← Orders list, detail panel, status update
│           ├── CustomersScreen.tsx  ← Customer table with spend data
│           ├── CouponsScreen.tsx    ← Coupon codes, discount type badges
│           └── ReportsScreen.tsx    ← Sales stats + Recharts AreaChart
│
└── src-tauri/                  ← Rust backend
    ├── Cargo.toml              ← All Rust dependencies
    ├── tauri.conf.json         ← Tauri config (NO plugins: {} block — causes parse error)
    ├── src/
    │   ├── main.rs             ← Entry: calls snn_wordpress_manager_lib::run()
    │   ├── lib.rs              ← Plugin registration + invoke_handler
    │   ├── state.rs            ← AppState: key (Mutex<Option<EncryptionKey>>), http_client, failed_attempts
    │   └── commands/
    │       ├── mod.rs          ← pub mod auth, http, keychain
    │       ├── auth.rs         ← is_first_run, check_locked, setup_master_password, unlock_app, lock_app, get_failed_attempts
    │       ├── http.rs         ← wp_request, wp_request_with_headers, test_site_connection, verify_credentials, wp_upload_media
    │       └── keychain.rs     ← store_credential, delete_credential, get_credential
```

---

## 4. All Tauri Commands (Frontend → Rust IPC)

### Auth (`src/commands/auth.rs`)
| Command | Signature | Notes |
|---------|-----------|-------|
| `is_first_run` | `() → bool` | Returns true if salt.bin doesn't exist |
| `check_locked` | `() → bool` | True if key is None in state |
| `setup_master_password` | `(password: String) → Result<(), String>` | Generates salt, derives key, writes verify.bin |
| `unlock_app` | `(password: String) → Result<(), String>` | Reads salt, derives key, verifies against verify.bin |
| `lock_app` | `() → Result<(), String>` | Zeroizes key, emits `app:locked` event |
| `get_failed_attempts` | `() → Result<u32, String>` | Returns brute-force attempt counter |

### HTTP (`src/commands/http.rs`)
| Command | Notes |
|---------|-------|
| `wp_request` | All WP REST calls; reads credential from OS keychain |
| `wp_request_with_headers` | Returns `{data, total, totalPages}` for paginated endpoints |
| `test_site_connection` | GET to site URL to verify REST API reachable |
| `verify_credentials` | Calls `/wp/v2/users/me` to confirm App Password works |
| `wp_upload_media` | Multipart upload to `/wp/v2/media` |

### Keychain (`src/commands/keychain.rs`)
| Command | Notes |
|---------|-------|
| `store_credential` | Stores App Password in OS keychain under siteId |
| `delete_credential` | Removes credential from OS keychain |

---

## 5. Routing Map

Uses **`MemoryRouter`** (mandatory for Tauri — no filesystem URL routing).

| Path | Component | Notes |
|------|-----------|-------|
| `/` | `SplashScreen` | Bootstraps: detects first run vs locked vs ready |
| `/lock` | `LockScreen` | Master password input |
| `/onboarding/welcome` | `WelcomeScreen` | First-run welcome |
| `/onboarding/master-password` | `MasterPasswordScreen` | Set master password |
| `/onboarding/url` | `SiteUrlScreen` | Enter site URL + username |
| `/onboarding/app-password` | `AppPasswordScreen` | Generate + enter App Password |
| `/onboarding/verify` | `ConnectionVerifyScreen` | Show connection success |
| `/dashboard` | `DashboardScreen` | Site overview |
| `/posts` | `PostsScreen postType="post"` | Post list |
| `/posts/new` | `PostEditor postType="post"` | Create post |
| `/posts/:id/edit` | `PostEditor postType="post"` | Edit post |
| `/pages` | `PostsScreen postType="page"` | Page list |
| `/pages/new` | `PostEditor postType="page"` | Create page |
| `/pages/:id/edit` | `PostEditor postType="page"` | Edit page |
| `/media` | `MediaScreen` | Media library |
| `/comments` | `CommentsScreen` | Comment moderation |
| `/users` | `UsersScreen` | User management |
| `/taxonomy/categories` | `TaxonomyScreen type="categories"` | Category management |
| `/taxonomy/tags` | `TaxonomyScreen type="tags"` | Tag management |
| `/settings/site` | `SiteSettingsScreen` | WordPress site settings |
| `/settings/app` | `AppSettingsScreen` | App preferences |
| `/woocommerce/products` | `ProductsScreen` | WooCommerce products |
| `/woocommerce/orders` | `OrdersScreen` | WooCommerce orders |
| `/woocommerce/customers` | `CustomersScreen` | WooCommerce customers |
| `/woocommerce/coupons` | `CouponsScreen` | WooCommerce coupons |
| `/woocommerce/reports` | `ReportsScreen` | Sales reports + chart |

---

## 6. State Management

### `useSessionStore` (NOT persisted — in-memory only)
```ts
isLocked: boolean        // starts true
isFirstRun: boolean|null // null until SplashScreen resolves
isInitializing: boolean  // true while checking startup state
setLocked(locked)
setFirstRun(firstRun)
setInitializing(init)
```

### `useSiteStore` (persisted — localStorage key: `snn-sites-store`)
```ts
sites: WPSite[]
activeSiteId: string | null
capabilities: Record<string, SiteCapabilities>
addSite(site)
removeSite(id)
updateSite(id, updates)
setActiveSite(id)
getActiveSite() → WPSite | undefined
setCapabilities(siteId, caps)
clearSites()                    // resets everything
```

### `useUiStore` (persisted — localStorage key: `snn-ui-store`)
```ts
theme: "dark" | "light" | "system"    // default "dark"
autoLockTimeout: number               // minutes, 0 = never; default 15
sidebarCollapsed: boolean
onboardingComplete: boolean
tourComplete: boolean
// + setters for each
```

---

## 7. Key Types (`src/types/wordpress.ts`)

### `WPSite`
```ts
{ id: string; url: string; name: string; username: string;
  restBase: string; capabilities: {}; wooEnabled: boolean;
  createdAt: number; lastSeen?: number; }
```
> **CRITICAL**: The field is `url`, NOT `baseUrl`. Never use `site.baseUrl`.

### `WPPost`
Fields: `id, date, modified, slug, status: WPPostStatus, type, link, title.rendered, content.rendered, excerpt.rendered, author, featured_media, categories, tags`

### `WPPostStatus`
`"publish" | "future" | "draft" | "pending" | "private" | "trash"`

### `WCOrder`
Has `status: WCOrderStatus` — always cast loop variables: `s as WCOrderStatus`

### `WCOrderStatus`
`"pending" | "processing" | "on-hold" | "completed" | "cancelled" | "refunded" | "failed" | "trash"`

### `SiteCapabilities`
```ts
{ hasWooCommerce: boolean; customPostTypes: WPPostType[]; namespaces: string[]; }
```

### `AutoLockTimeout`
Typed as `number` (not a union type). 0 = never lock.

---

## 8. API Client Patterns

### Standard request
```ts
import { wpRequest } from "../../api/client";
const data = await wpRequest<WPPost[]>({
  site: site!,
  method: "GET",
  endpoint: "wp-json/wp/v2/posts",
  queryParams: [["per_page", "20"], ["status", "publish"]],
});
```

### Paginated request
```ts
import { wpRequestPaginated } from "../../api/client";
const { data, total, totalPages } = await wpRequestPaginated<WPPost>({...});
```

### Media upload
```ts
import { invoke } from "@tauri-apps/api/core";
await invoke("wp_upload_media", { siteId, siteUrl, username, filePath, fileName, mimeType });
```

---

## 9. Design System

- **Design**: Black/white minimal — no color palette except status colors
- **CSS variables** (defined in `src/index.css`):
  - `--bg-primary`, `--bg-secondary`, `--bg-tertiary`, `--bg-elevated`, `--bg-hover`
  - `--text-primary`, `--text-secondary`, `--text-muted`
  - `--border-default`, `--border-subtle`
  - `--status-green`, `--status-amber`, `--status-red`, `--status-blue`
  - `--status-green-bg`, `--status-amber-bg`, `--status-red-bg`
- **Theme classes**: `theme-light` or `theme-dark` on `document.documentElement`
- **Tailwind v4**: Uses `@tailwindcss/vite` plugin in `vite.config.ts` — NOT PostCSS. Do not add `tailwind.config.js`.

---

## 10. Rust Backend Critical Notes

### Imports required in `auth.rs`
```rust
use tauri::{Emitter, Manager, State};  // ALL THREE needed
```
- `Manager` is needed for `.path().app_data_dir()`
- `Emitter` is needed for `.emit("app:locked", ())`

### `get_failed_attempts` must return `Result`
Tauri async commands that accept `State<>` references must return `Result<T, E>`:
```rust
pub async fn get_failed_attempts(state: State<'_, AppState>) -> Result<u32, String> {
    Ok(*state.failed_attempts.lock().await)
}
```

### reqwest features required
```toml
reqwest = { version = "0.12", default-features = false, features = ["json", "rustls-tls", "multipart"] }
```
- `multipart` needed for `wp_upload_media`
- Do NOT use reqwest 0.13 — `rustls-tls` feature was renamed

### rand_core for OsRng
```toml
rand_core = { version = "0.6", features = ["getrandom"] }
```
Use `use rand_core::{OsRng, RngCore};` not `argon2::password_hash::rand_core::*`

### `main.rs` crate name
```rust
snn_wordpress_manager_lib::run()  // from Cargo.toml [lib] name = "snn_wordpress_manager_lib"
```

### `tauri.conf.json` — no `plugins: {}` block
The `plugins: {}` empty block causes: `PluginInitialization("store", "invalid type: map, expected unit")`.
Plugin configuration belongs only in Rust code (`lib.rs`), not in `tauri.conf.json`.

---

## 11. Build & Dev Commands

```bash
# Start dev (compiles Rust + Vite + opens window)
cd C:\WWW\snn-manager
cargo tauri dev

# TypeScript check only
npx tsc --noEmit

# Frontend only (no Tauri)
npm run dev

# Production build
cargo tauri build
```

If port 1420 is already in use:
```powershell
Get-NetTCPConnection -LocalPort 1420 -State Listen | Select-Object -ExpandProperty OwningProcess | ForEach-Object { Stop-Process -Id $_ -Force }
```

---

## 12. npm Dependencies

Key packages (see `package.json`):
- `@tauri-apps/api` — Tauri IPC
- `@tauri-apps/plugin-*` — Tauri plugin JS bindings
- `react`, `react-dom` — React 19
- `react-router-dom` — v7
- `@tanstack/react-query` — v5
- `zustand` — v5
- `lucide-react` — Icons
- `recharts` — Charts (used in ReportsScreen)
- `uuid` + `@types/uuid` — UUID generation in onboarding

---

## 13. Known Pitfalls & Resolved Bugs

| Issue | Fix |
|-------|-----|
| `WPSite.baseUrl` — does not exist | Use `site.url` |
| `reqwest::multipart` not found | Add `"multipart"` feature to reqwest in Cargo.toml |
| `OsRng` not in scope | Add `rand_core = { version = "0.6", features = ["getrandom"] }` |
| `AppHandle.emit()` not found | Add `use tauri::Emitter;` |
| `AppHandle.path()` not found | Add `use tauri::Manager;` |
| async command returning bare `u32` | Must return `Result<u32, String>` |
| `tauri.conf.json` trailing comma | Remove trailing comma after last `bundle` property |
| `plugins: {}` in tauri.conf.json | Remove entire `plugins` key — causes parse error |
| `reqwest 0.13` `rustls-tls` missing | Pin to `reqwest = "0.12"` |
| `user.roles.map(...)` TS error | Use `(user.roles ?? []).map(...)` |
| `SiteForm as Record<string, unknown>` error | Cast `form as unknown as Record<string, unknown>` |
| Recharts `formatter` type error | `formatter={(v: unknown) => [formatCurrency(Number(v ?? 0)), "Revenue"]}` |
| `WCOrderStatus` loop variable | `status: s as WCOrderStatus` |
| `crate tauri_app_lib not found` | Use `snn_wordpress_manager_lib::run()` |

---

## 14. Security Notes

- App Password is **never** stored in localStorage or passed to JavaScript. Only stored in OS Keychain via Rust.
- Master password is **never** stored anywhere. Only the derived key (RAM only, zeroized on lock).
- The salt (`salt.bin`) is stored in the Tauri app data directory.
- A `verify.bin` (key XOR magic bytes) is used to verify the correct password on unlock without storing the password.
- HTTPS is enforced via `rustls-tls` (certificate validation on by default).
- `danger_accept_invalid_certs(false)` is explicit — do not change this.

---

## 15. WooCommerce

WooCommerce is auto-detected on site connection:
```ts
const namespaces: string[] = (restData?.namespaces as string[]) || [];
const hasWooCommerce = namespaces.includes("wc/v3");
```

WooCommerce routes only appear in the Sidebar when `site.wooEnabled === true` or `capabilities[siteId].hasWooCommerce === true`.

WooCommerce API base: `wp-json/wc/v3/`
- Products: `wp-json/wc/v3/products`
- Orders: `wp-json/wc/v3/orders`
- Customers: `wp-json/wc/v3/customers`
- Coupons: `wp-json/wc/v3/coupons`
- Reports: `wp-json/wc/v3/reports/sales`

---

## 16. Current Status (as of 15 March 2026)

### ✅ Fully Complete & Working
- All Rust backend (state, auth, keychain, HTTP commands)
- All npm + Cargo dependencies
- Tauri config files
- CSS design system + Tailwind v4
- All TypeScript types
- API client wrapper
- All Zustand stores
- All shared UI components (Button, Input, Badge, Toast, Skeleton)
- All layout components (Sidebar, Topbar, AppShell)
- All auth screens (Splash, Lock)
- All onboarding screens (Welcome, MasterPassword, SiteURL, AppPassword, ConnectionVerify)
- Dashboard screen
- Posts/Pages list + editor
- Media manager
- Comments moderation
- Users management
- Taxonomy (categories + tags)
- Site settings
- App settings
- WooCommerce: Products, Orders, Customers, Coupons, Reports
- Auto-lock hook (`useAutoLock.ts`)
- Zero TypeScript errors (`npx tsc --noEmit` exits 0)
- App builds and runs (`cargo tauri dev` launches window)

### 🔲 Potential Future Work
- Multi-site switcher improvements
- Plugin management screen (list/activate/deactivate WP plugins)
- Theme management screen
- Site health/status dashboard widget
- Export/import site backups
- Keyboard navigation (vim-style `j`/`k` in lists)
- Post block editor (currently plain textarea)
- Image optimization on upload
- Offline/cache mode
- Auto-update for the desktop app itself
