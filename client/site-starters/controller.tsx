import { isWpError } from '@automattic/api-core';
import { SiteStartersDirectory } from 'calypso/site-starters/components/directory';
import { SiteStartersNotFound } from 'calypso/site-starters/components/not-found';
import { StarterBuildForm } from 'calypso/site-starters/components/starter-build-form';
import { SiteStarterDetails } from 'calypso/site-starters/components/starter-details';
import { SiteStartersContext } from 'calypso/site-starters/context';
import { SiteStartersWrapper } from 'calypso/site-starters/wrapper';
import { getCurrentUserLocale } from 'calypso/state/current-user/selectors';
import type { NotFoundError, RouterContext, RouterNext } from 'calypso/site-starters/types';

// On the client, only the server sets `context.lang`, so the route param is the fallback.
export function getLocale( context: RouterContext ): string {
	return (
		getCurrentUserLocale( context.store.getState() ) || context.lang || context.params.lang || 'en'
	);
}

export function isNotFoundError( error: unknown ): boolean {
	return isWpError( error ) && error.statusCode === 404;
}

export function createNotFoundError(): NotFoundError {
	return Object.assign( new Error( 'Starter Not Found' ), { status: 404 as const } );
}

function renderPage( context: RouterContext, page: React.ReactNode ) {
	context.primary = (
		<SiteStartersContext.Provider
			value={ {
				locale: getLocale( context ),
				category: context.params.category,
				slug: context.params.slug,
			} }
		>
			<SiteStartersWrapper>{ page }</SiteStartersWrapper>
		</SiteStartersContext.Provider>
	);
}

export function renderDirectory( context: RouterContext, next: RouterNext ) {
	renderPage( context, <SiteStartersDirectory /> );
	next();
}

export function renderStarter( context: RouterContext, next: RouterNext ) {
	renderPage( context, <SiteStarterDetails /> );
	next();
}

export function renderBuildForm( context: RouterContext, next: RouterNext ) {
	renderPage( context, <StarterBuildForm /> );
	next();
}

export function renderNotFound( context: RouterContext, next: RouterNext ) {
	renderPage( context, <SiteStartersNotFound /> );
	next();
}
