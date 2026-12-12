import { readTeamsQuery } from '@automattic/api-queries';
import { translate } from 'i18n-calypso';
import AsyncLoad from 'calypso/components/async-load';
import { setPageTitle, trackPageLoad } from 'calypso/reader/controller-helper';
import { readerNotFound } from 'calypso/reader/lib/reader-router';
import { isAutomatticTeamMember } from 'calypso/reader/lib/teams';
import { NEXT_PATH } from './paths';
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
	const { feed, blog, post } = context.params;
	let postKey;
	let route = NEXT_PATH;
	if ( feed ) {
		postKey = { feedId: Number( feed ), postId: Number( post ) };
		route = `${ NEXT_PATH }/feeds/:feed/posts/:post`;
	} else if ( blog ) {
		postKey = { blogId: Number( blog ), postId: Number( post ) };
		route = `${ NEXT_PATH }/blogs/:blog/posts/:post`;
	}

	// Going from post to post is one visit to the page. The posts have their own events.
	if ( ! context.previousPath?.startsWith( NEXT_PATH ) ) {
		trackPageLoad( route, 'Reader > Next', 'next' );
	}
	setPageTitle( context, translate( 'Next' ) );

	context.primary = (
		<AsyncLoad require={ loadReaderNext } placeholder={ null } postKey={ postKey } />
	);
	next();
}
