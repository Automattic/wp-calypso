import { DataHelper } from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';
import type { Locator } from 'playwright';

test.describe(
	DataHelper.createSuiteTitle( 'Plugins: Browse' ),
	{ tag: [ tags.CALYPSO_PR ] },
	() => {
		test( 'As a user, I can browse plugins on Add Plugins in WP Admin', async ( {
			accountDefaultUser,
			page,
			pageAddPlugins,
		} ) => {
			await test.step( 'Given I am authenticated', async () => {
				await accountDefaultUser.authenticate( page );
			} );

			await test.step( 'And I am on Add Plugins', async () => {
				await pageAddPlugins.visit( accountDefaultUser.getSiteURL() );
			} );

			await test.step( 'Then the Discover tab is open', async () => {
				await expect( pageAddPlugins.getTab( 'Discover' ) ).toHaveAttribute(
					'aria-current',
					'page'
				);
			} );

			for ( const title of [
				'Hand-picked premium plugins',
				'Our developers’ favorites',
				'Popular plugins',
			] ) {
				await test.step( `And it lists ${ title }`, async () => {
					await expect(
						pageAddPlugins.getPluginCards( pageAddPlugins.getSection( title ) ).first()
					).toBeVisible();
				} );
			}

			for ( const [ name, slug ] of [
				[ 'WooCommerce', 'woocommerce' ],
				[ 'MailPoet', 'mailpoet' ],
				[ 'Jetpack CRM', 'zero-bs-crm' ],
			] ) {
				await test.step( `And Our developers’ favorites includes ${ name }`, async () => {
					await expect(
						pageAddPlugins.getPluginCard(
							slug,
							pageAddPlugins.getSection( 'Our developers’ favorites' )
						)
					).toBeVisible();
				} );
			}

			await test.step( 'And a free plugin has an Install Now button', async () => {
				const card = pageAddPlugins.getPluginCard(
					'woocommerce',
					pageAddPlugins.getSection( 'Our developers’ favorites' )
				);
				await expect(
					card.getByRole( 'button', { name: /^Install WooCommerce .* now$/ } )
				).toBeEnabled();
			} );

			await test.step( 'When I browse all premium plugins', async () => {
				await pageAddPlugins.clickBrowseAll( 'Browse all premium plugins' );
			} );

			await test.step( 'Then the Premium tab lists plugins to purchase', async () => {
				await expect( pageAddPlugins.getTab( 'Premium' ) ).toHaveAttribute(
					'aria-current',
					'page'
				);
				await expect(
					pageAddPlugins
						.getPluginCards()
						.first()
						.getByRole( 'link', { name: /^Purchase and activate / } )
				).toBeVisible();
			} );

			await test.step( 'When I go back to the Discover tab', async () => {
				await pageAddPlugins.clickTab( 'Discover' );
			} );

			await test.step( 'And I browse all featured plugins', async () => {
				await pageAddPlugins.clickBrowseAll( 'Browse all featured plugins' );
			} );

			await test.step( 'Then the Featured tab includes WooCommerce', async () => {
				await expect( pageAddPlugins.getTab( 'Featured' ) ).toHaveAttribute(
					'aria-current',
					'page'
				);
				await expect( pageAddPlugins.getPluginCard( 'woocommerce' ) ).toBeVisible();
			} );

			await test.step( 'When I search plugins by the SEO tag', async () => {
				await pageAddPlugins.search( 'seo', { by: 'Tag' } );
			} );

			await test.step( 'Then it lists SEO plugins', async () => {
				await expect( pageAddPlugins.getPluginCard( 'wordpress-seo' ) ).toBeVisible();
			} );
		} );

		test( 'As a user with a paid plan, I can open the form to upload a plugin', async ( {
			accountDefaultUser,
			page,
			pageAddPlugins,
		} ) => {
			let uploadForm: Locator;

			await test.step( 'Given I am authenticated', async () => {
				await accountDefaultUser.authenticate( page );
			} );

			await test.step( 'And I am on Add Plugins', async () => {
				await pageAddPlugins.visit( accountDefaultUser.getSiteURL() );
			} );

			await test.step( 'When I click Upload Plugin', async () => {
				uploadForm = await pageAddPlugins.clickUploadPlugin();
			} );

			await test.step( 'Then the form accepts a zip file', async () => {
				await expect( uploadForm.getByLabel( 'Plugin zip file' ) ).toBeEnabled();
				await expect( uploadForm.getByRole( 'button', { name: 'Install Now' } ) ).toBeDisabled();
			} );
		} );
	}
);
