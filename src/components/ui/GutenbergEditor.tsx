// WordPress block editor CSS
import "@wordpress/components/build-style/style.css";
import "@wordpress/block-editor/build-style/style.css";
import "@wordpress/block-library/build-style/style.css";
import "@wordpress/block-library/build-style/editor.css";

import { useState, useEffect } from "react";

import { SlotFillProvider, Popover } from "@wordpress/components";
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

  useEffect(() => {
    ensureBlocks();
    setBlocks(parse(value || ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleChange(newBlocks: unknown[]) {
    setBlocks(newBlocks);
    onChange(serialize(newBlocks));
  }

  const editorSettings = {
    hasFixedToolbar: false,
    bodyPlaceholder: "Start writing or type / to insert a block…",
    titlePlaceholder: "",
    templateLock: false,
    canLockBlocks: false,
    codeEditingEnabled: true,
    supportsLayout: false,
    __experimentalFeatures: {
      color: {
        palette: { default: [], theme: [], custom: [] },
      },
    },
  };

  return (
    <div className="wp-gutenberg-wrapper">
      <SlotFillProvider>
        <BlockEditorProvider
          value={blocks}
          onInput={handleChange}
          onChange={handleChange}
          settings={editorSettings}
        >
          <BlockEditorKeyboardShortcuts />
          <div className="wp-gutenberg-layout">
            <div className="wp-gutenberg-canvas">
              <BlockTools>
                <div className="wp-gutenberg-writing-area">
                  <WritingFlow>
                    <BlockList />
                  </WritingFlow>
                </div>
              </BlockTools>
            </div>
            <div className="wp-gutenberg-inspector">
              <BlockInspector />
            </div>
          </div>
          <Popover.Slot />
        </BlockEditorProvider>
      </SlotFillProvider>
    </div>
  );
}
