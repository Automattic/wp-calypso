import {
	BrowserManager,
	CartCheckoutPage,
	DataHelper,
	PlansPage,
	RestAPIClient,
	SecretsManager,
	TestAccount,
} from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';
import type { Page } from 'playwright';

/**
 * Authenticates, then switches the browser to the sandboxed store.
 *
 * In that order: authenticating clears the browser's cookies, and a login saves them all for
 * every spec that uses the account, which would put those specs on the sandboxed store too.
 *
 * @param {TestAccount} account The account to authenticate as.
 * @param {Page} page The page to authenticate on.
 */
async function authenticateOnSandboxedStore( account: TestAccount, page: Page ): Promise< void > {
	await account.authenticate( page );
	await BrowserManager.setStoreCookie( page );
}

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

		test.beforeEach( async () => {
			await clearCart();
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

			await test.step( 'Given I am authenticated', async () => {
				await authenticateOnSandboxedStore( accountSimpleSiteFreePlan, page );
			} );

			await test.step( 'And I am on the Premium tab of Add Plugins', async () => {
				await pageAddPlugins.visit( accountSimpleSiteFreePlan.getSiteURL() );
				await pageAddPlugins.clickTab( 'Premium' );
			} );

			await test.step( 'Then it asks me to upgrade my plan', async () => {
				await expect(
					pageAddPlugins
						.getUpgradeBanner()
						.getByRole( 'heading', { name: /^Plugins need a (paid|Personal) plan$/ } )
				).toBeVisible();
			} );

			await test.step( 'When I click Upgrade and purchase for Sensei Pro', async () => {
				await pageAddPlugins
					.getPluginCard( 'sensei-pro' )
					.getByRole( 'link', { name: 'Upgrade your plan and purchase Sensei Pro' } )
					.click();
			} );

			await test.step( 'Then it explains moving my site to WP Cloud', async () => {
				await expect(
					pageAddPlugins.getMoveToCloudDialog().getByText( 'Your site’s address will change' )
				).toBeVisible();
			} );

			await test.step( 'When I continue', async () => {
				await pageAddPlugins.continueMoveToCloud();
			} );

			await test.step( 'And I upgrade to the Personal plan', async () => {
				await upgradeToPersonal( page );
			} );

			await test.step( 'Then checkout has the Personal plan', async () => {
				await cartCheckoutPage.validateCartItem( 'WordPress.com Personal' );
			} );

			await test.step( 'And Sensei Pro', async () => {
				await cartCheckoutPage.validateCartItem( 'Sensei Pro' );
			} );
		} );

		test( 'As a user on a free plan, I can upgrade to install a free plugin', async ( {
			accountSimpleSiteFreePlan,
			page,
			pageAddPlugins,
		} ) => {
			await test.step( 'Given I am authenticated', async () => {
				await authenticateOnSandboxedStore( accountSimpleSiteFreePlan, page );
			} );

			await test.step( 'And I am on Add Plugins', async () => {
				await pageAddPlugins.visit( accountSimpleSiteFreePlan.getSiteURL() );
			} );

			await test.step( 'When I click Upgrade and install for WooCommerce', async () => {
				await pageAddPlugins
					.getPluginCard( 'woocommerce', pageAddPlugins.getSection( 'Our developers’ favorites' ) )
					.getByRole( 'link', { name: /^Upgrade your plan to install WooCommerce/ } )
					.click();
			} );

			await test.step( 'And I upgrade to the Personal plan', async () => {
				await upgradeToPersonal( page );
			} );

			await test.step( 'Then checkout has the Personal plan', async () => {
				await new CartCheckoutPage( page ).validateCartItem( 'WordPress.com Personal' );
			} );
		} );

		test( 'As a user on a free plan, I can upgrade to upload a plugin', async ( {
			accountSimpleSiteFreePlan,
			page,
			pageAddPlugins,
		} ) => {
			await test.step( 'Given I am authenticated', async () => {
				await authenticateOnSandboxedStore( accountSimpleSiteFreePlan, page );
			} );

			await test.step( 'And I am on Add Plugins', async () => {
				await pageAddPlugins.visit( accountSimpleSiteFreePlan.getSiteURL() );
			} );

			const uploadForm = await test.step( 'When I click Upload Plugin', async () => {
				return pageAddPlugins.clickUploadPlugin();
			} );

			await test.step( 'Then it asks me to upgrade before I choose a file', async () => {
				await expect(
					uploadForm.getByText( /^Plugins need a (paid|Personal) plan$/ )
				).toBeVisible();
				await expect( uploadForm.getByLabel( 'Plugin zip file' ) ).toBeDisabled();
			} );

			await test.step( 'When I click Upgrade now', async () => {
				await uploadForm.getByRole( 'link', { name: 'Upgrade now' } ).click();
			} );

			await test.step( 'And I upgrade to the Personal plan', async () => {
				await upgradeToPersonal( page );
			} );

			await test.step( 'Then checkout has the Personal plan', async () => {
				await new CartCheckoutPage( page ).validateCartItem( 'WordPress.com Personal' );
			} );
		} );
	}
);
