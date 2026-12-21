import page from '@automattic/calypso-router';
import { redirectToMultiSiteDashboard } from 'calypso/controller';

export default function () {
	page( '/me/account', redirectToMultiSiteDashboard( '/me/preferences', 'me-account' ) );
}
