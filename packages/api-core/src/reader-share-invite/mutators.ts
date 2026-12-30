import { wpcom } from '../wpcom-fetcher';
import type { SubscribeReadShareInviteParams } from './types';

export const markReadShareInviteSeen = ( code: string ): Promise< unknown > =>
	wpcom.req.post( {
		path: `/share-invite/${ encodeURIComponent( code ) }/seen`,
		apiVersion: '1.1',
	} );

export const subscribeReadShareInvite = async ( {
	code,
	blogId,
	url,
}: SubscribeReadShareInviteParams ): Promise< void > => {
	const response: { subscribed?: boolean; pending_subscription?: boolean } = await wpcom.req.post( {
		path: '/read/following/mine/new',
		apiVersion: '1.1',
		body: { blog_id: blogId, url, source: 'share-invite', share_code: code },
	} );
	if ( response?.subscribed !== true || response.pending_subscription ) {
		throw new Error( 'Subscription was not confirmed' );
	}
};
