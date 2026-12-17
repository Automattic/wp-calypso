import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { getCurrentUserSiteCount, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { getThemePreviewThemeOptions } from 'calypso/state/themes/selectors/get-theme-preview-theme-options';
import { getThemeTierForTheme } from 'calypso/state/themes/selectors/get-theme-tier-for-theme';

import 'calypso/state/themes/init';

/**
 * Records a click on "Try this theme" or "Try in a new site". The button itself is a link to the
 * try-theme flow (getTryThemeUrl()), which makes the site.
 *
 * The style variation is the one the sheet or card set in the theme preview options just before
 * the click (setThemePreviewOptions), when it was set for this theme.
 * @param {string} themeId Theme to try.
 * @param {number} [siteId] Unused: the theme is tried on a new site. Kept for the option signature.
 * Only treatment shows the button, so the arm is always `treatment`; it is on the event so the
 * readout can read clicks and impressions (calypso_theme_try_impression) the same way.
 * @param {string} [source] Where the visitor clicked: `showcase`, `showcase-sheet` (the sheet) or
 *                          `preview` (the demo preview's top bar).
 * @returns {Function} Action thunk.
 */
// The sources the readout groups by.
const SOURCES = { 'showcase-sheet': 'sheet' };

export function recordTryThemeClick( themeId, siteId, source ) {
	return ( dispatch, getState ) => {
		const state = getState();
		const previewOptions = getThemePreviewThemeOptions( state );

		dispatch(
			recordTracksEvent( 'calypso_theme_try_click', {
				theme: themeId,
				style_variation:
					previewOptions?.themeId === themeId ? previewOptions.styleVariation?.slug : undefined,
				source: SOURCES[ source ] ?? source,
				tier: getThemeTierForTheme( state, themeId )?.slug,
				arm: 'treatment',
				is_logged_in: isUserLoggedIn( state ),
				has_sites: getCurrentUserSiteCount( state ) > 0,
			} )
		);
	};
}
