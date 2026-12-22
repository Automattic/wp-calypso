import { DataHelper } from '@automattic/calypso-e2e';
import { expect, tags, test } from '../../lib/pw-base';

test.describe(
	DataHelper.createSuiteTitle( 'Plugins: Browse' ),
	{ tag: [ tags.CALYPSO_PR ] },
	() => {
		const featuredSection = 'Our developers’ favorites';

		test( 'As a user, I can browse plugins on Add Plugins in WP Admin', async ( {
			accountDefaultUser,
			page,
			pageAddPlugins,
		} ) => {
			await test.step( 'Authenticate', async () => {
				await accountDefaultUser.authenticate( page );
			} );

			await test.step( 'Visit Add Plugins', async () => {
				await pageAddPlugins.visit( accountDefaultUser.getSiteURL() );
				await expect( pageAddPlugins.getTab( 'Discover' ) ).toHaveAttribute(
					'aria-current',
					'page'
				);
			} );

			for ( const section of [
				'Hand-picked premium plugins',
				featuredSection,
				'Popular plugins',
			] ) {
				await test.step( `Discover tab loads ${ section } section`, async () => {
					await expect(
						pageAddPlugins.getPluginCards( pageAddPlugins.getSection( section ) ).first()
					).toBeVisible();
				} );
			}

			for ( const [ plugin, slug ] of [
				[ 'WooCommerce', 'woocommerce' ],
				[ 'MailPoet', 'mailpoet' ],
				[ 'Jetpack CRM', 'zero-bs-crm' ],
			] ) {
				await test.step( `${ featuredSection } section shows the ${ plugin } plugin`, async () => {
					await expect(
						pageAddPlugins.getPluginCard( slug, pageAddPlugins.getSection( featuredSection ) )
					).toBeVisible();
				} );
			}

			await test.step( 'Free plugins show the Install Now button', async () => {
				await expect(
					pageAddPlugins
						.getPluginCard( 'woocommerce', pageAddPlugins.getSection( featuredSection ) )
						.getByRole( 'button', { name: /^Install WooCommerce .* now$/ } )
				).toBeEnabled();
			} );

			await test.step( 'Can browse all premium plugins', async () => {
				await pageAddPlugins.clickBrowseAll( 'Browse all premium plugins' );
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

			await test.step( 'Can return to the Discover tab', async () => {
				await pageAddPlugins.clickTab( 'Discover' );
				await expect( pageAddPlugins.getSection( featuredSection ) ).toBeVisible();
			} );

			await test.step( 'Can browse all featured plugins', async () => {
				await pageAddPlugins.clickBrowseAll( 'Browse all featured plugins' );
				await expect( pageAddPlugins.getTab( 'Featured' ) ).toHaveAttribute(
					'aria-current',
					'page'
				);
				await expect( pageAddPlugins.getPluginCard( 'woocommerce' ) ).toBeVisible();
			} );

			await test.step( 'Can browse plugins by the SEO tag', async () => {
				await pageAddPlugins.search( 'seo', { by: 'Tag' } );
				await expect( pageAddPlugins.getPluginCard( 'wordpress-seo' ) ).toBeVisible();
			} );
		} );

		test( 'As a user with a paid plan, I can open the form to upload a plugin', async ( {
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

			await test.step( 'Can open the upload form', async () => {
				const uploadForm = await pageAddPlugins.clickUploadPlugin();
				await expect( uploadForm.getByLabel( 'Plugin zip file' ) ).toBeEnabled();
				await expect( uploadForm.getByRole( 'button', { name: 'Install Now' } ) ).toBeDisabled();
			} );
		} );
	}
);
