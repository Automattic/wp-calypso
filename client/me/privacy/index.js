import page from '@automattic/calypso-router';
import { redirectToMultiSiteDashboard } from 'calypso/controller';

export default function () {
	page( '/me/privacy', redirectToMultiSiteDashboard( '/me/privacy', 'me-privacy' ) );
}
