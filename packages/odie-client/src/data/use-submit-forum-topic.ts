import { useMutation } from '@tanstack/react-query';
import apiFetch, { type APIFetchOptions } from '@wordpress/api-fetch';
import wpcomRequest, { canAccessWpcomApis } from 'wpcom-proxy-request';
import { submitForumTopicMock } from '../utils/forum-draft-mock';
import type { ForumTopicResponse } from '../types';

export type ForumTopic = {
	subject: string;
	message: string;
	locale: string;
	/** Only set when the user chose to share their site. */
	site?: { id?: number | null; url: string };
};

const submitForumTopic = ( { subject, message, locale, site }: ForumTopic ) => {
	const data = {
		subject,
		message,
		locale,
		hide_blog_info: ! site,
		...( site && { blog_id: site.id ?? undefined, blog_url: site.url } ),
	};

	return canAccessWpcomApis()
		? wpcomRequest< ForumTopicResponse >( {
				path: '/help/forum/new',
				apiNamespace: 'wpcom/v2',
				method: 'POST',
				body: data,
			} )
		: apiFetch< ForumTopicResponse >( {
				global: true,
				path: '/help-center/forum/new',
				method: 'POST',
				data,
			} as APIFetchOptions< true > );
};

/**
 * Posts a topic to the public forums.
 * @param options - The options.
 * @param options.isMock - Whether to pretend to post, for demos.
 * @param options.onSuccess - Called once posted, even if the component is gone by then.
 * @param options.onError - Called when it can't be posted, even if the component is gone by then.
 * @returns useMutation return object.
 */
export const useSubmitForumTopic = ( {
	isMock = false,
	onSuccess,
	onError,
}: {
	isMock?: boolean;
	onSuccess: ( response: ForumTopicResponse ) => void;
	onError: () => void;
} ) =>
	useMutation( {
		onSuccess,
		onError,
		mutationFn: async ( topic: ForumTopic ) => {
			const response = await ( isMock ? submitForumTopicMock() : submitForumTopic( topic ) );
			if ( ! response?.success ) {
				throw new Error( 'The forum topic was not created.' );
			}
			return response;
		},
	} );
