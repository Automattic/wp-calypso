// jsdom has no `ResizeObserver`. It has no layout either, so this one never reports a size.
globalThis.ResizeObserver = class ResizeObserver {
	observe() {}
	unobserve() {}
	disconnect() {}
};
