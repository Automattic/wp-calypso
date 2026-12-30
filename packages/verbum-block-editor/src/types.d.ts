declare module '@wordpress/format-library/build-module/default-formats' {
	import { type NamedFormatConfiguration } from '@wordpress/rich-text';

	const formats: NamedFormatConfiguration[];

	export default formats;
}
declare const VERBUM_CACHE_BUSTER: string;

declare module '@wordpress/block-library/build-module/*' {
	import { Block } from '@wordpress/blocks';

	const block: Block;

	export = block;
}
declare module '@wordpress/block-editor/build-module/components/iframe/get-compatibility-styles' {
	export const getCompatibilityStyles: () => Array< HTMLStyleElement >;
}
