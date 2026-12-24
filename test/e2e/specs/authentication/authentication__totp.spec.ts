import { DataHelper, TOTPClient } from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';

const WOO_LOGIN_TIMEOUT = 30_000;

test.describe(
	DataHelper.createSuiteTitle( 'Authentication: Time-based One Time Passcode (TOTP)' ),
	{ tag: [ tags.AUTHENTICATION ] },
	() => {
		test.describe.configure( { mode: 'serial' } ); // Since both tests use the same TOTP, they should not be run at the same time
		test.skip(
			DataHelper.isCalypsoProduction() === false,
			'Skipping unless running on WordPress.com'
		);

		test( 'As a WordPress.com user, I can use a TOTP to secure my account on WordPress.com ', async ( {
			page,
			pageLogin,
			secrets,
		}, workerInfo ) => {
			test.skip(
				workerInfo.project.name !== 'authentication',
				'The authentication project is the only one that has the right browser settings for authentication tests'
			);

			const credentials = secrets.testAccounts.totpUser;

			await test.step( 'When I visit the WordPress.com login page', async function () {
				await page.goto(
					DataHelper.getCalypsoURL(
						`log-in?site=${ credentials.primarySite }&redirect_to=%2Fplans%2F${ credentials.primarySite }`
					)
				);
				await page.waitForURL( /log-in/ );
			} );

			await test.step( 'And I enter my username', async function () {
				await pageLogin.fillUsername( credentials.username as string );
				await pageLogin.clickSubmit();
			} );

			await test.step( 'And I enter my password', async function () {
				await pageLogin.fillPassword( credentials.password );
			} );

			await test.step( 'And I submit the login form', async function () {
				await pageLogin.clickSubmit();
			} );

			await test.step( 'And I enter my TOTP code', async function () {
				const totpClient = new TOTPClient( credentials.totpKey as string );
				const code = totpClient.getToken();
				await pageLogin.submitVerificationCode( code );
			} );

			await test.step( 'Then I am redirected to Settings > Plans', async function () {
				const redirectedURL = DataHelper.getCalypsoURL( '/plans' );
				await page.waitForURL( `${ redirectedURL }/${ credentials.primarySite }` );
			} );
		} );

		test( 'As a WooCommerce.com user, I can use a TOTP to secure my account on WooCommerce.com ', async ( {
			page,
			pageLogin,
			secrets,
			environment,
		}, workerInfo ) => {
			test.skip(
				workerInfo.project.name !== 'authentication',
				'The authentication project is the only one that has the right browser settings for authentication tests.'
			);

			const credentials = secrets.testAccounts.totpUser;

			// Wait 30s to avoid OTP code reuse error.
			await test.step( 'Given I wait 30 seconds to avoid OTP code reuse error', async function () {
				await page.waitForTimeout( 30000 );
			} );

			await test.step( 'When I visit the WooCommerce home page', async function () {
				await page.goto( environment.WOO_BASE_URL );
			} );

			await test.step( 'And I choose to log in', async function () {
				const loginLink = page.getByRole( 'link', { name: 'Log in', exact: true } );
				await expect( loginLink ).toBeVisible( { timeout: WOO_LOGIN_TIMEOUT } );
				// The link starts an OAuth redirect chain to wordpress.com; the URL assertion below
				// waits for it, so the click must not block on it under the short action timeout.
				await loginLink.click( { noWaitAfter: true } );
				await expect( page ).toHaveURL( /wordpress\.com\/log-in/, {
					timeout: WOO_LOGIN_TIMEOUT,
				} );
			} );

			await test.step( 'Then I see the WordPress.com log in page', async function () {
				await expect(
					page.getByRole( 'heading', { name: 'Log in to Woo with WordPress.com' } )
				).toBeVisible( { timeout: WOO_LOGIN_TIMEOUT } );
			} );

			await test.step( 'When I enter my username', async function () {
				await pageLogin.fillUsername( credentials.username as string );
				await pageLogin.clickSubmit();
			} );

			await test.step( 'And I enter my password', async function () {
				await pageLogin.fillPassword( credentials.password );
			} );

			await test.step( 'And I submit the login form', async function () {
				await pageLogin.clickSubmit();
			} );

			await test.step( 'And I enter my TOTP code', async function () {
				const totpClient = new TOTPClient( credentials.totpKey as string );
				const code = totpClient.getToken();
				await pageLogin.submitVerificationCode( code );
			} );

			await test.step( 'And I approve the WooCommerce.com connection if asked', async function () {
				// WordPress.com either redirects straight back to WooCommerce.com or first renders
				// its OAuth consent screen, which waits for the user to approve the connection.
				const approveButton = page.getByRole( 'button', { name: 'Approve', exact: true } );
				const accountMenu = page.getByRole( 'button', { name: 'Open account menu' } );
				await expect( accountMenu.or( approveButton ) ).toBeVisible( {
					timeout: WOO_LOGIN_TIMEOUT,
				} );
				if ( await approveButton.isVisible() ) {
					await approveButton.click( { noWaitAfter: true } );
				}
			} );

			await test.step( 'Then I am logged in on WooCommerce.com', async function () {
				// The landing path is picked per user by a WooCommerce.com experiment, so only
				// the origin is a stable contract for a completed OAuth round trip.
				await expect( page ).toHaveURL(
					( url ) => url.origin === new URL( environment.WOO_BASE_URL ).origin,
					{ timeout: WOO_LOGIN_TIMEOUT }
				);

				// The account menu replaces the Log in link once WooCommerce.com recognises the session.
				await expect( page.getByRole( 'button', { name: 'Open account menu' } ) ).toBeVisible( {
					timeout: WOO_LOGIN_TIMEOUT,
				} );
				await expect( page.getByRole( 'link', { name: 'Log in', exact: true } ) ).toBeHidden();
			} );
		} );
	}
);
