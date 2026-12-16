import { addLocaleToPathLocaleInFront } from '@automattic/i18n-utils';

export function getStartersPath( includeLocale = true ) {
	const path = '/starters';

	return includeLocale ? addLocaleToPathLocaleInFront( path ) : path;
}

export function getCategoryPath( categorySlug: string, includeLocale = true ) {
	const path = `/starters/category/${ encodeURIComponent( categorySlug ) }`;

	return includeLocale ? addLocaleToPathLocaleInFront( path ) : path;
}

export function getStarterPath( starterSlug: string, includeLocale = true ) {
	const path = `/starters/${ encodeURIComponent( starterSlug ) }`;

	return includeLocale ? addLocaleToPathLocaleInFront( path ) : path;
}
