import {
	notificationPageQuery,
	notificationQuery,
	notificationReadStatusMutation,
	markNotificationPostSeenMutation,
	markNotificationsSeenMutation,
} from '@automattic/api-queries';
import { wpcom, setProvider } from './provider';
import { queryClient as client, getRevision, resetQueryClient } from './query-client';

export { wpcom };

export const init = ( provider ) => {
	if ( provider !== wpcom() ) {
		setProvider( provider );
		resetQueryClient();
	}
	return provider;
};

function get( options, callback ) {
	const owner = client;
	const request = owner.fetchQuery( options );
	if ( ! callback ) {
		return request;
	}
	return request.then(
		( data ) => owner === client && callback( null, data ),
		( error ) => owner === client && callback( error )
	);
}

export const fetchNote = ( noteId, query, callback ) =>
	get( notificationQuery( noteId, query, getRevision() ), callback );

export const listNotes = ( query, callback ) =>
	get( notificationPageQuery( query, getRevision() ), callback );

function mutate( options, variables ) {
	const owner = client;
	return owner
		.getMutationCache()
		.build( owner, {
			...options,
			mutationFn: ( ...args ) => {
				if ( owner === client ) {
					return options.mutationFn( ...args );
				}
			},
		} )
		.execute( variables );
}

export const markReadStatus = ( noteId, isRead, callback ) => {
	const owner = client;
	return mutate( notificationReadStatusMutation( noteId ), isRead ).then(
		( data ) => {
			if ( owner === client ) {
				callback?.( null, data );
			}
		},
		( error ) => {
			if ( owner === client ) {
				callback?.( error );
			}
		}
	);
};

export const isReadStatusPending = ( noteId ) =>
	!! client.isMutating( {
		mutationKey: notificationReadStatusMutation( noteId ).mutationKey,
	} );

export const markPostAsSeen = ( blogId, postId ) =>
	mutate( markNotificationPostSeenMutation(), { blogId, postId } );

export const sendLastSeenTime = ( time ) => mutate( markNotificationsSeenMutation(), time );

export const subscribeToNoteStream = ( callback ) => {
	const owner = client;
	return wpcom().pinghub.connect( '/wpcom/me/newest-note-data', ( ...args ) => {
		if ( owner === client ) {
			callback( ...args );
		}
	} );
};
