import {
	createAnonymousPreviewSite,
	fetchAnonymousPreviewAgentPrompt,
	fetchAnonymousPreviewGuestLink,
	isWpError,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';

export const anonymousPreviewAgentPromptQuery = () =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'anonymous-preview', 'agent-prompt' ],
		queryFn: fetchAnonymousPreviewAgentPrompt,
		// The text only changes with a deploy.
		staleTime: Infinity,
		retry: false,
	} );

/** How long to keep asking while a preview sets up, which takes a few minutes at most. */
const MAX_NOT_READY_RETRIES = 100;

export const anonymousPreviewGuestLinkQuery = ( blogId: number ) =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'anonymous-preview', blogId, 'guest-link' ],
		queryFn: () => fetchAnonymousPreviewGuestLink( blogId ),
		// Each link opens once, so never keep or share one: every view asks for its own.
		staleTime: Infinity,
		gcTime: 0,
		meta: { persist: false },
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		// The server answers 409 until the preview has finished setting up.
		retry: ( failureCount, error ) =>
			isWpError( error ) && error.statusCode === 409 && failureCount < MAX_NOT_READY_RETRIES,
		retryDelay: 3000,
	} );

export const previewSiteAnonCreateMutation = () =>
	mutationOptions( {
		meta: { statId: 'preview-site-anon-create' },
		mutationFn: createAnonymousPreviewSite,
	} );
