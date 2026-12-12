import { readTeamsQuery } from '@automattic/api-queries';
import { translate } from 'i18n-calypso';
import AsyncLoad from 'calypso/components/async-load';
import { setPageTitle, trackPageLoad } from 'calypso/reader/controller-helper';
import { readerNotFound } from 'calypso/reader/lib/reader-router';
import { isAutomatticTeamMember } from 'calypso/reader/lib/teams';
import type { Context } from '@automattic/calypso-router';

const loadReaderNext = () =>
	import( /* webpackChunkName: "async-load-calypso-reader-next" */ 'calypso/reader/next' );

/**
 * Renders the Reader's 404 for anyone but Automatticians, also when the check fails.
 */
export async function requireAutomattician( context: Context, next: () => void ) {
	const data = await context.queryClient.ensureQueryData( readTeamsQuery() ).catch( () => null );
	if ( isAutomatticTeamMember( data?.teams ) ) {
		next();
		return;
	}
	readerNotFound( context, next );
}

export function readerNext( context: Context, next: () => void ) {
	trackPageLoad( '/reader/next', 'Reader > Next', 'next' );
	setPageTitle( context, translate( 'Next' ) );

	context.primary = <AsyncLoad require={ loadReaderNext } placeholder={ null } />;
	next();
}
