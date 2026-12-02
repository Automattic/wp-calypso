import { getLanguageRouteParam } from '@automattic/i18n-utils';
import { JSDOM } from 'jsdom';
import { makeLayout, ssrSetupLocale } from 'calypso/controller';
import { setEnglishCanonicalUrl } from 'calypso/controller/localized-links';
import { setupPreferences } from 'calypso/controller/preferences';
import { overrideSanitizeSectionRoot } from 'calypso/lib/plugins/sanitize-section-content';
import { browsePlugins, browsePluginsOrPlugin } from './controller';
import {
	fetchPlugins,
	fetchCategoryPlugins,
	fetchPlugin,
	validateCategoryPage,
	validatePlugin,
	skipIfLoggedIn,
	setBrowsePluginsNoindex,
	setStructuredData,
} from './controller-logged-out';

export default function ( router ) {
	const langParam = getLanguageRouteParam();

	overrideSanitizeSectionRoot( new JSDOM().window );

	router(
		[ `/${ langParam }/plugins` ],
		skipIfLoggedIn,
		ssrSetupLocale,
		setupPreferences,
		fetchPlugins,
		setEnglishCanonicalUrl,
		setStructuredData,
		browsePlugins,
		makeLayout
	);

	router(
		`/${ langParam }/plugins/browse/:category`,
		skipIfLoggedIn,
		validateCategoryPage,
		ssrSetupLocale,
		setupPreferences,
		fetchCategoryPlugins,
		setEnglishCanonicalUrl,
		setStructuredData,
		setBrowsePluginsNoindex,
		browsePlugins,
		makeLayout
	);

	router(
		`/${ langParam }/plugins/:plugin`,
		skipIfLoggedIn,
		validatePlugin,
		ssrSetupLocale,
		setupPreferences,
		fetchPlugin,
		setEnglishCanonicalUrl,
		setStructuredData,
		browsePluginsOrPlugin,
		makeLayout
	);

	router( [ `/${ langParam }/plugins`, `/${ langParam }/plugins/*` ], ssrSetupLocale );
}
