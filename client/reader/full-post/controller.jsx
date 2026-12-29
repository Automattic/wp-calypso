import config from '@automattic/calypso-config';
import AsyncLoad from 'calypso/components/async-load';
import { trackPageLoad } from 'calypso/reader/controller-helper';

const loadReaderFullPost = () =>
	import(
		/* webpackChunkName: "async-load-calypso-blocks-reader-full-post" */ 'calypso/blocks/reader-full-post'
	);

const analyticsPageTitle = 'Reader';

const scrollTopIfNoHash = () =>
	setTimeout( () => {
		if ( typeof window !== 'undefined' && ! window.location.hash ) {
			window.scrollTo( 0, 0 );
		}
	}, 0 );

export function blogPost( context, next ) {
	const blogId = context.params.blog;
	const postId = context.params.post;
	const basePath = '/reader/blogs/:blog_id/posts/:post_id';
	const fullPageTitle = analyticsPageTitle + ' > Blog Post > ' + blogId + ' > ' + postId;

	let shareInviteCode;
	if ( config.isEnabled( 'reader/share-invite' ) && context.query.share_code ) {
		const url = new URL( window.location.href );
		const code = url.searchParams.get( 'share_code' );
		if ( code && /^[A-Za-z0-9_-]{22}$/.test( code ) ) {
			shareInviteCode = code;
		}
		url.searchParams.delete( 'share_code' );
		window.history.replaceState( window.history.state, '', url.pathname + url.search + url.hash );
	}

	let referral;
	if ( context.query.ref_blog && context.query.ref_post ) {
		referral = { blogId: context.query.ref_blog, postId: context.query.ref_post };
	}
	trackPageLoad( basePath, fullPageTitle, 'full_post' );

	context.primary = (
		<AsyncLoad
			require={ loadReaderFullPost }
			blogId={ blogId }
			postId={ postId }
			referral={ referral }
			shareInviteCode={ shareInviteCode }
			placeholder={ null }
		/>
	);

	scrollTopIfNoHash();
	next();
}

export function feedPost( context, next ) {
	const feedId = context.params.feed;
	const postId = context.params.post;
	const basePath = '/reader/feeds/:feed_id/posts/:feed_item_id';
	const fullPageTitle = analyticsPageTitle + ' > Feed Post > ' + feedId + ' > ' + postId;

	trackPageLoad( basePath, fullPageTitle, 'full_post' );

	context.primary = (
		<AsyncLoad
			require={ loadReaderFullPost }
			feedId={ feedId }
			postId={ postId }
			placeholder={ null }
		/>
	);

	scrollTopIfNoHash();
	next();
}
