import {
	fetchNotification,
	fetchNotificationReplyUrl,
	fetchNotificationSuggestions,
	fetchNotifications,
	followNotificationSite,
	likeNotificationTarget,
	markAllNotificationsRead,
	markNotificationsSeen,
	markReaderWpcomPostsAsSeen,
	replyToNotification,
	unfollowNotificationSite,
	unlikeNotificationTarget,
	setNotificationReadStatus,
	updateNotificationComment,
	type FetchNotificationsParams,
	type NotificationCommentStatus,
	type NotificationNote,
	type NotificationTarget,
} from '@automattic/api-core';
import { mutationOptions, queryOptions, skipToken, type QueryClient } from '@tanstack/react-query';

const NOTIFICATIONS_QUERY_KEY = [ 'notifications', 'notes' ];

const NOTIFICATIONS_UNREAD_IDS_QUERY_KEY = [ 'notifications', 'unread-ids' ] as const;

export const getNotificationsQueryKey = () => NOTIFICATIONS_QUERY_KEY;

/** Marks notes read in every cached notifications list. */
export function markCachedNotesRead( queryClient: QueryClient, noteIds: number[] ) {
	const ids = new Set( noteIds );
	queryClient.setQueriesData< NotificationNote[] >(
		{ queryKey: NOTIFICATIONS_QUERY_KEY },
		( notes ) => notes?.map( ( note ) => ( ids.has( note.id ) ? { ...note, read: 1 } : note ) )
	);
}

export const notificationsQuery = ( params: FetchNotificationsParams ) =>
	queryOptions( {
		queryKey: [ ...NOTIFICATIONS_QUERY_KEY, params ],
		queryFn: async () => ( await fetchNotifications( params ) ).notes ?? [],
	} );

// The live client merges pages and push events, including while the panel is closed.
export const notificationInboxQuery = queryOptions< unknown >( {
	queryKey: [ 'notifications', 'inbox' ],
	queryFn: skipToken,
	staleTime: Infinity,
	gcTime: Infinity,
	structuralSharing: false,
	meta: { persist: false },
} );

// The panel needs the raw response, including last_seen_time. Reader caches arrays.
export const notificationPageQuery = ( params: FetchNotificationsParams, revision = 0 ) =>
	queryOptions( {
		queryKey: [ 'notifications', 'page', params, revision ],
		queryFn: () => fetchNotifications( params ),
		meta: { persist: false },
	} );

export const notificationQuery = (
	id: number | string,
	params: FetchNotificationsParams,
	revision = 0
) =>
	queryOptions( {
		queryKey: [ 'notifications', 'note', String( id ), params, revision ],
		queryFn: () => fetchNotification( id, params ),
		meta: { persist: false },
	} );

export const notificationSuggestionsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'notifications', 'suggestions', siteId ],
		queryFn: () => fetchNotificationSuggestions( siteId ),
		select: ( { suggestions } ) =>
			suggestions.map( ( user ) => ( {
				...user,
				name: user.name || `${ user.user_login } ${ user.display_name }`,
			} ) ),
		enabled: !! siteId,
		staleTime: Infinity,
		gcTime: 5 * 60 * 1000,
		meta: { persist: false },
	} );

export const notificationReadStatusMutation = ( noteId: number | string ) =>
	mutationOptions( {
		mutationKey: [ 'notifications', 'read', String( noteId ) ],
		scope: { id: `notification-${ noteId }` },
		mutationFn: ( read: boolean ) => setNotificationReadStatus( String( noteId ), read ),
		meta: { statId: 'notification-read-toggle' },
	} );

export const markAllNotificationsReadMutation = ( queryClient: QueryClient, linkId: string ) =>
	mutationOptions( {
		mutationFn: ( time: number ) => markAllNotificationsRead( time ),
		meta: { statId: 'notifications-all-read' },
		onSuccess: async ( response ) => {
			if ( response.success ) {
				// A first fetch with no cached data would otherwise be reused after the write.
				await queryClient.cancelQueries( { queryKey: NOTIFICATIONS_UNREAD_IDS_QUERY_KEY } );
				// A slow recount in the other surface must not hold the clicked link open.
				void queryClient.invalidateQueries( {
					queryKey: NOTIFICATIONS_UNREAD_IDS_QUERY_KEY,
					predicate: ( query ) =>
						query.queryKey[ NOTIFICATIONS_UNREAD_IDS_QUERY_KEY.length ] !== linkId,
				} );
			}
		},
	} );

export const markNotificationsSeenMutation = () =>
	mutationOptions( {
		mutationFn: ( time: number ) => markNotificationsSeen( time ),
		meta: { statId: 'notifications-seen-mark' },
	} );

export const markNotificationPostSeenMutation = () =>
	mutationOptions( {
		mutationFn: ( { blogId, postId }: { blogId: number; postId: number } ) =>
			markReaderWpcomPostsAsSeen( {
				blogId,
				postIds: [ postId ],
				source: 'notification-web',
			} ),
		meta: { statId: 'notification-post-seen-mark' },
	} );

export const notificationUnreadIdsQuery = ( limit: number, linkId: string, newestNote?: string ) =>
	queryOptions( {
		queryKey: [ ...NOTIFICATIONS_UNREAD_IDS_QUERY_KEY, linkId, newestNote, limit ],
		queryFn: async () => {
			const { notes } = await fetchNotifications( { unread: 1, fields: 'id', number: limit } );
			return notes?.map( ( note ) => note.id ) ?? [];
		},
		enabled: !! newestNote,
		placeholderData: ( previous ) => previous,
		meta: { persist: false },
	} );

export const notificationReplyUrlQuery = ( siteId?: number, commentId?: number ) =>
	queryOptions( {
		queryKey: [ 'notifications', 'reply-url', siteId, commentId ],
		queryFn: () => fetchNotificationReplyUrl( siteId!, commentId! ),
		enabled: !! siteId && !! commentId,
		meta: { persist: false },
	} );

export const replyToNotificationMutation = ( noteId: number | string ) =>
	mutationOptions( {
		mutationKey: [ 'notifications', 'reply', String( noteId ) ],
		mutationFn: ( {
			target,
			content,
			signal,
		}: {
			target: NotificationTarget;
			content: string;
			signal?: AbortSignal;
		} ) => {
			signal?.throwIfAborted();
			return replyToNotification( target, content );
		},
		retry: ( attempt, error ) => error?.name !== 'AbortError' && attempt < 3,
		retryDelay: ( attempt ) => 2000 * ( attempt + 1 ),
		meta: { statId: 'notification-reply-create' },
	} );

export const notificationFollowMutation = ( siteId: number ) =>
	mutationOptions( {
		mutationFn: ( follow: boolean ) =>
			follow ? followNotificationSite( siteId ) : unfollowNotificationSite( siteId ),
		meta: { statId: 'notification-follow-toggle' },
	} );

export const notificationLikeMutation = ( target: NotificationTarget ) =>
	mutationOptions( {
		mutationFn: ( like: boolean ) =>
			like ? likeNotificationTarget( target ) : unlikeNotificationTarget( target ),
		meta: { statId: 'notification-like-toggle' },
	} );

export const notificationCommentMutation = () =>
	mutationOptions( {
		mutationFn: ( {
			siteId,
			commentId,
			status,
		}: {
			siteId: number;
			commentId: number;
			status: NotificationCommentStatus;
		} ) => updateNotificationComment( siteId, commentId, status ),
		meta: { statId: 'notification-comment-update' },
	} );
