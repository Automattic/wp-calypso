import { isEnabled } from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import {
	makeLayout,
	render as clientRender,
	redirectToMultiSiteDashboard,
} from 'calypso/controller';
import { accountClosed } from './controller';

export default function () {
	page( '/me/account/close', redirectToMultiSiteDashboard( '/me/account', 'me-account-close' ) );

	// The Dashboard sends people here once it has closed their account.
	if ( isEnabled( 'me/account-close' ) ) {
		page( '/me/account/closed', accountClosed, makeLayout, clientRender );
	}
}
