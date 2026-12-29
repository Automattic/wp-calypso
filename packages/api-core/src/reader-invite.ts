import { addQueryArgs } from '@wordpress/url';
import { wpcom } from './wpcom-fetcher';

export interface ReadShareInviteRequest {
	code: string;
	blogId: number;
	postId: number;
}

export type ReadShareInviteResponse =
	| { eligible: false }
	| {
			eligible: true;
			signed_in: boolean;
			sharer: { display_name: string; avatar_url: string };
			blog: { ID: number; name: string; URL: string };
	  };

export const fetchReadShareInvite = ( {
	code,
	blogId,
	postId,
}: ReadShareInviteRequest ): Promise< ReadShareInviteResponse > =>
	wpcom.req.get( {
		path: addQueryArgs( `/share-invite/${ encodeURIComponent( code ) }`, {
			blog_id: blogId,
			post_id: postId,
		} ),
		apiVersion: '1.1',
	} );

export const markReadShareInviteSeen = ( code: string ): Promise< unknown > =>
	wpcom.req.post( {
		path: `/share-invite/${ encodeURIComponent( code ) }/seen`,
		apiVersion: '1.1',
	} );

export const subscribeReadShareInvite = async ( {
	code,
	blogId,
	url,
}: {
	code: string;
	blogId: number;
	url: string;
} ): Promise< void > => {
	const response: { subscribed?: boolean; pending_subscription?: boolean } = await wpcom.req.post( {
		path: '/read/following/mine/new',
		apiVersion: '1.1',
		body: { blog_id: blogId, url, source: 'share-invite', share_code: code },
	} );
	if ( response?.subscribed !== true || response.pending_subscription ) {
		throw new Error( 'Subscription was not confirmed' );
	}
};
