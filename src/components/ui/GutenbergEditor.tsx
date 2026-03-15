/**
 * GutenbergEditor — standalone WordPress block editor component.
 * Uses @wordpress/block-editor + @wordpress/block-library to render
 * a full Gutenberg editing experience that outputs serialized WP block HTML.
 */

// WordPress block editor CSS — scoped via .wp-gutenberg-wrapper
import "@wordpress/block-editor/build-style/style.css";
import "@wordpress/components/build-style/style.css";
import "@wordpress/block-library/build-style/style.css";

import { useState, useEffect } from "react";
// @ts-expect-error — @wordpress packages ship CommonJS without perfect ESM types for React 19
import { BlockEditorProvider, BlockList, BlockTools, WritingFlow } from "@wordpress/block-editor";
// @ts-expect-error
import { serialize, parse } from "@wordpress/blocks";
// @ts-expect-error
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

  // Sync external value changes (e.g. when a new post loads)
  useEffect(() => {
    ensureBlocks();
    setBlocks(parse(value || ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // only on initial mount; don't re-parse on every keystroke

  function handleChange(newBlocks: unknown[]) {
    setBlocks(newBlocks);
    onChange(serialize(newBlocks));
  }

  const editorSettings = {
    hasFixedToolbar: false,
    bodyPlaceholder: "Start writing or type / to insert a block…",
    titlePlaceholder: "",
    __experimentalFeatures: {
      color: {
        palette: {
          default: [],
          theme: [],
          custom: [],
        },
      },
    },
    __experimentalSetIsInserterOpened: undefined,
    templateLock: false,
    canLockBlocks: false,
    codeEditingEnabled: true,
    supportsLayout: true,
  };

  return (
    <div className="wp-gutenberg-wrapper">
      <BlockEditorProvider
        value={blocks}
        onInput={handleChange}
        onChange={handleChange}
        settings={editorSettings}
      >
        <BlockTools>
          <div className="wp-block-editor-writing-area">
            <WritingFlow>
              <BlockList />
            </WritingFlow>
          </div>
        </BlockTools>
      </BlockEditorProvider>
    </div>
  );
}
