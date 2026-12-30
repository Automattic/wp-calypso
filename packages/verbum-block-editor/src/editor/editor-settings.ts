/**
 * Gutenberg Editor Settings
 * @see https://github.com/WordPress/gutenberg/blob/trunk/packages/block-editor/src/store/defaults.js
 */

/**
 * An absolute URL: the comment form loads this script with `import()`, which leaves webpack's
 * automatic public path pointing at the post. Left-to-right even for RTL comments, because the
 * production RTL build loses Gutenberg's `rtl:ignore` comments and flips explicit alignment.
 */
export const CANVAS_STYLES_URL = `https://widgets.wp.com/verbum-block-editor/block-editor-canvas.css?ver=${ VERBUM_CACHE_BUSTER }`;

export function editorSettings( isRTL: boolean ) {
	return {
		disableCustomColors: false,
		disableCustomFontSizes: false,
		disablePostFormats: true,
		isDistractionFree: false,
		isRTL,
		autosaveInterval: 60,
		codeEditingEnabled: false,
		bodyPlaceholder: 'Leave a comment',
		supportsLayout: false,
		colors: [],
		fontSizes: [],
		imageDefaultSize: 'medium',
		imageSizes: [],
		imageEditing: false,
		hasFixedToolbar: true,
		maxWidth: 580,
		allowedBlockTypes: true,
		maxUploadFileSize: 0,
		allowedMimeTypes: null,
		canLockBlocks: false,
		enableOpenverseMediaCategory: false,
		clearBlockSelection: false,
		__experimentalCanUserUseUnfilteredHTML: false,
		__experimentalBlockDirector: false,
		__mobileEnablePageTemplates: false,
		__experimentalBlockPatterns: [],
		__experimentalBlockPatternCategories: [],
		__unstableGalleryWithImageBlocks: false,
		isPreviewMode: false,
		blockInspectorAnimation: {},
		generateAnchors: false,
		gradients: [],
		// Linked from the head so the canvas renders only once its styles have loaded.
		__unstableResolvedAssets: {
			styles: `<link rel="stylesheet" href="${ CANVAS_STYLES_URL }">`,
			scripts: '',
		},
		__experimentalFeatures: {
			typography: {
				textAlign: true,
			},
		},
	};
}
