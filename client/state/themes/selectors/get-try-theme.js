import 'calypso/state/themes/init';

/**
 * The theme a logged-out visitor asked to try on a site of their own, or null.
 * @param  {Object} state Global state tree
 * @returns {?{themeId: string, styleVariation?: string, source?: string}} The request, or null.
 */
export function getTryTheme( state ) {
	return state.themes.themeTry ?? null;
}
