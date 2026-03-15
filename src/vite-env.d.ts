/// <reference types="vite/client" />

// @wordpress packages that ship without TypeScript declaration files.
// These are declared as `any` modules so we get clean imports without
// needing @ts-ignore on every import site. Packages that DO ship their
// own types (e.g. @wordpress/components → build-types/) are NOT listed here.
declare module "@wordpress/block-editor";
declare module "@wordpress/blocks";
declare module "@wordpress/block-library";
declare module "@wordpress/data";
declare module "@wordpress/element";
declare module "@wordpress/i18n";
declare module "@wordpress/keyboard-shortcuts";
