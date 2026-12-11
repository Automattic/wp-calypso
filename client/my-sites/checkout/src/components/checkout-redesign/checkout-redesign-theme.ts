import type { Theme } from '@automattic/composite-checkout';

/**
 * The parts of the redesign's look that checkout's theme already controls.
 * Everything else is in style.scss.
 */
export function getCheckoutRedesignTheme( theme: Theme ): Theme {
	return {
		...theme,
		colors: {
			...theme.colors,
			discount: 'var( --studio-green-60 )',
		},
		fonts: {
			...theme.fonts,
			body: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", system-ui, sans-serif',
		},
	};
}
