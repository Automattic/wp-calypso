import { visitA4ADashboard } from '../../lib/a4a-dashboard-helpers';
import { expect, tags, test } from '../../lib/pw-base';

/**
 * Verify an agency can use the Automattic for Agencies Dashboard
 */
test.describe( 'Automattic For Agencies: Dashboard', { tag: [ tags.A8C_FOR_AGENCIES ] }, () => {
	test( 'As an agency owner, I can see my agency and the sites it manages', async ( {
		accountAgency,
		page,
	} ) => {
		await test.step( `Given I am authenticated as '${ accountAgency.accountName }'`, async () => {
			await accountAgency.authenticate( page );
		} );

		await test.step( 'When I visit the Automattic For Agencies Dashboard', async () => {
			await visitA4ADashboard( page, '/overview' );
		} );

		await test.step( 'Then I see the overview of my agency', async () => {
			await expect(
				page.getByRole( 'heading', { name: 'E2E Flow Testing for A4A', level: 1 } )
			).toBeVisible( { timeout: 30 * 1000 } );
		} );

		await test.step( 'When I visit the Sites page', async () => {
			await visitA4ADashboard( page, '/sites' );
		} );

		await test.step( 'Then I see a site my agency manages', async () => {
			await expect( page.getByRole( 'heading', { name: 'Sites', level: 1 } ) ).toBeVisible();
			await expect(
				page.getByText( accountAgency.getSiteURL( { protocol: false } ) ).first()
			).toBeVisible( { timeout: 30 * 1000 } );
		} );
	} );
} );
