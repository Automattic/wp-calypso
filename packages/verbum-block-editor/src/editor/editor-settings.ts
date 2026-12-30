/**
 * Gutenberg Editor Settings
 * @see https://github.com/WordPress/gutenberg/blob/trunk/packages/block-editor/src/store/defaults.js
 */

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
		// An absolute URL: the comment form loads this script with `import()`, which leaves webpack's
		// automatic public path pointing at the post.
		__unstableResolvedAssets: {
			styles: `<link rel="stylesheet" href="https://widgets.wp.com/verbum-block-editor/block-editor-canvas${
				isRTL ? '.rtl' : ''
			}.css?ver=${ VERBUM_CACHE_BUSTER }">`,
			scripts: '',
		},
		__experimentalFeatures: {
			typography: {
				textAlign: true,
			},
		},
	};
}
