import {
	BrowserManager,
	CartCheckoutPage,
	DataHelper,
	PlansPage,
	RestAPIClient,
	SecretsManager,
} from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';
import type { Page } from 'playwright';

/**
 * Waits for where an upgrade prompt on Add Plugins leads, and picks the Personal plan if it
 * offers a choice.
 *
 * EDI-909 A/B tests sending free sites straight to checkout with Personal instead of a plans
 * grid, so both are accepted.
 *
 * @param {Page} page The page the prompt was clicked on.
 */
async function upgradeToPersonal( page: Page ): Promise< void > {
	await page.waitForURL( /^https:\/\/wordpress\.com\/(setup\/plan-upgrade|plans|checkout)\b/, {
		timeout: 30 * 1000,
	} );

	if ( ! new URL( page.url() ).pathname.startsWith( '/checkout/' ) ) {
		await new PlansPage( page ).selectPlan( 'Personal' );
	}
}

test.describe(
	DataHelper.createSuiteTitle( 'Plugins: Upgrade from Add Plugins' ),
	{ tag: [ tags.CALYPSO_RELEASE ] },
	() => {
		const credentials = SecretsManager.secrets.testAccounts.simpleSiteFreePlanUser;
		// One client for the whole suite, so it logs in to the REST API once.
		const restAPIClient = new RestAPIClient( credentials );
		const clearCart = () =>
			restAPIClient.clearShoppingCart( credentials.testSites?.primary.id as number );

		// Every test fills the same account's cart.
		test.describe.configure( { mode: 'serial' } );

		test.beforeEach( async ( { page } ) => {
			await clearCart();
			await BrowserManager.setStoreCookie( page );
		} );

		test.afterAll( async () => {
			await clearCart();
		} );

		test( 'As a user on a free plan, I can upgrade and purchase a premium plugin', async ( {
			accountSimpleSiteFreePlan,
			page,
			pageAddPlugins,
		} ) => {
			const cartCheckoutPage = new CartCheckoutPage( page );

			await test.step( 'Authenticate', async () => {
				await accountSimpleSiteFreePlan.authenticate( page );
			} );

			await test.step( 'Go to the Premium tab of Add Plugins', async () => {
				await pageAddPlugins.visit( accountSimpleSiteFreePlan.getSiteURL() );
				await pageAddPlugins.clickTab( 'Premium' );
			} );

			await test.step( 'Upgrade banner is shown', async () => {
				await expect(
					pageAddPlugins
						.getUpgradeBanner()
						.getByRole( 'heading', { name: /^Plugins need a (paid|Personal) plan$/ } )
				).toBeVisible();
			} );

			await test.step( 'Click on Upgrade and purchase for Sensei Pro', async () => {
				await pageAddPlugins
					.getPluginCard( 'sensei-pro' )
					.getByRole( 'link', { name: 'Upgrade your plan and purchase Sensei Pro' } )
					.click();
			} );

			await test.step( 'Accept the move to WP Cloud', async () => {
				await expect(
					pageAddPlugins.getMoveToCloudDialog().getByText( 'Your site’s address will change' )
				).toBeVisible();
				await pageAddPlugins.continueMoveToCloud();
			} );

			await test.step( 'Select the Personal plan', async () => {
				await upgradeToPersonal( page );
			} );

			await test.step( 'WordPress.com Personal is added to cart', async () => {
				await cartCheckoutPage.validateCartItem( 'WordPress.com Personal' );
			} );

			await test.step( 'Sensei Pro is added to cart', async () => {
				await cartCheckoutPage.validateCartItem( 'Sensei Pro' );
			} );
		} );

		test( 'As a user on a free plan, I can upgrade to install a free plugin', async ( {
			accountSimpleSiteFreePlan,
			page,
			pageAddPlugins,
		} ) => {
			await test.step( 'Authenticate', async () => {
				await accountSimpleSiteFreePlan.authenticate( page );
			} );

			await test.step( 'Visit Add Plugins', async () => {
				await pageAddPlugins.visit( accountSimpleSiteFreePlan.getSiteURL() );
			} );

			await test.step( 'Click on Upgrade and install for WooCommerce', async () => {
				await pageAddPlugins
					.getPluginCard( 'woocommerce', pageAddPlugins.getSection( 'Our developers’ favorites' ) )
					.getByRole( 'link', { name: /^Upgrade your plan to install WooCommerce/ } )
					.click();
			} );

			await test.step( 'Select the Personal plan', async () => {
				await upgradeToPersonal( page );
			} );

			await test.step( 'WordPress.com Personal is added to cart', async () => {
				await new CartCheckoutPage( page ).validateCartItem( 'WordPress.com Personal' );
			} );
		} );

		test( 'As a user on a free plan, I can upgrade to upload a plugin', async ( {
			accountSimpleSiteFreePlan,
			page,
			pageAddPlugins,
		} ) => {
			await test.step( 'Authenticate', async () => {
				await accountSimpleSiteFreePlan.authenticate( page );
			} );

			await test.step( 'Visit Add Plugins', async () => {
				await pageAddPlugins.visit( accountSimpleSiteFreePlan.getSiteURL() );
			} );

			const uploadForm = await test.step( 'Open the upload form', async () => {
				return pageAddPlugins.clickUploadPlugin();
			} );

			await test.step( 'Upload form is locked behind an upgrade notice', async () => {
				await expect(
					uploadForm.getByText( /^Plugins need a (paid|Personal) plan$/ )
				).toBeVisible();
				await expect( uploadForm.getByLabel( 'Plugin zip file' ) ).toBeDisabled();
			} );

			await test.step( 'Click on Upgrade now', async () => {
				await uploadForm.getByRole( 'link', { name: 'Upgrade now' } ).click();
			} );

			await test.step( 'Select the Personal plan', async () => {
				await upgradeToPersonal( page );
			} );

			await test.step( 'WordPress.com Personal is added to cart', async () => {
				await new CartCheckoutPage( page ).validateCartItem( 'WordPress.com Personal' );
			} );
		} );
	}
);
