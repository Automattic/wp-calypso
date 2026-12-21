import { siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { getLanguageRouteParam } from '@automattic/i18n-utils';
import { makeLayout, ssrSetupLocale } from 'calypso/controller';
import { setHrefLangLinks, setLocalizedCanonicalUrl } from 'calypso/controller/localized-links';
import { serverRouter } from 'calypso/server/isomorphic-routing';
import performanceMark from 'calypso/server/lib/performance-mark';
import {
	createNotFoundError,
	getLocale,
	isNotFoundError,
	renderBuildForm,
	renderDirectory,
	renderStarter,
} from 'calypso/site-starters/controller';
import type { QueryClient } from '@tanstack/react-query';
import type { RouterContext, RouterNext } from 'calypso/site-starters/types';

// The query options retry failed requests for the client; the server answers without waiting.

/**
 * Loads the list on the server. A failed request renders an empty directory, so the page still
 * works while the endpoint is unavailable; only an unknown category is a 404.
 */
function fetchStarters( context: RouterContext, next: RouterNext ) {
	performanceMark( context, 'fetchSiteStarters' );

	const { cachedMarkup, queryClient, params } = context;

	if ( cachedMarkup ) {
		next();
		return;
	}

	queryClient
		.fetchQuery( { ...siteStartersQuery( getLocale( context ), params.category ), retry: false } )
		.then( () => next() )
		.catch( ( error ) => {
			if ( params.category && isNotFoundError( error ) ) {
				next( createNotFoundError() );
				return;
			}

			next();
		} );
}

function fetchStarter( context: RouterContext, next: RouterNext ) {
	performanceMark( context, 'fetchSiteStarter' );

	const { cachedMarkup, queryClient, params } = context;

	if ( cachedMarkup ) {
		next();
		return;
	}

	const locale = getLocale( context );

	queryClient
		.fetchQuery( { ...siteStarterQuery( locale, params.slug ), retry: false } )
		.then( ( starter ) =>
			fetchRelatedStarters( queryClient, locale, starter.categories[ 0 ]?.slug )
		)
		.then( () => next() )
		.catch( ( error ) => next( isNotFoundError( error ) ? createNotFoundError() : error ) );
}

/**
 * Loads the starters that share the starter's first category, so the related starters render on the
 * server. Without them, the page still renders and the client loads them.
 */
function fetchRelatedStarters( queryClient: QueryClient, locale: string, category?: string ) {
	if ( ! category ) {
		return;
	}

	return queryClient
		.fetchQuery( { ...siteStartersQuery( locale, category ), retry: false } )
		.catch( () => {} );
}

export default function ( router: ReturnType< typeof serverRouter > ) {
	if ( ! isEnabled( 'site-starters/directory' ) ) {
		return;
	}

	const langParam = getLanguageRouteParam();
	const head = [ ssrSetupLocale, setHrefLangLinks, setLocalizedCanonicalUrl ];

	router(
		[ `/${ langParam }/starters`, '/starters' ],
		...head,
		fetchStarters,
		renderDirectory,
		makeLayout
	);

	// Registered before the starter route, which would otherwise match `category` as a slug.
	router(
		[ `/${ langParam }/starters/category/:category`, '/starters/category/:category' ],
		...head,
		fetchStarters,
		renderDirectory,
		makeLayout
	);

	if ( isEnabled( 'site-spec/example-runs' ) ) {
		router( '/starters/build', ssrSetupLocale, renderBuildForm, makeLayout );
	}

	router(
		[ `/${ langParam }/starters/:slug`, '/starters/:slug' ],
		...head,
		fetchStarter,
		renderStarter,
		makeLayout
	);
}
