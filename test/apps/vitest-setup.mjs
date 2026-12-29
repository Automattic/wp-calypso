import '@testing-library/jest-dom/vitest';
import '../packages/resize-observer.mjs';

globalThis.crypto.randomUUID = () => 'fake-uuid';

// JSDOM implements `CSS.escape` but not `CSS.supports`, which Ariakit calls for
// feature detection. Report everything as unsupported so it takes its fallbacks.
globalThis.CSS = { ...globalThis.CSS, supports: () => false };
