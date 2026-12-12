import { translate } from 'i18n-calypso';
import AsyncLoad from 'calypso/components/async-load';
import { setPageTitle, trackPageLoad } from 'calypso/reader/controller-helper';
import { NEXT_PATH } from './paths';
import type { Context } from '@automattic/calypso-router';

const loadReaderNext = () =>
	import( /* webpackChunkName: "async-load-calypso-reader-next" */ 'calypso/reader/next' );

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
