import { getTheme } from 'calypso/state/themes/selectors/get-theme';
import { getThemeTierForTheme } from 'calypso/state/themes/selectors/get-theme-tier-for-theme';
import { isExternallyManagedTheme } from 'calypso/state/themes/selectors/is-externally-managed-theme';
import { isWpcomTheme } from 'calypso/state/themes/selectors/is-wpcom-theme';

import 'calypso/state/themes/init';

/**
 * Whether a theme can be tried on a new site ("Try this theme"): a theme WordPress.com manages,
 * free or premium. Not a partner theme, which needs a subscription, nor a community theme from
 * WordPress.org, neither of which WordPress.com builds a preview site on, nor a retired theme, which
 * a new site can't have.
 * @param  {Object} state   Global state tree
 * @param  {string} themeId Theme ID
 * @returns {boolean}        Whether the theme can be tried.
 */
export function isThemeTryable( state, themeId ) {
	return (
		isWpcomTheme( state, themeId ) &&
		! isExternallyManagedTheme( state, themeId ) &&
		getThemeTierForTheme( state, themeId )?.slug !== 'community' &&
		! getTheme( state, 'wpcom', themeId )?.retired
	);
}
