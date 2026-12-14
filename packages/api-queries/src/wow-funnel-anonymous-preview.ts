import { createAnonymousPreviewSite, fetchAnonymousPreviewAgentPrompt } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';

export const anonymousPreviewAgentPromptQuery = () =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'anonymous-preview', 'agent-prompt' ],
		queryFn: fetchAnonymousPreviewAgentPrompt,
		// The text only changes with a deploy.
		staleTime: Infinity,
		retry: false,
	} );

export const previewSiteAnonCreateMutation = () =>
	mutationOptions( {
		meta: { statId: 'preview-site-anon-create' },
		mutationFn: createAnonymousPreviewSite,
	} );
