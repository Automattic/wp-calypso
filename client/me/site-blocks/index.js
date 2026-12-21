import page from '@automattic/calypso-router';
import { redirectToMultiSiteDashboard } from 'calypso/controller';

export default function () {
	page(
		'/me/site-blocks',
		redirectToMultiSiteDashboard( '/me/blocked-sites', 'me-blocked-sites' )
	);
}
