import { envVariables } from '@automattic/calypso-e2e';
import type { Page } from '@playwright/test';

/**
 * Opens a page of the Automattic for Agencies Dashboard as the logged-in user.
 *
 * Everywhere but on Calypso Live, that dashboard signs in with OAuth, and WordPress.com asks
 * to approve it in every new browser context.
 */
export async function visitA4ADashboard( page: Page, path: string ): Promise< void > {
	const url = new URL( path, envVariables.DASHBOARD_A4A_BASE_URL ).href;
	await page.goto( url );

	const approveButton = page.getByRole( 'button', { name: 'Approve', exact: true } );
	const dashboard = page.locator( '#wpcom' ).getByRole( 'main' );
	await approveButton
		.or( dashboard )
		.first()
		.waitFor( { timeout: 30 * 1000 } );

	if ( new URL( page.url() ).pathname.startsWith( '/oauth2/authorize' ) ) {
		await approveButton.click();
		await page.waitForURL( url, { timeout: 30 * 1000 } );
	}
}
