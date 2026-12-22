import { DataHelper } from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';
import type { FrameLocator } from 'playwright';

test.describe(
	DataHelper.createSuiteTitle( 'Plugins: Search' ),
	{ tag: [ tags.CALYPSO_PR ] },
	() => {
		test( 'As a user, I can search for plugins and see their details', async ( {
			accountDefaultUser,
			page,
			pageAddPlugins,
		} ) => {
			let details: FrameLocator;

			await test.step( 'Given I am authenticated', async () => {
				await accountDefaultUser.authenticate( page );
			} );

			await test.step( 'And I am on Add Plugins', async () => {
				await pageAddPlugins.visit( accountDefaultUser.getSiteURL() );
			} );

			await test.step( 'When I search for "woocommerce"', async () => {
				await pageAddPlugins.search( 'woocommerce' );
			} );

			await test.step( 'Then WooCommerce is in the results', async () => {
				await expect( pageAddPlugins.getPluginCard( 'woocommerce' ) ).toBeVisible();
			} );

			await test.step( 'And so is a premium plugin to purchase', async () => {
				await expect(
					pageAddPlugins
						.getPluginCard( 'woocommerce-subscriptions' )
						.getByRole( 'link', { name: 'Purchase and activate WooCommerce Subscriptions' } )
				).toBeVisible();
			} );

			await test.step( 'When I open the details of WooCommerce', async () => {
				details = await pageAddPlugins.openPluginDetails( 'woocommerce' );
			} );

			await test.step( 'Then they offer to install it', async () => {
				await expect(
					details.getByRole( 'heading', { name: 'WooCommerce', level: 2, exact: true } )
				).toBeVisible();
				await expect(
					details.getByRole( 'button', { name: 'Install WooCommerce now' } )
				).toBeEnabled();
			} );

			await test.step( 'When I close the details', async () => {
				await pageAddPlugins.closePluginDetails();
			} );

			await test.step( 'And I open the details of WooCommerce Subscriptions', async () => {
				details = await pageAddPlugins.openPluginDetails( 'woocommerce-subscriptions' );
			} );

			await test.step( 'Then they show its price and offer to purchase it', async () => {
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

			await test.step( 'When I close the details', async () => {
				await pageAddPlugins.closePluginDetails();
			} );

			await test.step( 'And I go to the Featured tab', async () => {
				await pageAddPlugins.clickTab( 'Featured' );
			} );

			await test.step( 'And I search for "polylang"', async () => {
				await pageAddPlugins.search( 'polylang' );
			} );

			await test.step( 'Then Polylang is in the results', async () => {
				await expect( pageAddPlugins.getPluginCard( 'polylang' ) ).toBeVisible();
			} );
		} );
	}
);
