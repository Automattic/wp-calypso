import page from '@automattic/calypso-router';
import { redirectToMultiSiteDashboard } from 'calypso/controller';

export default function () {
	page( '/me/security', redirectToMultiSiteDashboard( '/me/security', 'me-security' ) );

	page(
		'/me/security/account-email',
		redirectToMultiSiteDashboard( '/me/security/profile', 'me-security' )
	);

	page(
		'/me/security/password',
		redirectToMultiSiteDashboard( '/me/security/password', 'me-security' )
	);

	page(
		'/me/security/social-login',
		redirectToMultiSiteDashboard( '/me/security/social-logins', 'me-security' )
	);

	page(
		'/me/security/ai-assistant',
		redirectToMultiSiteDashboard( '/me/security/ai-assistant', 'me-security' )
	);

	page(
		'/me/security/two-step',
		redirectToMultiSiteDashboard( '/me/security/two-step-auth', 'me-security' )
	);

	page(
		'/me/security/connected-applications',
		redirectToMultiSiteDashboard( '/me/security/connected-apps', 'me-security' )
	);

	page(
		'/me/security/account-recovery',
		redirectToMultiSiteDashboard( '/me/security/account-recovery', 'me-security' )
	);

	page(
		'/me/security/ssh-key',
		redirectToMultiSiteDashboard( '/me/security/ssh-key', 'me-security' )
	);

	// The WooCommerce mobile app opens this with `origin=woocommerce`. `redirectLoggedOut` sends
	// signed-out people back to WooCommerce and drops `return_to` before this runs.
	page(
		'/me/security/qr-login',
		redirectToMultiSiteDashboard( '/me/security/qr-login', 'me-security' )
	);
}
