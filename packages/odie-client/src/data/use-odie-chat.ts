import { useQuery } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import wpcomRequest, { canAccessWpcomApis } from 'wpcom-proxy-request';
import { ODIE_DEFAULT_BOT_SLUG_LEGACY } from '../constants';
import { useOdieAssistantContext } from '../context';
import { generateUUID } from '../utils';
import { requestLoggedOutWpcomOdie } from './request-logged-out-wpcom-odie';
import { useCurrentSupportInteraction } from './use-current-support-interaction';
import type { OdieChat, ReturnedChat } from '../types';

/**
 * Fetch the ODIE chat from the API. Shared by `useOdieChat` and the agent endpoint's chat lookup.
 */
export const fetchOdieChat = async ( {
	botSlug,
	chatId,
	version,
	sessionId,
}: {
	botSlug: string;
	/** The chat ID or, for logged-in users, the session ID. */
	chatId: number | string | null;
	version?: string | null;
	sessionId?: string | null;
} ): Promise< OdieChat > => {
	const queryParams = new URLSearchParams( {
		page_number: '1',
		items_per_page: '30',
		include_feedback: 'true',
		...( version && { version } ),
		...( sessionId && { session_id: sessionId } ),
	} ).toString();

	const path = `/odie/chat/${ botSlug }/${ chatId }?${ queryParams }`;
	let data: ReturnedChat;

	if ( canAccessWpcomApis() ) {
		data = sessionId
			? await requestLoggedOutWpcomOdie< ReturnedChat >( path )
			: await wpcomRequest( {
					method: 'GET',
					path,
					apiNamespace: 'wpcom/v2',
				} );
	} else {
		data = await apiFetch( {
			path: `/help-center/odie/chat/${ botSlug }/${ chatId }?${ queryParams }`,
			method: 'GET',
		} );
	}

	return {
		messages: ( data.messages || [] ).map( ( message ) => ( {
			...message,
			internal_message_id: generateUUID(),
		} ) ),
		odieId: Number( data.chat_id ) || Number( chatId ) || null,
		sessionId: data.session_id,
		wpcomUserId: data.wpcom_user_id,
	};
};

/**
 * Get the ODIE chat and manage the cache to save on API calls.
 * @param chatId - The chat ID to fetch
 */
export const useOdieChat = (
	chatId: number | null,
	sessionId?: string | null,
	defaultBotSlug?: string | null
) => {
	const { version } = useOdieAssistantContext();
	const { data: supportInteraction } = useCurrentSupportInteraction();

	// Hover `ODIE_DEFAULT_BOT_SLUG_LEGACY` for more information.
	const botSlug = supportInteraction?.bot_slug || defaultBotSlug || ODIE_DEFAULT_BOT_SLUG_LEGACY;

	return useQuery< OdieChat, Error >( {
		queryKey: [ 'odie-chat', botSlug, chatId, version, sessionId ],
		queryFn: () => fetchOdieChat( { botSlug, chatId, version, sessionId } ),
		refetchOnMount: true,
		refetchOnWindowFocus: false,
		enabled: !! chatId && ( !! supportInteraction || !! sessionId ),
		staleTime: 3600, // 1 hour
	} );
};
