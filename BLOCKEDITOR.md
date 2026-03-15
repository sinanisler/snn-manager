# Block Editor — Implementation Notes

> **Reference for any dev (or agent) touching `GutenbergEditor.tsx`.**
> Living doc — update whenever something is discovered.

---

## 1. What we built

A headless WordPress block editor embedded inside the native Tauri desktop app.
It outputs serialized WP block HTML (the `<!-- wp:paragraph -->…<!-- /wp:paragraph -->` format)
that is stored in `post.content` via the WP REST API, exactly as a real WordPress site would.

**File:** `src/components/ui/GutenbergEditor.tsx`
**Used by:** `src/modules/posts/PostEditor.tsx` (when `blockEditorMode === true`)

---

## 2. Architecture — Layer Stack

```
SlotFillProvider           (@wordpress/components)
  BlockEditorProvider      (@wordpress/block-editor)
    BlockEditorKeyboardShortcuts   — Ctrl+C/V/Z/A etc. (renders null)
    <div.wp-gutenberg-layout>
      <div.wp-gutenberg-canvas>
        BlockTools               — contextual block toolbar host
          <div.wp-gutenberg-writing-area>
            WritingFlow          — arrow-key navigation between blocks
              BlockList          — renders each block
          </div>
      </div>
      <div.wp-gutenberg-inspector>
        BlockInspector           — block settings sidebar
      </div>
    </div>
    Popover.Slot                 — mount-point for ALL floating UI
```

### Why `BlockCanvas` does NOT work here (React 19 + Tauri)

`BlockCanvas` renders blocks inside an **iframe** with its own `document`. React 19 added automatic hoisting of `<style>` and `<link>` tags (singleton hoisting). When block CSS is injected, React looks for `document.body` inside the iframe document — but the iframe hasn't fully initialized yet → crash:

```
Error: React expected a <body> element (document.body) to exist in the Document
```

**Fix:** Use `BlockTools > div > WritingFlow > BlockList` (no iframe). This is the headless pattern from the WordPress custom block editor guide and works correctly with React 19.

---

## 3. Block Registration

```ts
import { registerCoreBlocks } from "@wordpress/block-library";

let blocksRegistered = false;

function ensureBlocks() {
  if (!blocksRegistered) {
    registerCoreBlocks();
    blocksRegistered = true;
  }
}
```

- **Must be called once** before `parse()` is used — otherwise no blocks are recognized.
- The `blocksRegistered` guard prevents double-registration errors if the component re-mounts.
- Called in both the initial `useState` initializer and the mount `useEffect`.

---

## 4. Serialization / Deserialization

```ts
import { serialize, parse } from "@wordpress/blocks";

// WP REST API → blocks state
const blocks = parse(post.content.raw);

// blocks state → WP REST API
const html = serialize(blocks);
```

- `parse` takes raw WP block HTML → `BlockInstance[]`
- `serialize` takes `BlockInstance[]` → WP block HTML
- Always use `content.raw` from the REST API (request with `?context=edit`), not `content.rendered`

---

## 5. Required CSS Imports (ALL FOUR)

```ts
import "@wordpress/components/build-style/style.css";      // component base styles
import "@wordpress/block-editor/build-style/style.css";    // block editor chrome
import "@wordpress/block-library/build-style/style.css";   // front-end block styles
import "@wordpress/block-library/build-style/editor.css";  // ← EASY TO FORGET; editor-specific block styles
```

Missing `editor.css` causes blocks to render with broken layout (e.g. image block shows no margins, list block loses bullets).

---

## 6. Vite Configuration — The clipboard.js Crash

### The error
```
The requested module '/node_modules/clipboard/dist/clipboard.js' does not provide an export named 'default'
```

### Root cause
- `clipboard` is a **CJS-only** package (no `module` field, no ESM exports).
- `@wordpress/compose` imports `clipboard` with `import Clipboard from "clipboard"` (default import).
- All `@wordpress/*` packages are in `optimizeDeps.exclude` (to avoid the optimizer crashing on circular deps).
- When a package is excluded, Vite also skips its transitive deps → `clipboard` never gets esbuild's CJS→ESM conversion → browser receives raw CJS → no `default` export.

### Fix in `vite.config.ts`
```ts
optimizeDeps: {
  include: [
    "react-is",
    "recharts",
    "rungen",
    "@wordpress/block-editor",
    "@wordpress/blocks",
    "@wordpress/block-library",
    "@wordpress/components",
    "@wordpress/compose",
    "@wordpress/data",
    "@wordpress/element",
    "@wordpress/i18n",
    "@wordpress/keyboard-shortcuts",
  ],
  // No exclude — esbuild pre-bundles everything in one pass, resolving all
  // CJS transitive deps (clipboard, mousetrap, use-sync-external-store, etc.)
  // automatically. This permanently ends the whack-a-mole CJS export errors.
}
```

**Rule:** Put all `@wordpress/*` in `include`, never `exclude`. esbuild handles circular deps fine when packages are explicitly included. The old `exclude` approach meant Vite served them as raw files from `node_modules`, which broke CJS transitive deps one by one.

---

## 7. TypeScript — Module Declarations

`@wordpress/components` ships its own types at `build-types/` (declared via `"types": "build-types"` in package.json).

These packages have **no type declarations** and must be declared in `src/vite-env.d.ts`:

```ts
declare module "@wordpress/block-editor";
declare module "@wordpress/blocks";
declare module "@wordpress/block-library";
declare module "@wordpress/data";
declare module "@wordpress/element";
declare module "@wordpress/i18n";
declare module "@wordpress/keyboard-shortcuts";
```

These give them an implicit `any` type, which is perfectly fine — we don't need type-safety inside the WP block system, just clean imports.

**Do not use `@ts-expect-error` on multi-line imports** — TypeScript attributes the error to the closing `} from "..."` line, not to the comment line, so `@ts-expect-error` on the `import {` line is flagged as "unused" even though it's needed.

---

## 8. Editor Settings Object

```ts
const editorSettings = {
  hasFixedToolbar: false,       // false = floating, contextual toolbar
  bodyPlaceholder: "Start writing or type / to insert a block…",
  titlePlaceholder: "",
  templateLock: false,
  canLockBlocks: false,
  codeEditingEnabled: true,
  supportsLayout: false,        // true requires extra store setup; keep false
  __experimentalFeatures: {
    color: { palette: { default: [], theme: [], custom: [] } },
  },
};
```

`supportsLayout: true` requires the `core/editor` store to be registered, which is part of `@wordpress/editor` (not `@wordpress/block-editor`). Keep it `false` unless you add the full `@wordpress/editor` stack.

---

## 9. Known Limitations / Future Work

| Limitation | Notes |
|-----------|-------|
| Media upload in editor | Block editor can insert media, but upload requires integration with the WP media library via `MediaUpload` slot — needs additional `mediaUpload` setting in `editorSettings`. |
| Undo/redo history | `@wordpress/block-editor` has built-in undo via its store (`core/block-editor`), but it's isolated to the editor instance. Not integrated with `@wordpress/undo-manager`. |
| No `@wordpress/editor` layer | We use raw `@wordpress/block-editor` only. This means no post title, post status, revision history within the editor. These are managed by `PostEditor.tsx` externally. |
| `supportsLayout: false` | Disables block layout controls (wide/full width alignment). Can be enabled by registering `core/editor` store. |
| Patterns / reusable blocks | Not available — requires `@wordpress/patterns` and a site connection for synced patterns. |
| Inspector sidebar always visible | No toggle currently. Could be added via a state variable + button in `PostEditor.tsx`. |

---

## 10. Dependency Map

```
GutenbergEditor.tsx
├── @wordpress/block-editor     (BlockEditorProvider, BlockEditorKeyboardShortcuts,
│                                BlockInspector, BlockList, BlockTools, WritingFlow)
├── @wordpress/blocks           (serialize, parse)
├── @wordpress/block-library    (registerCoreBlocks)
└── @wordpress/components       (SlotFillProvider, Popover)
    └── @wordpress/compose      → clipboard, mousetrap (CJS-only, bundled by esbuild
                                  automatically because @wordpress/* are in optimizeDeps.include)
```

---

## 11. Official References

- [WordPress headless block editor guide](https://developer.wordpress.org/block-editor/how-to-guides/platform/custom-block-editor/)
- [@wordpress/block-editor package reference](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-block-editor/)
- [@wordpress/components package reference](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-components/)
- [WordPress package modularity explanation](https://developer.wordpress.org/block-editor/explanations/architecture/modularity/)
- [Vite dep pre-bundling docs](https://vite.dev/guide/dep-pre-bundling.html) — `optimizeDeps.include` / `exclude` behavior
