import { getDocumentTitleWithoutUnreadReplies } from '@automattic/zendesk-client';
import { useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useOdieAssistantContext } from '../context';

export const useUpdateDocumentTitle = () => {
	const { chat } = useOdieAssistantContext();

	useEffect( () => {
		const title = getDocumentTitleWithoutUnreadReplies();

		if ( chat.provider === 'zendesk' ) {
			document.title = __( 'Chat with support - WordPress.com' );
		}

		return () => {
			document.title = title;
		};
	}, [ chat.provider ] );
};
