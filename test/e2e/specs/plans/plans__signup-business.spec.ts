import { BrowserManager, DataHelper, RestAPIClient } from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';
import { apiCancelAtomicPlan, apiDeleteSite } from '../shared';
import type { NewSiteResponse, TestAccount } from '@automattic/calypso-e2e';

test.describe(
	DataHelper.createSuiteTitle( 'Plans: Create a WordPress.com/Business site as existing user' ),
	{
		tag: [ tags.CALYPSO_RELEASE ],
	},
	() => {
		const planName = 'Business';

		let newSiteDetails: NewSiteResponse | undefined;
		let accountUsed: TestAccount;

		test( `As an existing WordPress.com user, I can purchase a ${ planName } plan during signup`, async ( {
			accountPreRelease,
			componentDomainSearch,
			helperData,
			page,
			pageCartCheckout,
			pagePostCheckoutSetupSite,
			pageSignupPickPlan,
		} ) => {
			await test.step( `Given I am authenticated as '${ accountPreRelease.accountName }'`, async function () {
				await accountPreRelease.authenticate( page );
				accountUsed = accountPreRelease;
			} );

			await test.step( 'And store cookies are set for purchases', async function () {
				await BrowserManager.setStoreCookie( page );
			} );

			await test.step( 'When I navigate to /start', async function () {
				await page.goto( helperData.getCalypsoURL( 'start' ) );
			} );

			await test.step( 'And I skip domain selection', async function () {
				await componentDomainSearch.search( helperData.getBlogName() );
				await componentDomainSearch.skipPurchase();
			} );

			await test.step( `And I select the WordPress.com ${ planName } plan`, async function () {
				try {
					newSiteDetails = await pageSignupPickPlan.selectPlan( planName );
				} finally {
					// selectPlan throws if the flow doesn't reach checkout in time, but the
					// site is created before that. Take it from the page object so afterAll
					// deletes it instead of leaking it onto the shared account.
					newSiteDetails ??= pageSignupPickPlan.createdSite;
				}
			} );

			await test.step( 'Then I see secure checkout with the plan in the cart', async function () {
				await pageCartCheckout.validateCartItem( `WordPress.com ${ planName }` );
			} );

			await test.step( 'When I select a saved card', async function () {
				await pageCartCheckout.selectSavedCard( 'End to End Testing' );
			} );

			await test.step( 'And I complete the purchase', async function () {
				await pageCartCheckout.purchase( { timeout: 75 * 1000 } );
			} );

			await test.step( 'Then I land on the post-checkout "Let’s design your site" screen', async function () {
				// Eligible paid plans now land on the post-checkout choice screen
				// after checkout, instead of going straight to Home.
				await pagePostCheckoutSetupSite.waitUntilLoaded();
			} );

			await test.step( `And the site has the ${ planName } plan`, async function () {
				// New sites land on wp-admin Site Setup instead of My Home, so the Calypso
				// sidebar isn't there to show the plan; read it from the site's purchases.
				const restAPIClient = new RestAPIClient( {
					username: accountPreRelease.credentials.username,
					password: accountPreRelease.credentials.password,
				} );
				const purchases = await restAPIClient.getAllPurchases(
					newSiteDetails!.blog_details.blogid
				);
				expect( purchases.map( ( purchase ) => purchase.product_slug ) ).toContain(
					'business-bundle'
				);
			} );
		} );

		test.afterAll( 'Delete the created site', async function () {
			if ( ! newSiteDetails || ! accountUsed ) {
				return;
			}

			const restAPIClient = new RestAPIClient( {
				username: accountUsed.credentials.username,
				password: accountUsed.credentials.password,
			} );

			// Business is an Atomic plan: the site can't be deleted via API while the
			// subscription is active, and this shared pre-release account must not be
			// closed. Cancel this site's plan first (scoped by blog ID so a concurrent
			// test's plan is untouched) to stop billing and trigger deprovision. The
			// delete below is best-effort until that async deprovision completes.
			// The cancel can first wait up to 90s for the Atomic transfer to end.
			test.setTimeout( 180 * 1000 );
			await apiCancelAtomicPlan( restAPIClient, newSiteDetails.blog_details.blogid );

			await apiDeleteSite( restAPIClient, {
				url: newSiteDetails.blog_details.url,
				id: newSiteDetails.blog_details.blogid,
				name: newSiteDetails.blog_details.blogname,
			} );
		} );
	}
);
