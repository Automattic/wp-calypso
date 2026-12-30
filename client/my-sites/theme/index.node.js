import { getLanguageRouteParam } from '@automattic/i18n-utils';
import { JSDOM } from 'jsdom';
import { makeLayout, ssrSetupLocale } from 'calypso/controller';
import { setHrefLangLinks, setLocalizedCanonicalUrl } from 'calypso/controller/localized-links';
import { setupPreferences } from 'calypso/controller/preferences';
import { overrideSanitizeSectionRoot } from 'calypso/lib/plugins/sanitize-section-content';
import {
	details,
	fetchThemeDetailsData,
	fetchThemeFilters,
	notFoundError,
	redirectToLowerCaseThemeSlug,
} from './controller';

export default function ( router ) {
	const langParam = getLanguageRouteParam();

	overrideSanitizeSectionRoot( new JSDOM().window );

	router( '/theme', ( { res } ) => res.redirect( '/themes' ) );
	router(
		`/${ langParam }/theme/:slug/:section(setup|support)?/:site_id?`,
		redirectToLowerCaseThemeSlug,
		ssrSetupLocale,
		setupPreferences,
		fetchThemeFilters,
		fetchThemeDetailsData,
		details,
		setHrefLangLinks,
		setLocalizedCanonicalUrl,
		makeLayout,

		// Error handlers
		notFoundError
	);
}
