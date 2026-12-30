import { addQueryArgs } from '@wordpress/url';
import { wpcom } from '../wpcom-fetcher';
import type { ReadShareInviteRequest, ReadShareInviteResponse } from './types';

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
