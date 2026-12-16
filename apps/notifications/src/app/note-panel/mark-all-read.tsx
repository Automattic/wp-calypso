import {
	notificationUnreadIdsQuery,
	markAllNotificationsReadMutation,
} from '@automattic/api-queries';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
	Button,
	Modal,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Notice } from '@wordpress/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { reportRequestError } from '../../panel/helpers/log-error';
import { recordTracksEvent } from '../../panel/helpers/stats';
import getAllNotes from '../../panel/state/selectors/get-all-notes';
import getIsNoteRead from '../../panel/state/selectors/get-is-note-read';
import { useAppContext } from '../context';
import { useInboxQuery } from '../use-inbox-query';
import markAllRead from './mark-all-read-action';
import type { Note } from '../types';
import type { KeyboardEvent } from 'react';

// The most notes the server lists in one request. An account with more unread notes than this
// is shown as having "this many or more".
export const UNREAD_IDS_LIMIT = 200;

// About two screens of rows. Above it, most of what's marked hasn't been seen, so the link asks first.
export const CONFIRM_ABOVE = 20;

const getNewestNoteKey = ( state: unknown ) => {
	const [ newestNote ] = getAllNotes( state ) as Note[];
	return newestNote && `${ newestNote.id }:${ newestNote.timestamp }`;
};

/**
 * Counts the unread notes on the account, loaded or not.
 *
 * The server's list of unread notes is fetched again whenever a newer note arrives. Between
 * fetches, notes read or left unread on this device adjust the count. Until the first list
 * arrives the count is 0, since the loaded notes alone would undercount the account. While the
 * list for a newer note is on its way, or if it can't be fetched, the count says "or more":
 * marking all as read reaches up to the newest note, so it can mark notes the count missed.
 */
function useUnreadCount( linkId: string ) {
	const newestNoteKey = useInboxQuery( getNewestNoteKey );
	const { data, error, isPending, isPlaceholderData, refetch } = useQuery(
		notificationUnreadIdsQuery( UNREAD_IDS_LIMIT, linkId, newestNoteKey )
	);

	// Placeholder data disappears if the recount for a newer note fails.
	const lastUnreadIds = useRef< number[] >( [] );
	const unreadIds = data ?? lastUnreadIds.current;
	useEffect( () => {
		if ( data ) {
			lastUnreadIds.current = data;
		}
	}, [ data ] );

	useEffect( () => {
		if ( error ) {
			reportRequestError( 'load-unread-count', error );
		}
	}, [ error ] );

	const count = useInboxQuery( ( state ) => {
		const ids = new Set( unreadIds );
		( getAllNotes( state ) as Note[] ).forEach( ( note ) => {
			if ( getIsNoteRead( state, note ) ) {
				ids.delete( note.id );
			} else {
				ids.add( note.id );
			}
		} );
		return ids.size;
	} );

	return {
		count: newestNoteKey && ! isPending ? count : 0,
		hasMore: !! error || isPlaceholderData || unreadIds.length >= UNREAD_IDS_LIMIT,
		refresh: refetch,
	};
}

type MarkAllAsReadProps = {
	/** Called when the link held the focus and went away because nothing is unread any more. */
	onFocusLost?: () => void;
};

/**
 * A "Mark N as read" link that marks every unread note on the account as read. Above
 * `CONFIRM_ABOVE` notes it asks first, in a modal.
 */
export default function MarkAllAsRead( { onFocusLost }: MarkAllAsReadProps ) {
	const { client } = useAppContext();
	const linkId = useId();
	const queryClient = useQueryClient();
	const { mutateAsync } = useMutation( markAllNotificationsReadMutation( queryClient, linkId ) );
	const { count, hasMore, refresh } = useUnreadCount( linkId );
	const [ isBusy, setIsBusy ] = useState( false );
	const [ hasError, setHasError ] = useState( false );
	const [ isConfirming, setIsConfirming ] = useState( false );
	const wrapperRef = useRef< HTMLDivElement >( null );
	const refocusRef = useRef( false );
	// The modal's close button, Esc and outside click call `onRequestClose` after its exit
	// animation, so another close or a click on Mark all as read can come first. Only the first
	// one counts.
	const isConfirmingRef = useRef( false );

	const needsConfirm = hasMore || count > CONFIRM_ABOVE;

	const markAll = async ( { fromModal = false } = {} ) => {
		// The modal returns the focus to the link as it closes, after this runs.
		refocusRef.current = fromModal || !! wrapperRef.current?.contains( document.activeElement );
		setIsBusy( true );
		setHasError( false );

		const isMarked = await markAllRead( client, mutateAsync );
		if ( isMarked ) {
			await refresh();
		} else {
			refocusRef.current = false;
		}

		setHasError( ! isMarked );
		setIsBusy( false );
	};

	const handleClick = () => {
		if ( needsConfirm ) {
			setHasError( false );
			isConfirmingRef.current = true;
			setIsConfirming( true );
			return;
		}
		markAll();
	};

	const stopConfirming = () => {
		const wasConfirming = isConfirmingRef.current;
		isConfirmingRef.current = false;
		return wasConfirming;
	};

	const cancel = () => {
		if ( stopConfirming() ) {
			recordTracksEvent( 'calypso_notification_mark_all_read_cancel', {
				count,
				has_more: hasMore,
			} );
		}
	};

	const handleConfirm = () => {
		setIsConfirming( false );
		if ( stopConfirming() ) {
			markAll( { fromModal: true } );
		}
	};

	const handleCancel = () => {
		setIsConfirming( false );
		cancel();
	};

	const handleModalKeyDown = ( event: KeyboardEvent< HTMLDivElement > ) => {
		// Like the modal, ignore keys that finish a word in an input method.
		const isComposing = event.nativeEvent.isComposing || event.keyCode === 229;
		if ( event.key !== 'Escape' || isComposing ) {
			// The panel's shortcuts listen on the window and would act behind the modal. The modal
			// stops Escape itself, after this.
			event.stopPropagation();
			return;
		}
		// Esc cancels as it's pressed, so that Enter on Mark all as read during the exit animation does nothing.
		if ( ! event.defaultPrevented ) {
			cancel();
		}
	};

	// The link goes away once nothing is unread, which would drop its focus.
	useEffect( () => {
		if ( ! refocusRef.current || isBusy ) {
			return;
		}
		refocusRef.current = false;
		const { activeElement, body } = document;
		if ( count === 0 && ( ! activeElement || activeElement === body ) ) {
			onFocusLost?.();
		}
	}, [ count, isBusy, onFocusLost ] );

	const label = hasMore
		? sprintf(
				/* translators: %d is a number of notifications. The plus sign means "or more". */
				__( 'Mark <strong>%d+</strong> as read' ),
				count
			)
		: sprintf(
				/* translators: %d is the number of unread notifications. */
				_n( 'Mark <strong>%d</strong> as read', 'Mark <strong>%d</strong> as read', count ),
				count
			);

	const getQuestion = () => {
		if ( hasMore ) {
			return sprintf(
				/* translators: %d is a number of notifications. The plus sign means "or more". */
				__( 'Mark all %d+ notifications as read?' ),
				count
			);
		}
		// The count can drop to one while the modal is open. It is checked here, not left to `_n`,
		// since some languages use the singular form for 21, 31 and so on.
		if ( count === 1 ) {
			return __( 'Mark 1 notification as read?' );
		}
		return sprintf(
			/* translators: %d is the number of unread notifications, usually more than 20. */
			_n( 'Mark all %d notifications as read?', 'Mark all %d notifications as read?', count ),
			count
		);
	};

	return (
		<div ref={ wrapperRef } className="wpnc-app__mark-all-read">
			{ count > 0 && (
				<Button
					__next40pxDefaultSize
					variant="link"
					disabled={ isBusy }
					accessibleWhenDisabled
					onClick={ handleClick }
				>
					<span>{ createInterpolateElement( label, { strong: <strong /> } ) }</span>
				</Button>
			) }
			{ /* Laid out like the Dashboard's site delete modal (client/dashboard/sites/site-delete-modal);
			   the HStack matches its ButtonStack, which this app can't import, and wraps where longer
			   labels don't fit side by side. The modal returns the focus to the link as it closes. */ }
			{ isConfirming && (
				<Modal
					title={ getQuestion() }
					size="medium"
					onRequestClose={ handleCancel }
					onKeyDown={ handleModalKeyDown }
				>
					<VStack spacing={ 4 }>
						<Text as="p">
							{ __(
								'They’ll be cleared from everywhere you see notifications. This can’t be undone.'
							) }
						</Text>
						<HStack justify="flex-end" spacing={ 3 } wrap>
							<Button __next40pxDefaultSize variant="tertiary" onClick={ handleCancel }>
								{ __( 'Cancel' ) }
							</Button>
							<Button __next40pxDefaultSize variant="primary" onClick={ handleConfirm }>
								{ __( 'Mark all as read' ) }
							</Button>
						</HStack>
					</VStack>
				</Modal>
			) }
			<Notice.List>
				{ hasError && (
					<Notice.Root
						className="wpnc-app__mark-all-read-error"
						intent="error"
						politeness="assertive"
					>
						<Notice.Description>
							{ __( 'Couldn’t mark your notifications as read. Try again.' ) }
						</Notice.Description>
						<Notice.CloseIconButton onClick={ () => setHasError( false ) } />
					</Notice.Root>
				) }
			</Notice.List>
		</div>
	);
}
