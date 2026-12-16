import { notificationReadStatusMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { bell } from '@wordpress/icons';
import { markUnread } from '../../shared/read-status';
import { useAppContext } from '../context';
import { inboxData } from '../inbox-cache';
import type { Note } from '../types';

const MarkUnreadButton = ( { note, goBack }: { note: Note; goBack: () => void } ) => {
	const { mutateAsync } = useMutation( notificationReadStatusMutation( note.id ) );
	const { client, features } = useAppContext();

	if ( ! features.markAsUnread ) {
		return null;
	}

	const handleMarkUnread = () => {
		markUnread(
			note,
			client,
			( read: boolean ) =>
				read ? inboxData.readNote( note.id ) : inboxData.unreadNote( note.id ),
			( done: ( error: unknown, response?: unknown ) => void ) =>
				mutateAsync( false ).then( ( response ) => done( null, response ), done )
		);
		goBack();
	};

	return (
		<Button
			size="small"
			className="wpnc__mark-unread"
			icon={ bell }
			label={ __( 'Mark as unread' ) }
			onClick={ handleMarkUnread }
		/>
	);
};

export default MarkUnreadButton;
