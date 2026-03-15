/**
 * GutenbergEditor — standalone WordPress block editor component.
 *
 * Architecture follows the official WordPress headless block editor guide:
 * https://developer.wordpress.org/block-editor/how-to-guides/platform/custom-block-editor/
 *
 * Layer stack (outermost → innermost):
 *   SlotFillProvider         — @wordpress/components; required for ALL slot-fill
 *                              infrastructure (popovers, toolbars, inspector fills)
 *     BlockEditorProvider    — owns the block state; provides editor context
 *       BlockEditorKeyboardShortcuts — registers Ctrl+C/V/Z etc. (renders null)
 *       BlockTools           — wraps writing area; renders contextual block toolbar
 *         WritingFlow        — manages arrow-key navigation between blocks
 *           BlockList        — renders individual blocks
 *       BlockInspector       — block settings sidebar (must be inside Provider)
 *       Popover.Slot         — mount-point for all floating toolbars & popovers
 *
 * CSS note: all four WP stylesheets must be loaded; editor.css is commonly missed.
 *
 * Vite note: clipboard and mousetrap (CJS-only deps of @wordpress/compose) are
 * added to optimizeDeps.include in vite.config.ts to prevent the
 * "does not provide an export named 'default'" browser error.
 */

// WordPress block editor CSS — load all four; order matters
import "@wordpress/components/build-style/style.css";
import "@wordpress/block-editor/build-style/style.css";
import "@wordpress/block-library/build-style/style.css";
import "@wordpress/block-library/build-style/editor.css"; // required for block editor-specific styles

import { useState, useEffect } from "react";

// @wordpress/components ships its own TypeScript declarations (build-types/);
// no @ts-expect-error needed here.
import { SlotFillProvider, Popover } from "@wordpress/components";
// The packages below lack declaration files — covered by vite-env.d.ts module declarations.
import {
  BlockEditorProvider,
  BlockEditorKeyboardShortcuts,
  BlockInspector,
  BlockList,
  BlockTools,
  WritingFlow,
} from "@wordpress/block-editor";
import { serialize, parse } from "@wordpress/blocks";
import { registerCoreBlocks } from "@wordpress/block-library";

let blocksRegistered = false;

function ensureBlocks() {
  if (!blocksRegistered) {
    registerCoreBlocks();
    blocksRegistered = true;
  }
}

interface GutenbergEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export function GutenbergEditor({ value, onChange }: GutenbergEditorProps) {
  const [blocks, setBlocks] = useState<unknown[]>(() => {
    ensureBlocks();
    return parse(value || "");
  });

  // Sync when a different post is loaded (e.g. navigating from /posts/1/edit to /posts/2/edit)
  useEffect(() => {
    ensureBlocks();
    setBlocks(parse(value || ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally only on mount; re-parsing each keystroke would discard cursor position

  function handleChange(newBlocks: unknown[]) {
    setBlocks(newBlocks);
    onChange(serialize(newBlocks));
  }

  const editorSettings = {
    hasFixedToolbar: false,           // floating (contextual) toolbar
    bodyPlaceholder: "Start writing or type / to insert a block…",
    titlePlaceholder: "",
    templateLock: false,
    canLockBlocks: false,
    codeEditingEnabled: true,
    supportsLayout: false,            // disable layout feature; requires extra setup
    __experimentalFeatures: {
      color: {
        palette: {
          default: [],
          theme: [],
          custom: [],
        },
      },
    },
  };

  return (
    <div className="wp-gutenberg-wrapper">
      {/*
        SlotFillProvider MUST wrap everything.
        Without it: popovers (block toolbar, slash inserter, link picker) render
        into a context-less Slot and are either invisible or fire React errors.
      */}
      <SlotFillProvider>
        <BlockEditorProvider
          value={blocks}
          onInput={handleChange}
          onChange={handleChange}
          settings={editorSettings}
        >
          {/*
            Registers editor keyboard shortcuts (Ctrl+Z undo, Ctrl+C/V copy/paste,
            Tab to indent list items, etc.). Renders null — pure side-effect component.
          */}
          <BlockEditorKeyboardShortcuts />

          <div className="wp-gutenberg-layout">
            {/* ── Main editing canvas ─────────────────────────────── */}
            <div className="wp-gutenberg-canvas">
              {/*
                BlockTools renders the contextual block toolbar that floats above
                the selected block. It must wrap WritingFlow + BlockList.
              */}
              <BlockTools>
                <div className="wp-gutenberg-writing-area">
                  {/*
                    WritingFlow manages keyboard navigation (arrow keys, Enter,
                    Backspace at block boundaries). Must wrap BlockList.
                  */}
                  <WritingFlow>
                    <BlockList />
                  </WritingFlow>
                </div>
              </BlockTools>
            </div>

            {/* ── Block inspector sidebar ──────────────────────────── */}
            {/*
              BlockInspector renders the selected block's controls (e.g. color,
              typography, spacing). Must be inside BlockEditorProvider context.
            */}
            <div className="wp-gutenberg-inspector">
              <BlockInspector />
            </div>
          </div>

          {/*
            Popover.Slot is the mount-point for ALL floating UI:
            - block contextual toolbar popovers
            - slash-inserter dropdown
            - link-picker popover
            - any component that uses Popover from @wordpress/components
            Must be INSIDE BlockEditorProvider but OUTSIDE BlockTools/WritingFlow.
          */}
          <Popover.Slot />
        </BlockEditorProvider>
      </SlotFillProvider>
    </div>
  );
}
