import config from '@automattic/calypso-config';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_PAGE_SIZE } from 'calypso/data/marketplace/constants';
import { getESPluginsInfiniteQueryParams } from 'calypso/data/marketplace/use-es-query';
import {
	getRelatedPluginsQueryParams,
	RELATED_PLUGINS_CAROUSEL_LIST_SIZE,
	RELATED_PLUGINS_DEFAULT_LIST_SIZE,
} from 'calypso/data/marketplace/use-get-related-plugins';
import {
	getWPCOMFeaturedPluginsQueryParams,
	getWPCOMPluginsQueryParams,
	getWPCOMPluginQueryParams,
} from 'calypso/data/marketplace/use-wpcom-plugins-query';
import { decodeEntities, stripHTML } from 'calypso/lib/formatting';
import { getSiteFragment } from 'calypso/lib/route';
import wpcom from 'calypso/lib/wp';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import {
	setDocumentHeadLink,
	setDocumentHeadMeta,
	setDocumentHeadTitle,
} from 'calypso/state/document-head/actions';
import { getDocumentHeadLink, getDocumentHeadMeta } from 'calypso/state/document-head/selectors';
import { fetchPluginData as wporgFetchPluginData } from 'calypso/state/plugins/wporg/actions';
import { getPlugin as getWporgPluginSelector } from 'calypso/state/plugins/wporg/selectors';
import { receiveProductsList } from 'calypso/state/products-list/actions';
import { isMarketplaceProduct as isMarketplaceProductSelector } from 'calypso/state/products-list/selectors';
import { ALLOWED_CATEGORIES, getCategories } from './categories/use-categories';
import {
	CATEGORY_PAGE_QUERY_ARG,
	MAX_CATEGORY_PAGE,
	getCategoryName,
	getCategoryPaginationUrls,
	getCategoryTitle,
	isPaginatedCategory,
	parseCategoryPage,
} from './category-pagination';
import { UNLISTED_PLUGINS, WPBEGINNER_PLUGINS } from './constants';
import { getCategoryForPluginsBrowser } from './controller';
import { getPluginsFaqItems } from './plugins-faq';
import {
	buildPluginsStructuredData,
	getPluginIconImage,
	getPluginsBrowserDescription,
	getPluginsHomeBreadcrumbs,
} from './structured-data';

const PREFETCH_TIMEOUT = 2000;
const PREFETCH_TIMEOUT_BOTS = 10000;
const PREFETCH_TIMEOUT_ERROR = 'plugins prefetch timeout';
const RELATED_PLUGINS_PREFETCH_TIMEOUT = 1000;
const RELATED_PLUGINS_PREFETCH_TIMEOUT_BOTS = 3000;

const formatCause = ( cause ) => {
	if ( ! cause ) {
		return undefined;
	}
	// Undici surfaces connection failures as AggregateError when every attempt fails.
	if ( cause instanceof AggregateError ) {
		return cause.errors.map( String ).join( '; ' );
	}
	return String( cause );
};

function getQueryOptions( { path, lang } ) {
	const props = {
		path,
		locale: lang,
		tag: '',
	};
	return props;
}

function prefetchPluginsData( queryClient, fetchParams, infinite ) {
	const queryType = infinite ? 'prefetchInfiniteQuery' : 'prefetchQuery';

	return queryClient[ queryType ]( fetchParams );
}

const prefetchPaidPlugins = ( queryClient, options ) =>
	prefetchPluginsData(
		queryClient,
		getWPCOMPluginsQueryParams( 'all', options.search, options.tag )
	);

const prefetchPopularPlugins = ( queryClient, options ) => {
	const infinite = true;
	return prefetchPluginsData(
		queryClient,
		getESPluginsInfiniteQueryParams( { ...options, category: 'popular', infinite }, infinite ),
		true
	);
};

const prefetchCategoryPlugins = ( queryClient, options ) => {
	const infinite = true;
	return prefetchPluginsData(
		queryClient,
		getESPluginsInfiniteQueryParams( { ...options, infinite }, infinite ),
		true
	);
};

const prefetchFeaturedPlugins = ( queryClient ) =>
	prefetchPluginsData( queryClient, getWPCOMFeaturedPluginsQueryParams() );

const prefetchProductList = ( queryClient, store ) => {
	const type = 'all';

	return queryClient
		.fetchQuery( {
			queryKey: [ 'products-list', type ],
			queryFn: () => wpcom.req.get( '/products', { type } ),
		} )
		.then( ( productsList ) => {
			return store.dispatch( receiveProductsList( productsList, type ) );
		} );
};

const prefetchPlugin = async ( queryClient, store, { locale, pluginSlug } ) => {
	const isMarketplaceProduct = isMarketplaceProductSelector( store.getState(), pluginSlug );

	let data = getWporgPluginSelector( store.getState(), pluginSlug );
	if ( isMarketplaceProduct ) {
		data = await prefetchPluginsData( queryClient, getWPCOMPluginQueryParams( pluginSlug ) );
	} else if ( ! data ) {
		await store.dispatch( wporgFetchPluginData( pluginSlug, locale ) );
		data = getWporgPluginSelector( store.getState(), pluginSlug );
		if ( data?.error ) {
			// Rethrow the original error so its url/cause survive to the error log.
			throw data.error instanceof Error ? data.error : new Error( data.error );
		}
	}

	return data;
};

/**
 * Prefetch related plugins for the SSR HTML. Never rejects, so it can't block the render.
 * Bots wait longer because the markup is cached for an hour.
 * The size must match what `RelatedPlugins` requests, as it's part of the query key.
 */
const prefetchRelatedPlugins = ( queryClient, pluginSlug, isBot ) => {
	const size = config.isEnabled( 'marketplace-redesign' )
		? RELATED_PLUGINS_CAROUSEL_LIST_SIZE
		: RELATED_PLUGINS_DEFAULT_LIST_SIZE;

	let timeoutId;
	const timeout = new Promise( ( resolve ) => {
		timeoutId = setTimeout(
			resolve,
			isBot ? RELATED_PLUGINS_PREFETCH_TIMEOUT_BOTS : RELATED_PLUGINS_PREFETCH_TIMEOUT
		);
	} );

	return Promise.race( [
		prefetchPluginsData( queryClient, getRelatedPluginsQueryParams( pluginSlug, size ) ),
		timeout,
	] )
		.catch( () => {} )
		.finally( () => clearTimeout( timeoutId ) );
};

/**
 * Read the marketplace product that `prefetchPlugin` just cached.
 *
 * `prefetchPlugin` cannot hand the product back directly: it caches through
 * `queryClient.prefetchQuery`, which resolves to `undefined` by design. The
 * cache is the only place the prefetched product is readable.
 *
 * `pluginSlug` must be the same value that was passed to `prefetchPlugin`,
 * because that value builds the query key.
 * @param {Object} queryClient The react-query client holding the prefetched data
 * @param {string} pluginSlug The plugin slug used for the prefetch
 * @returns {Object|undefined} The normalized product, or undefined for a non-marketplace plugin
 */
const getPrefetchedMarketplaceProduct = ( queryClient, pluginSlug ) =>
	queryClient.getQueryData( getWPCOMPluginQueryParams( pluginSlug ).queryKey );

const prefetchTimebox = ( prefetches, context ) => {
	const pending = new Set( prefetches.map( ( { name } ) => name ) );
	const prefetchPromises = prefetches.map( ( { name, promise } ) =>
		promise.finally( () => pending.delete( name ) )
	);

	const racingPromises = [ Promise.all( prefetchPromises ) ];
	const isBot = context.res?.req?.useragent?.isBot;

	if ( config.isEnabled( 'ssr/prefetch-timebox' ) ) {
		const timeboxPromise = new Promise( ( _, reject ) =>
			setTimeout(
				reject,
				isBot ? PREFETCH_TIMEOUT_BOTS : PREFETCH_TIMEOUT,
				new Error( PREFETCH_TIMEOUT_ERROR )
			)
		);

		racingPromises.push( timeboxPromise );
	}

	return Promise.race( racingPromises ).catch( ( err ) => {
		if ( isBot ) {
			context.res.status( 504 );
		}
		context.serverSideRender = false;

		context.res.req.logger.error( {
			feature: 'calypso_ssr',
			message: err?.message,
			extra: {
				// Network-layer errors carry the request URL (see wpcom-xhr-request,
				// lib/wporg); wporg HTTP errors expose it on err.response.url.
				prefetchUrl: err?.url ?? err?.response?.url,
				prefetchCause: formatCause( err?.cause ),
				pendingPrefetches: [ ...pending ],
			},
		} );

		return err;
	} );
};

export async function fetchPlugins( context, next ) {
	const { queryClient, store, isServerSide, cachedMarkup } = context;

	if ( ! isServerSide || cachedMarkup ) {
		return next();
	}

	const options = {
		...getQueryOptions( context ),
	};

	await prefetchTimebox(
		[
			{ name: 'products-list', promise: prefetchProductList( queryClient, store ) },
			{ name: 'paid-plugins', promise: prefetchPaidPlugins( queryClient, options ) },
			{ name: 'popular-plugins', promise: prefetchPopularPlugins( queryClient, options ) },
			{ name: 'featured-plugins', promise: prefetchFeaturedPlugins( queryClient ) },
		],
		context
	);

	next();
}

const getRequestedCategoryPage = ( context ) => {
	const page = parseCategoryPage( context.query?.[ CATEGORY_PAGE_QUERY_ARG ] );
	const category = getCategoryForPluginsBrowser( context );

	return page && page <= MAX_CATEGORY_PAGE && isPaginatedCategory( category, context.params.lang )
		? page
		: null;
};

/** Redirect `?page=1` to the bare URL, point out-of-range pages at it, and SSR the rest. */
export function validateCategoryPage( context, next ) {
	const rawPage = context.query?.[ CATEGORY_PAGE_QUERY_ARG ];

	if ( ! context.isServerSide || rawPage === undefined ) {
		return next();
	}

	if ( rawPage === '1' ) {
		const url = new URL( context.originalUrl, 'https://wordpress.com' );
		url.searchParams.delete( CATEGORY_PAGE_QUERY_ARG );
		return context.res.redirect( 301, url.pathname + url.search );
	}

	// The client shows the first page, so it's canonical; skipping SSR keeps these out of the caches.
	if ( ! getRequestedCategoryPage( context ) ) {
		context.excludeSearchFromCanonicalUrl = true;
		return next();
	}

	// Calypso skips SSR for URLs with query args, so opt back in when `page` is the only one.
	if ( Object.keys( context.query ).length === 1 ) {
		context.serverSideRender = true;
	}

	next();
}

const setCategoryPaginationLinks = ( context, { page, hasNextPage } ) => {
	const { prev, next } = getCategoryPaginationUrls( {
		pathname: context.pathname,
		page,
		hasNextPage,
	} );

	const links = [
		prev && { rel: 'prev', href: new URL( prev, 'https://wordpress.com' ).href },
		next && { rel: 'next', href: new URL( next, 'https://wordpress.com' ).href },
	].filter( Boolean );

	if ( links.length ) {
		context.store.dispatch( setDocumentHeadLink( links ) );
	}
};

export async function fetchCategoryPlugins( context, next ) {
	const { queryClient, store } = context;

	if ( ! context.isServerSide ) {
		return next();
	}

	const categories = getCategories();
	const category = getCategoryForPluginsBrowser( context );

	const categoryTags = categories[ category || '' ]?.tags || [ category ];
	const tag = categoryTags.join( ',' );

	let page = getRequestedCategoryPage( context ) ?? 1;

	const options = {
		...getQueryOptions( context ),
		category,
		tag,
		// Matches the client, which lists WPBeginner's picks by slug rather than by tag.
		slugs: category === 'wpbeginner' ? WPBEGINNER_PLUGINS : undefined,
		page: page > 1 ? page : undefined,
	};

	const dataOrError = await prefetchTimebox(
		[
			{ name: 'products-list', promise: prefetchProductList( queryClient, store ) },
			{ name: 'paid-plugins', promise: prefetchPaidPlugins( queryClient, options ) },
			{ name: 'category-plugins', promise: prefetchCategoryPlugins( queryClient, options ) },
		],
		context
	);

	if ( isPaginatedCategory( category, context.params.lang ) ) {
		const { queryKey } = getESPluginsInfiniteQueryParams( { ...options, infinite: true }, true );
		const firstPage =
			dataOrError instanceof Error
				? undefined
				: queryClient.getQueryData( queryKey )?.pages?.[ 0 ]?.data;
		const total = firstPage?.total || 0;

		if ( ! firstPage ) {
			// The prefetch swallows search errors, so skip SSR rather than cache an empty page.
			context.serverSideRender = false;
		} else if ( page > 1 && total > 0 && ( page - 1 ) * DEFAULT_PAGE_SIZE >= total ) {
			// Past the last page, the client moves to the first page, so it's canonical to it.
			context.excludeSearchFromCanonicalUrl = true;
			context.serverSideRender = false;
			page = 1;
		} else if ( page > 1 && ! firstPage.results?.length ) {
			// An empty page within the total is a bad response: drop it so the next request refetches.
			queryClient.removeQueries( { queryKey, exact: true } );
			context.serverSideRender = false;
		} else {
			setCategoryPaginationLinks( context, { page, hasNextPage: !! firstPage.page_handle } );
		}
	}

	// DocumentHead also sets the title, but doesn't run when the markup comes from the cache.
	if ( ! context.query?.s ) {
		const translate = context.i18n.translate.bind( context.i18n );
		const title = getCategoryTitle( translate, getCategoryName( categories, category ), page );
		store.dispatch( setDocumentHeadTitle( title ) );
	}

	next();
}

/**
 * Mark uncurated `/plugins/browse/<term>` pages as `noindex`.
 *
 * Only the curated `ALLOWED_CATEGORIES` are intentional landing pages meant to be
 * indexed. Every other term is a tag fallthrough: each plugin links all of its
 * WordPress.org tags as `/plugins/browse/<tag>` (see plugin-details-header), which
 * generates a long tail of ~49k thin tag pages. Google crawls these and declines to
 * index them, so they pile up in Search Console's "Crawled - currently not indexed"
 * bucket. Emitting `noindex` reclassifies them into the intentional "Excluded by
 * 'noindex' tag" bucket. We deliberately keep them crawlable (no robots.txt block)
 * so Googlebot can recrawl and observe the directive.
 */
export function setBrowsePluginsNoindex( context, next ) {
	if ( ! context.isServerSide || isUserLoggedIn( context.store.getState() ) ) {
		return next();
	}

	const category = getCategoryForPluginsBrowser( context );
	const isCurated =
		!! category &&
		ALLOWED_CATEGORIES.some( ( allowed ) => allowed.toLowerCase() === category.toLowerCase() );

	if ( ! isCurated ) {
		const meta = getDocumentHeadMeta( context.store.getState() )
			// Drop any existing robots meta to avoid duplicate tags.
			.filter( ( { name } ) => name !== 'robots' )
			.concat( { name: 'robots', content: 'noindex' } );

		context.store.dispatch( setDocumentHeadMeta( meta ) );
	}

	next();
}

export async function fetchPlugin( context, next ) {
	const { queryClient, store } = context;

	if ( ! context.isServerSide ) {
		return next();
	}

	let pluginSlug;
	try {
		pluginSlug = decodeURIComponent( context.params.plugin );
	} catch {
		return next( 'route' );
	}
	if ( UNLISTED_PLUGINS.includes( pluginSlug ) ) {
		return next( 'route' );
	}

	const options = {
		...getQueryOptions( context ),
		pluginSlug: context.params?.plugin,
	};

	const dataOrError = await prefetchTimebox(
		[
			{
				// We need to have the product list before prefetchPlugin so it can determine where to fetch from.
				name: `plugin:${ pluginSlug }`,
				promise: prefetchProductList( queryClient, store ).then( () =>
					prefetchPlugin( queryClient, store, options )
				),
			},
			{
				name: 'related-plugins',
				promise: prefetchRelatedPlugins(
					queryClient,
					pluginSlug,
					!! context.res?.req?.useragent?.isBot
				),
			},
		],
		context
	);

	if ( dataOrError instanceof Error ) {
		if ( dataOrError.message !== PREFETCH_TIMEOUT_ERROR ) {
			return next( 'route' );
		}
	}

	// A retired marketplace product cannot be bought any more, so its detail page
	// is a dead end. Send the request to the plugin browser instead. The redirect
	// is temporary because a product can stop being retired.
	if ( getPrefetchedMarketplaceProduct( queryClient, options.pluginSlug )?.is_retired ) {
		// `ssrSetupLocale` has already redirected any locale that is not a
		// magnificent one, so a `lang` param here is safe to keep in the path.
		const { lang } = context.params;
		return context.res.redirect( 302, lang ? `/${ lang }/plugins` : '/plugins' );
	}

	next();
}

// Some answers are React elements with links and line breaks.
const toPlainText = ( node ) =>
	decodeEntities(
		stripHTML(
			renderToStaticMarkup( createElement( Fragment, null, node ) ).replace( /<br\s*\/?>/gi, ' ' )
		)
			.replace( /\s+/g, ' ' )
			.trim()
	);

const getPluginsFaq = ( translate ) =>
	getPluginsFaqItems( translate ).map( ( { question, answer } ) => ( {
		question: toPlainText( question ),
		answer: toPlainText( answer ),
	} ) );

const getPluginsPageStructuredData = ( context, url ) => {
	const translate = context.i18n.translate.bind( context.i18n );
	const breadcrumbs = getPluginsHomeBreadcrumbs( translate );
	const page = {
		url,
		language: context.i18n.getLocaleSlug(),
		pageType: 'CollectionPage',
		breadcrumbs,
	};

	// Not `getCategoryForPluginsBrowser`: `/plugins/booking` is a plugin page, not a category.
	const { category } = context.params;
	if ( category ) {
		const name = getCategoryTitle(
			translate,
			getCategoryName( getCategories(), category ),
			getRequestedCategoryPage( context ) ?? 1
		);
		return { ...page, name, breadcrumbs: [ ...breadcrumbs, { name, url } ] };
	}

	// Not decoded, to match the `fetchPlugin` cache keys.
	const pluginSlug = context.params.plugin;
	if ( pluginSlug ) {
		const plugin =
			getPrefetchedMarketplaceProduct( context.queryClient, pluginSlug ) ??
			getWporgPluginSelector( context.store.getState(), pluginSlug );
		if ( ! plugin?.name ) {
			return null;
		}

		return {
			...page,
			pageType: 'WebPage',
			// Same as the PluginDetails title.
			name: translate( '%(pluginName)s Plugin', {
				args: { pluginName: plugin.name },
				textOnly: true,
				context: 'Page title: Plugin detail',
			} ),
			breadcrumbs: [ ...breadcrumbs, { name: plugin.name, url } ],
			image: getPluginIconImage( plugin.icon ),
		};
	}

	return {
		...page,
		name: translate( 'Plugins' ),
		description: getPluginsBrowserDescription( translate ),
		faq: config.isEnabled( 'marketplace-redesign' ) ? getPluginsFaq( translate ) : undefined,
	};
};

/**
 * Not built in a component, since the markup can come from the cache but the head can't.
 * Must run after `setEnglishCanonicalUrl`.
 */
export function setStructuredData( context, next ) {
	if ( ! context.isServerSide || context.query?.s ) {
		return next();
	}

	const canonical = getDocumentHeadLink( context.store.getState() ).find(
		( { rel } ) => rel === 'canonical'
	);
	const page = canonical && getPluginsPageStructuredData( context, canonical.href );

	if ( page ) {
		context.structuredData = buildPluginsStructuredData( page );
	}

	next();
}

export function validatePlugin( { path, params: { plugin } }, next ) {
	const siteFragment = getSiteFragment( path );

	if (
		plugin === 'scheduled-updates' ||
		siteFragment ||
		Number.isInteger( parseInt( plugin, 10 ) )
	) {
		return next( 'route' );
	}
	next();
}

export function skipIfLoggedIn( context, next ) {
	if ( context.isLoggedIn ) {
		return next( 'route' );
	}

	next();
}
