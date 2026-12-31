import {
	BrowserManager,
	CartCheckoutPage,
	DataHelper,
	RestAPIClient,
	SecretsManager,
	TestAccount,
} from '@automattic/calypso-e2e';
import uploadScreenshotsToBlog from '../../lib/martech-tos-helper';
import { expect, tags, test } from '../../lib/pw-base';

const EXTENDED_TIMEOUT = 20 * 1000;

test.describe(
	DataHelper.createSuiteTitle( 'ToS acceptance tracking screenshots' ),
	{ tag: [ tags.LEGAL, tags.DESKTOP_ONLY ] },
	() => {
		test.describe.configure( { timeout: 900_000 } );

		test( 'Screenshot checkout page in en and Mag-16 locales', async ( { page, browser } ) => {
			const restAPIClient = new RestAPIClient( SecretsManager.secrets.testAccounts.martechTosUser );
			const blogID = SecretsManager.secrets.testAccounts.martechTosUser.testSites?.primary
				.id as number;

			try {
				await test.step( 'Set up authenticated GBP checkout session', async () => {
					await BrowserManager.setStoreCookie( page, { currency: 'GBP' } );

					const testAccount = new TestAccount( 'martechTosUser' );
					await testAccount.authenticate( page );

					await restAPIClient.setMySettings( { language: 'en' } );
				} );

				await test.step( 'Add WordPress.com Business plan to cart', async () => {
					await Promise.all( [
						page.waitForURL( /.*checkout.*/ ),
						page.goto( DataHelper.getCalypsoURL( '/checkout/business' ) ),
					] );
				} );

				for ( const locale of DataHelper.getMag16Locales() ) {
					await test.step( `Screenshot checkout page for ${ locale }`, async () => {
						// Preview servers sometimes send a damaged script. Calypso's own reload then gets
						// the same copy from the browser cache, so every attempt needs a new context.
						await expect( async () => {
							// Set on every attempt: a parallel run shares this account and changes its language.
							await restAPIClient.setMySettings( { language: locale } );
							// wordpress.com's edge closes an HTTP/2 connection after 1,000 requests
							// (`curl --http2` over one connection opens a new one at the 1,001st),
							// and crossing that while checkout loads fails its chunk requests. A
							// context per locale opens new connections, each well under the cap.
							const context = await browser.newContext( {
								storageState: await page.context().storageState(),
							} );
							try {
								const localePage = await context.newPage();
								await localePage.goto( page.url(), {
									waitUntil: 'domcontentloaded',
									timeout: EXTENDED_TIMEOUT,
								} );
								await localePage.setViewportSize( { width: 1280, height: 720 } );
								await new CartCheckoutPage( localePage ).validatePaymentForm();
								await localePage.screenshot( {
									path: `tos_checkout_desktop_${ locale }.png`,
									fullPage: true,
									type: 'jpeg',
									quality: 20,
								} );
								await localePage.setViewportSize( { width: 410, height: 1620 } );
								await localePage.screenshot( {
									path: `tos_checkout_mobile_${ locale }.png`,
									fullPage: true,
									type: 'jpeg',
									quality: 20,
								} );
								await localePage.setViewportSize( { width: 1024, height: 1366 } );
								await localePage.screenshot( {
									path: `tos_checkout_tablet_${ locale }.png`,
									fullPage: true,
									type: 'jpeg',
									quality: 20,
								} );
							} catch ( error ) {
								console.warn( `ToS checkout screenshots: ${ locale } attempt failed: ${ error }` );
								throw error;
							} finally {
								await context.close();
							}
						} ).toPass( { timeout: 120_000 } );
					} );
				}

				await test.step( 'Zip screenshots and upload', async () => {
					const filenameTitle = 'tos-screenshots-checkout';
					const result = await uploadScreenshotsToBlog(
						`${ filenameTitle }.zip`,
						'tos_checkout_*'
					);

					expect( result?.media?.[ 0 ]?.title ).toStrictEqual( filenameTitle );
					expect( result?.media?.[ 0 ]?.mime_type ).toStrictEqual( 'application/zip' );
				} );
			} finally {
				const response = await restAPIClient.clearShoppingCart( blogID );
				// eslint-disable-next-line playwright/no-conditional-in-test -- teardown logging, not test logic
				if ( response.success !== true ) {
					console.error( `Failed to clear the shopping cart for blogID ${ blogID }` );
				}
			}
		} );
	}
);
