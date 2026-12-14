import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { THEME_TRY_CLOSE, THEME_TRY_OPEN } from 'calypso/state/themes/action-types';
import { getThemePreviewThemeOptions } from 'calypso/state/themes/selectors/get-theme-preview-theme-options';

import 'calypso/state/themes/init';

/**
 * Asks to try a theme on a site of the visitor's own ("Try this theme"), as a logged-out visitor.
 *
 * The style variation is the one the sheet or card set in the theme preview options just before
 * the click (setThemePreviewOptions), when it was set for this theme.
 * @param {string} themeId Theme to try.
 * @param {number} [siteId] Unused: a logged-out visitor has no site. Kept for the option signature.
 * @param {string} [source] Where the visitor asked from, such as `showcase` or `showcase-sheet`.
 * @returns {Function} Action thunk.
 */
export function openTryTheme( themeId, siteId, source ) {
	return ( dispatch, getState ) => {
		const previewOptions = getThemePreviewThemeOptions( getState() );
		const styleVariation =
			previewOptions?.themeId === themeId ? previewOptions.styleVariation?.slug : undefined;

		dispatch(
			recordTracksEvent( 'calypso_themes_try_this_theme_click', {
				theme: themeId,
				style_variation: styleVariation,
				source,
			} )
		);

		dispatch( {
			type: THEME_TRY_OPEN,
			themeId,
			styleVariation,
			source,
		} );
	};
}

/**
 * Closes "Try this theme".
 * @returns {Object} Action.
 */
export function closeTryTheme() {
	return { type: THEME_TRY_CLOSE };
}
