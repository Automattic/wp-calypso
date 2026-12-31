import { DataHelper, UserSignupPage } from '@automattic/calypso-e2e';
import uploadScreenshotsToBlog from '../../lib/martech-tos-helper';
import { expect, tags, test } from '../../lib/pw-base';

// Signup swaps to this layout below 600 px, a render after the viewport resize.
const MOBILE_SIGNUP_FORM = '.signup-form-social-first--mobile-compact';

test.describe(
	DataHelper.createSuiteTitle( 'ToS acceptance tracking screenshots' ),
	{ tag: [ tags.LEGAL, tags.DESKTOP_ONLY ] },
	() => {
		test.describe.configure( { timeout: 900_000 } );

		test( 'Screenshot white background signup page in en and Mag-16 locales', async ( {
			page,
			browser,
		} ) => {
			await test.step( 'Capture signup screenshots', async () => {
				for ( const locale of DataHelper.getMag16Locales() ) {
					// Preview servers sometimes send a damaged script. Calypso's own reload then gets
					// the same copy from the browser cache, so every attempt needs a new context.
					await expect( async () => {
						// wordpress.com's edge closes an HTTP/2 connection after 1,000 requests
						// (`curl --http2` over one connection opens a new one at the 1,001st),
						// and crossing that while signup loads fails its chunk requests. A
						// context per locale opens new connections, each well under the cap.
						const context = await browser.newContext( {
							storageState: await page.context().storageState(),
						} );
						try {
							const localePage = await context.newPage();
							await localePage.setViewportSize( { width: 1280, height: 720 } );
							await localePage.goto( DataHelper.getCalypsoURL( `start/${ locale }` ), {
								waitUntil: 'domcontentloaded',
								timeout: 20_000,
							} );
							await new UserSignupPage( localePage ).emailInput.waitFor();
							await localePage.screenshot( {
								path: `tos_white_signup_desktop_${ locale }.png`,
								fullPage: true,
								type: 'jpeg',
								quality: 20,
							} );
							await localePage.setViewportSize( { width: 410, height: 820 } );
							await localePage.locator( MOBILE_SIGNUP_FORM ).waitFor();
							await localePage.screenshot( {
								path: `tos_white_signup_mobile_${ locale }.png`,
								fullPage: true,
								type: 'jpeg',
								quality: 20,
							} );
							await localePage.setViewportSize( { width: 1024, height: 1366 } );
							await localePage.locator( MOBILE_SIGNUP_FORM ).waitFor( { state: 'detached' } );
							await localePage.screenshot( {
								path: `tos_white_signup_tablet_${ locale }.png`,
								fullPage: true,
								type: 'jpeg',
								quality: 20,
							} );
						} catch ( error ) {
							console.warn( `ToS signup screenshots: ${ locale } attempt failed: ${ error }` );
							throw error;
						} finally {
							await context.close();
						}
					} ).toPass( { timeout: 60_000 } );
				}
			} );

			await test.step( 'Zip screenshots and upload', async () => {
				const filenameTitle = 'tos-screenshots-signup';
				const result = await uploadScreenshotsToBlog(
					`${ filenameTitle }.zip`,
					'tos_white_signup_*'
				);

				expect( result?.media?.[ 0 ]?.title ).toStrictEqual( filenameTitle );
				expect( result?.media?.[ 0 ]?.mime_type ).toStrictEqual( 'application/zip' );
			} );
		} );
	}
);
