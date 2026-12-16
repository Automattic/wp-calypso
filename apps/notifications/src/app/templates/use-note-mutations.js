import { notificationCommentMutation, notificationLikeMutation } from '@automattic/api-queries';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { reportRequestError } from '../../panel/helpers/log-error';
import { getReferenceId } from '../../panel/helpers/notes';
import { recordTracksEvent } from '../../panel/helpers/stats';
import bumpStat from '../../panel/state/notes/utils/bump-stat';
import { useAppContext } from '../context';
import { approveNote, hideNote, likeNote } from '../inbox-cache';

function commentTarget( note ) {
	return { siteId: getReferenceId( note, 'site' ), commentId: getReferenceId( note, 'comment' ) };
}

export function useApproveNote( note ) {
	const { client } = useAppContext();
	const { mutateAsync } = useMutation( notificationCommentMutation() );
	return async ( approved ) => {
		approveNote( note.id, approved );
		bumpStat( approved ? 'unapprove-comment' : 'approve-comment' );
		recordTracksEvent( 'calypso_notification_note_' + ( approved ? 'approve' : 'unapprove' ), {
			note_type: note.type,
		} );
		try {
			await mutateAsync( {
				...commentTarget( note ),
				status: approved ? 'approved' : 'unapproved',
			} );
		} catch ( error ) {
			reportRequestError( 'approve', error );
		}
		client?.getNote( note.id );
	};
}

export function useLikeNote( note ) {
	const { client } = useAppContext();
	const target = { ...commentTarget( note ), postId: getReferenceId( note, 'post' ) };
	const { mutate } = useMutation( {
		...notificationLikeMutation( target ),
		mutationKey: [ 'notifications', 'like', note.id ],
		onError: ( error ) => reportRequestError( 'like', error ),
		onSettled: () => {
			client?.getNote( note.id );
		},
	} );
	return ( liked ) => {
		likeNote( note.id, liked );
		const type = target.commentId ? 'comment' : 'post';
		bumpStat( `${ liked ? 'unlike' : 'like' }-${ type }` );
		recordTracksEvent( 'calypso_notification_note_' + ( liked ? 'like' : 'unlike' ), {
			note_type: type,
		} );
		mutate( liked );
	};
}

export function useRemoveNote( note, goBack ) {
	const queryClient = useQueryClient();
	const mutationKey = [ 'notifications', 'remove', note.id ];
	const isBusy = useIsMutating( { mutationKey } ) > 0;
	const { mutateAsync } = useMutation( {
		...notificationCommentMutation(),
		mutationKey,
	} );

	const remove = async ( status ) => {
		if ( queryClient.isMutating( { mutationKey } ) ) {
			return;
		}
		bumpStat( `${ status }-comment` );
		recordTracksEvent( 'calypso_notification_note_' + status, { note_type: note.type } );
		try {
			await mutateAsync( { ...commentTarget( note ), status } );
		} catch ( error ) {
			reportRequestError( status, error );
			return;
		}
		hideNote( note.id );
		goBack();
	};
	return { isBusy, remove };
}
