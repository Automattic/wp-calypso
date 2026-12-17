import { siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { getLanguageRouteParam } from '@automattic/i18n-utils';
import {
	clientRouter,
	makeLayout,
	redirectLoggedOut,
	redirectWithoutLocaleParamInFrontIfLoggedIn,
	render as clientRender,
} from 'calypso/controller/index.web';
import {
	getLocale,
	isNotFoundError,
	renderBuildForm,
	renderDirectory,
	renderNotFound,
	renderStarter,
} from 'calypso/site-starters/controller';
import type { RouterContext, RouterNext } from 'calypso/site-starters/types';

type Middleware = ( context: RouterContext, next: RouterNext ) => void;

// A failed list still renders the directory, as on the server.
function loadDirectory( context: RouterContext, next: RouterNext ) {
	context.queryClient
		.fetchQuery( siteStartersQuery( getLocale( context ) ) )
		.catch( () => {} )
		.then( () => renderDirectory( context, next ) );
}

function checkCategory( context: RouterContext, next: RouterNext ) {
	context.queryClient
		.fetchQuery( siteStartersQuery( getLocale( context ), context.params.category ) )
		.then( () => renderDirectory( context, next ) )
		.catch( ( error ) =>
			isNotFoundError( error ) ? renderNotFound( context, next ) : renderDirectory( context, next )
		);
}

function checkStarter( context: RouterContext, next: RouterNext ) {
	context.queryClient
		.fetchQuery( siteStarterQuery( getLocale( context ), context.params.slug ) )
		.then( () => {
			// Opening a starter from another page in the browser (a "More like this" card at the
			// bottom) starts at its top, as a full page load would.
			if ( ! context.init ) {
				window.scrollTo( 0, 0 );
			}
			renderStarter( context, next );
		} )
		.catch( ( error ) =>
			isNotFoundError( error ) ? renderNotFound( context, next ) : next( error )
		);
}

export default function ( router: typeof clientRouter ) {
	if ( ! isEnabled( 'site-starters/directory' ) ) {
		return;
	}

	const langParam = getLanguageRouteParam();
	const register = ( path: string, middleware: Middleware ) => {
		router(
			`/${ langParam }${ path }`,
			redirectWithoutLocaleParamInFrontIfLoggedIn,
			middleware,
			makeLayout,
			clientRender
		);
		router( path, middleware, makeLayout, clientRender );
	};

	register( '/starters', loadDirectory );
	// Registered before the starter route, which would otherwise match `category` as a slug.
	register( '/starters/category/:category', checkCategory );
	// Temporary, for Automatticians: builds from a starter until the starter page can.
	if ( isEnabled( 'site-spec/example-runs' ) ) {
		router( '/starters/build', redirectLoggedOut, renderBuildForm, makeLayout, clientRender );
	}
	register( '/starters/:slug', checkStarter );
}
