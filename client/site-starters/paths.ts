import { addLocaleToPath, addLocaleToPathLocaleInFront } from '@automattic/i18n-utils';

export function getStarterBuildPath( ref: 'starters' | 'starters-build', locale = 'en' ) {
	const path = '/setup/ai-site-builder-spec/site-spec';
	return `${ locale === 'en' ? path : addLocaleToPath( path, locale ) }?ref=${ ref }`;
}

export function getStartersPath( includeLocale = true ) {
	const path = '/starters';

	return includeLocale ? addLocaleToPathLocaleInFront( path ) : path;
}

export function getCategoryPath( categorySlug: string, includeLocale = true ) {
	const path = `/starters/category/${ encodeURIComponent( categorySlug ) }`;

	return includeLocale ? addLocaleToPathLocaleInFront( path ) : path;
}

/**
 * Whether a path is one starter's page (`/starters/:slug`, with or without a locale in front), not
 * the gallery or a category.
 */
export function isStarterPagePath( path?: string | null ): boolean {
	return /(^|\/)starters\/(?!category(\/|$))[^/?#]+\/?$/.test(
		( path ?? '' ).split( /[?#]/ )[ 0 ]
	);
}

export function getStarterPath( starterSlug: string, includeLocale = true ) {
	const path = `/starters/${ encodeURIComponent( starterSlug ) }`;

	return includeLocale ? addLocaleToPathLocaleInFront( path ) : path;
}
