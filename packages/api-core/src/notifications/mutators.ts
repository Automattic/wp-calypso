import { wpcom } from '../wpcom-fetcher';
import type {
	NotificationTarget,
	NotificationCommentStatus,
	NotificationReadResponse,
} from './types';

// A count of 9999 marks a note as read; the panel sends -1 to mark it unread.
export const markNotificationsRead = ( noteIds: number[] ): Promise< unknown > =>
	wpcom.req.post(
		{ path: '/notifications/read' },
		{ counts: Object.fromEntries( noteIds.map( ( id ) => [ id, 9999 ] ) ) }
	);

export const setNotificationReadStatus = (
	id: string,
	read: boolean
): Promise< NotificationReadResponse > =>
	wpcom.req.post( { path: '/notifications/read' }, null, {
		counts: { [ id ]: read ? 9999 : -1 },
	} );

export const markAllNotificationsRead = ( time: number ): Promise< NotificationReadResponse > =>
	wpcom.req.post( { path: '/notifications/read/all' }, null, { time } );

export const markNotificationsSeen = ( time: number ) =>
	wpcom.req.post( { path: '/notifications/seen' }, null, { time } );

function targetPath( { siteId, postId, commentId }: NotificationTarget ) {
	const entity = commentId ? `comments/${ commentId }` : `posts/${ postId }`;
	return `/sites/${ siteId }/${ entity }`;
}

export const replyToNotification = ( target: NotificationTarget, content: string ) =>
	wpcom.req.post( `${ targetPath( target ) }/replies/new`, null, { content } );

export const followNotificationSite = ( siteId: number ): Promise< { is_following: boolean } > =>
	wpcom.req.put( `/sites/${ siteId }/follows/new` );

export const unfollowNotificationSite = ( siteId: number ): Promise< { is_following: boolean } > =>
	wpcom.req.del( `/sites/${ siteId }/follows/mine/delete` );

export const likeNotificationTarget = ( target: NotificationTarget ) =>
	wpcom.req.post( `${ targetPath( target ) }/likes/new` );

export const unlikeNotificationTarget = ( target: NotificationTarget ) =>
	wpcom.req.del( `${ targetPath( target ) }/likes/mine/delete` );

export async function updateNotificationComment(
	siteId: number,
	commentId: number,
	status: NotificationCommentStatus
) {
	const path = `/sites/${ siteId }/comments/${ commentId }`;
	const comment = status === 'spam' ? await wpcom.req.get< object >( path ) : {};
	// Deleting an already trashed comment would remove it permanently.
	return wpcom.req.put( path, {}, { ...comment, status } );
}
