import { DataHelper } from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';

test.describe(
	DataHelper.createSuiteTitle( 'Plugins: Search' ),
	{ tag: [ tags.CALYPSO_PR ] },
	() => {
		test( 'As a user, I can search for plugins and see their details', async ( {
			accountDefaultUser,
			page,
			pageAddPlugins,
		} ) => {
			await test.step( 'Authenticate', async () => {
				await accountDefaultUser.authenticate( page );
			} );

			await test.step( 'Visit Add Plugins', async () => {
				await pageAddPlugins.visit( accountDefaultUser.getSiteURL() );
			} );

			await test.step( 'Search for "woocommerce"', async () => {
				await pageAddPlugins.search( 'woocommerce' );
				await expect( pageAddPlugins.getPluginCard( 'woocommerce' ) ).toBeVisible();
			} );

			await test.step( 'Search results include premium plugins', async () => {
				await expect(
					pageAddPlugins
						.getPluginCard( 'woocommerce-subscriptions' )
						.getByRole( 'link', { name: 'Purchase and activate WooCommerce Subscriptions' } )
				).toBeVisible();
			} );

			await test.step( 'Open the details of a free plugin', async () => {
				const details = await pageAddPlugins.openPluginDetails( 'woocommerce' );
				await expect(
					details.getByRole( 'heading', { name: 'WooCommerce', level: 2, exact: true } )
				).toBeVisible();
				await expect(
					details.getByRole( 'button', { name: 'Install WooCommerce now' } )
				).toBeEnabled();
			} );

			await test.step( 'Close the details', async () => {
				await pageAddPlugins.closePluginDetails();
			} );

			await test.step( 'Open the details of a premium plugin', async () => {
				const details = await pageAddPlugins.openPluginDetails( 'woocommerce-subscriptions' );
				await expect(
					details.getByRole( 'heading', {
						name: 'WooCommerce Subscriptions',
						level: 2,
						exact: true,
					} )
				).toBeVisible();
				await expect( details.locator( '#plugin-information-footer' ) ).toContainText(
					/\/(month|year)/
				);
				await expect(
					details.getByRole( 'link', { name: 'Purchase and activate WooCommerce Subscriptions' } )
				).toBeVisible();
			} );

			await test.step( 'Search from the Featured tab', async () => {
				await pageAddPlugins.closePluginDetails();
				await pageAddPlugins.clickTab( 'Featured' );
				await pageAddPlugins.search( 'polylang' );
				await expect( pageAddPlugins.getPluginCard( 'polylang' ) ).toBeVisible();
			} );
		} );
	}
);
