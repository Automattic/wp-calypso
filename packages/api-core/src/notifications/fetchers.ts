import { wpcom } from '../wpcom-fetcher';
import type {
	NotificationSuggestion,
	FetchNotificationsParams,
	NotificationsResponse,
} from './types';

export const fetchNotifications = (
	params: FetchNotificationsParams
): Promise< NotificationsResponse > =>
	wpcom.req.get( { path: '/notifications/', apiVersion: '1.1' }, params );

export const fetchNotification = (
	id: number | string,
	params: FetchNotificationsParams
): Promise< NotificationsResponse > =>
	wpcom.req.get( { path: `/notifications/${ id }`, apiVersion: '1.1' }, params );

export const fetchNotificationSuggestions = (
	siteId: number
): Promise< { suggestions: NotificationSuggestion[] } > =>
	wpcom.req.get( { path: '/users/suggest', apiVersion: '1' }, { site_id: siteId } );

export async function fetchNotificationReplyUrl( siteId: number, commentId: number ) {
	const comment = await wpcom.req.get< { URL: string } >(
		`/sites/${ siteId }/comments/${ commentId }`
	);
	return comment.URL;
}
