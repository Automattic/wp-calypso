import './style.scss';
import config from '@automattic/calypso-config';
import page, { Context } from '@automattic/calypso-router';
import { getAnyLanguageRouteParam, getLanguageRouteParam } from '@automattic/i18n-utils';
import { addMiddleware } from 'redux-dynamic-middlewares';
import {
	makeLayout,
	redirectLoggedOut,
	redirectLoggedOutToSignup,
	render as clientRender,
	setSelectedSiteIdByOrigin,
} from 'calypso/controller';
import { RedirectRouteList, setupRedirectRoutes } from 'calypso/utils';
import {
	blogListing,
	feedDiscovery,
	feedListing,
	feedLookup,
	following,
	readA8C,
	readFollowingP2,
	redirectLoggedOutToDiscover,
	sidebar,
	blogDiscoveryByFeedId,
	siteSubscriptionsManager,
	siteSubscription,
	commentSubscriptionsManager,
	pendingSubscriptionsManager,
	setupReadRoutes,
	loadNewSubscriptionPage,
} from './controller';
import postCacheMiddleware from './data/post/middleware';
import { fourForFour } from './four-for-four/controller';
import { readerNotFound } from './lib/reader-router';
import {
	createList,
	deleteList,
	editList,
	editListItems,
	exportList,
	listListing,
} from './list/controller';
import { readerNext, requireAutomattician } from './next/controller';
import { onThisDay } from './on-this-day/controller';
import { SHELVES_RETIRED_PATH } from './shelves-retired/constants';
import { redirectMeToCurrentUser, userProfile } from './user-profile/controller';

function forceTeamA8C( context: Context, next: () => void ): void {
	context.params.team = 'a8c';
	next();
}

export async function lazyLoadDependencies(): Promise< void > {
	addMiddleware( postCacheMiddleware );
}

export default async function (): Promise< void > {
	await lazyLoadDependencies();
	setupReadRoutes();

	page(
		[ '/reader', '/reader/recent/:feed_id' ],
		redirectLoggedOutToDiscover,
		sidebar,
		setSelectedSiteIdByOrigin,
		following,
		makeLayout,
		clientRender
	);

	// On This Day
	page( '/reader/on-this-day', redirectLoggedOut, sidebar, onThisDay, makeLayout, clientRender );

	// Read followed posts one at a time, full screen. Automatticians only
	[
		'/reader/next',
		'/reader/next/feeds/:feed(\\d+)/posts/:post(\\d+)',
		'/reader/next/blogs/:blog(\\d+)/posts/:post(\\d+)',
	].forEach( ( path ) =>
		page( path, redirectLoggedOut, requireAutomattician, readerNext, makeLayout, clientRender )
	);

	if ( config.isEnabled( 'reader/four-for-four' ) ) {
		page(
			'/reader/four-for-four',
			redirectLoggedOutToSignup,
			sidebar,
			fourForFour,
			makeLayout,
			clientRender
		);
	}

	page(
		[ '/reader/new', '/reader/new/youtube', '/reader/new/tumblr', '/reader/new/substack' ],
		redirectLoggedOutToSignup,
		sidebar,
		setSelectedSiteIdByOrigin,
		loadNewSubscriptionPage,
		makeLayout,
		clientRender
	);

	// Feed stream
	page(
		'/reader/feeds/:feed_id',
		blogDiscoveryByFeedId,
		redirectLoggedOutToSignup,
		sidebar,
		feedDiscovery,
		feedListing,
		makeLayout,
		clientRender
	);

	// Blog stream
	page(
		'/reader/blogs/:blog_id',
		redirectLoggedOutToSignup,
		sidebar,
		setSelectedSiteIdByOrigin,
		blogListing,
		makeLayout,
		clientRender
	);

	// User profile
	page(
		'/reader/users/id/:user_id',
		blogDiscoveryByFeedId,
		redirectLoggedOutToSignup,
		sidebar,
		userProfile,
		makeLayout,
		clientRender
	);

	page(
		[ '/reader/users/me', '/reader/users/me/:view' ],
		redirectLoggedOutToSignup,
		redirectMeToCurrentUser
	);

	page(
		[ '/reader/users/:user_login', '/reader/users/:user_login/:view' ],
		blogDiscoveryByFeedId,
		redirectLoggedOutToSignup,
		sidebar,
		userProfile,
		makeLayout,
		clientRender
	);

	page( '/reader/feeds/lookup/*', redirectLoggedOutToSignup, feedLookup );

	// Lists
	page(
		'/reader/list/:user/:list/edit/items',
		redirectLoggedOutToSignup,
		sidebar,
		editListItems,
		makeLayout,
		clientRender
	);
	page(
		'/reader/list/:user/:list/edit',
		redirectLoggedOutToSignup,
		sidebar,
		editList,
		makeLayout,
		clientRender
	);

	page(
		'/reader/list/new',
		redirectLoggedOutToSignup,
		sidebar,
		createList,
		makeLayout,
		clientRender
	);

	page(
		'/reader/list/:user/:list/export',
		redirectLoggedOutToSignup,
		sidebar,
		exportList,
		makeLayout,
		clientRender
	);

	page(
		'/reader/list/:user/:list/delete',
		redirectLoggedOutToSignup,
		sidebar,
		deleteList,
		makeLayout,
		clientRender
	);

	page(
		[ '/reader/list/:user/:list', '/reader/list/:user/:list/:view' ],
		sidebar,
		listListing,
		makeLayout,
		clientRender
	);

	// Automattic Employee Posts
	page(
		'/reader/a8c',
		redirectLoggedOut,
		sidebar,
		forceTeamA8C,
		readA8C,
		makeLayout,
		clientRender
	);

	// new P2 Posts
	page( '/reader/p2', redirectLoggedOut, sidebar, readFollowingP2, makeLayout, clientRender );

	// Sites subscription management
	page(
		'/reader/subscriptions',
		redirectLoggedOut,
		sidebar,
		siteSubscriptionsManager,
		makeLayout,
		clientRender
	);
	page(
		'/reader/subscriptions/comments',
		redirectLoggedOut,
		sidebar,
		commentSubscriptionsManager,
		makeLayout,
		clientRender
	);
	page(
		'/reader/subscriptions/pending',
		redirectLoggedOut,
		sidebar,
		pendingSubscriptionsManager,
		makeLayout,
		clientRender
	);
	page(
		'/reader/subscriptions/:subscription_id',
		redirectLoggedOut,
		sidebar,
		siteSubscription,
		makeLayout,
		clientRender
	);
	page(
		'/reader/site/subscription/:blog_id',
		redirectLoggedOut,
		sidebar,
		siteSubscription,
		makeLayout,
		clientRender
	);

	setupReaderRedirects();
	setupSearchRedirects();
	setupShelvesRedirects();

	// Catch-all: render a 404 for unrecognized /reader/* and /read/* paths instead of
	// hanging. `readerNotFound` yields to sibling reader sections (search,
	// conversations, …) that own the path, so only truly unknown paths render the 404.
	page( '/reader/*', readerNotFound );
	page( '/read/*', readerNotFound );
}

/**
 * Reader search now lives at /discover/search. Keep the query string so
 * existing links with a search term or sort keep working.
 */
function setupSearchRedirects(): void {
	const anyLangParam = getAnyLanguageRouteParam();

	const redirectToDiscoverSearch = ( context: Context ): void => {
		const localePrefix = context.params.lang ? `/${ context.params.lang }` : '';
		const query = context.querystring ? `?${ context.querystring }` : '';
		page.redirect( `${ localePrefix }/discover/search${ query }` );
	};

	page( '/reader/search', redirectToDiscoverSearch );
	page( `/${ anyLangParam }/reader/search`, redirectToDiscoverSearch );
	page( '/recommendations', redirectToDiscoverSearch );
}

/**
 * Shelves has been retired. Old shelf links land on the Reader, which explains why.
 */
function setupShelvesRedirects(): void {
	page( [ '/reader/shelves', '/reader/shelves/*' ], () => page.redirect( SHELVES_RETIRED_PATH ) );
}

/**
 * Setup redirects for the reader routes.
 */
function setupReaderRedirects(): void {
	const langParam = getLanguageRouteParam();
	const anyLangParam = getAnyLanguageRouteParam();

	const readerRedirectsList: RedirectRouteList[] = [
		{
			path: `/${ langParam }/reader`,
			getRedirect: () => '/reader',
		},
		{
			path: `/${ anyLangParam }/reader`,
			getRedirect: () => '/reader',
		},
		// Incomplete paths that should be redirected to `/reader`
		{
			path: '/reader/following',
			getRedirect: () => '/reader',
		},
		{
			path: '/reader/blogs',
			getRedirect: () => '/reader',
		},
		{
			path: '/reader/feeds',
			getRedirect: () => '/reader',
		},
		{
			path: '/reader/blog',
			getRedirect: () => '/reader',
		},
		{
			path: '/reader/post',
			getRedirect: () => '/reader',
		},
		{
			path: '/reader/feed',
			getRedirect: () => '/reader',
		},
		// Reddit ended RSS. Old add-a-feed links land on the generic form.
		{
			path: '/reader/new/reddit',
			getRedirect: () => '/reader/new',
		},
		// Feed stream
		{
			path: '/reader/feeds/:feed_id/posts',
			regex: /^\/reader\/feeds\/([0-9]+)\/posts$/i,
			getRedirect: ( params?: Record< string, string > ) => `/reader/feeds/${ params?.feed_id }`,
		},
		// Blog stream
		{
			path: '/reader/blogs/:blog_id/posts',
			regex: /^\/reader\/blogs\/([0-9]+)\/posts$/i,
			getRedirect: ( params?: Record< string, string > ) => `/reader/blogs/${ params?.blog_id }`,
		},
	];

	setupRedirectRoutes( readerRedirectsList );
}
