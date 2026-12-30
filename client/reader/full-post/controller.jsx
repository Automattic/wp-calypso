import config from '@automattic/calypso-config';
import AsyncLoad from 'calypso/components/async-load';
import { trackPageLoad } from 'calypso/reader/controller-helper';
import { takeShareCode } from 'calypso/reader/share-invite/take-share-code';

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
		shareInviteCode = takeShareCode();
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
