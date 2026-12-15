import page from '@automattic/calypso-router';
import { redirectToMultiSiteDashboard } from 'calypso/controller';

export default function () {
	page(
		'/me/notifications',
		redirectToMultiSiteDashboard( '/me/notifications', 'me-notifications' )
	);
	page(
		'/me/notifications/comments',
		redirectToMultiSiteDashboard( '/me/notifications/comments', 'me-notifications' )
	);
	page(
		'/me/notifications/updates',
		redirectToMultiSiteDashboard( '/me/notifications/extras', 'me-notifications' )
	);
	page(
		'/me/notifications/subscriptions',
		redirectToMultiSiteDashboard( '/me/notifications/emails', 'me-notifications' )
	);
}
