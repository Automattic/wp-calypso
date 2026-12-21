/**
 * Smoke tests the Jetpack Settings screen in wp-admin.
 *
 * Jetpack moved every setting out of this screen, so on WordPress.com sites with hosting features
 * it has no tab left and sends anyone who opens it, from an old link or a bookmark, to
 * My Jetpack › Features. This test checks that it lands there.
 *
 * Keywords: Jetpack, Smoke Test
 */

import {
	DataHelper,
	JetpackDashboardPage,
	TestAccount,
	completeJetpackSso,
	envToFeatureKey,
	envVariables,
	getTestAccountByFeature,
} from '@automattic/calypso-e2e';
import { tags, test } from '../../lib/pw-base';

test.describe(
	DataHelper.createSuiteTitle( 'Jetpack: Dashboard Smoke Test' ),
	{ tag: [ tags.JETPACK_WPCOM_INTEGRATION ] },
	() => {
		test( 'As a user, I land on My Jetpack Features when I open Jetpack Settings', async ( {
			page,
		} ) => {
			test.skip( envVariables.TEST_ON_ATOMIC !== true, 'Only runs on Atomic sites' );

			// Must resolve inside the test: a throw at describe scope aborts collection for the entire run.
			const testAccount = new TestAccount(
				getTestAccountByFeature( envToFeatureKey( envVariables ) )
			);
			let jetpackDashboardPage: JetpackDashboardPage;

			await test.step( 'Authenticate', async () => {
				await testAccount.authenticate( page );
				jetpackDashboardPage = new JetpackDashboardPage( page );

				// A referer that looks like Calypso gets the site to skip the Jetpack SSO screen
				// most of the time; `completeJetpackSso` covers the rest. `domcontentloaded` is
				// enough because the next step navigates away, while "load" would sit through the
				// dashboard's Site widget iframing a whole front-end page.
				await page.goto( `${ testAccount.getSiteURL( { protocol: true } ) }wp-admin/`, {
					waitUntil: 'domcontentloaded',
					referer: 'https://wordpress.com/',
				} );
				await completeJetpackSso( page );
			} );

			await test.step( 'Navigate to Jetpack Settings', async () => {
				await jetpackDashboardPage.visit( testAccount.getSiteURL( { protocol: false } ) );
			} );

			await test.step( 'Land on Features in My Jetpack', async () => {
				await jetpackDashboardPage.waitForFeaturesInMyJetpack();
			} );
		} );
	}
);
