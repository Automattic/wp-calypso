/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { SelectTargetSite } from '..';
import { render } from '../../../../../test-utils';
import type { Purchase, Site, SiteTransferTargets } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';

vi.mock( '../../../../../app/help-center', () => ( {
	useHelpCenter: () => ( { setNewMessagingChat: vi.fn() } ),
} ) );

const purchase = {
	ID: 10,
	user_id: 1,
	blog_id: 100,
	site_slug: 'wrong.wordpress.com',
	product_name: 'Business',
	product_slug: 'business-bundle',
	is_plan: true,
} as Purchase;

function makeSite( ID: number, name: string ): Site {
	return {
		ID,
		name,
		slug: `site${ ID }.wordpress.com`,
		URL: `https://site${ ID }.wordpress.com`,
		capabilities: { manage_options: true },
		site_migration: { migration_status: '' },
	} as Site;
}

function mockSites() {
	nock( API )
		.get( '/rest/v1.2/me/sites' )
		.query( true )
		.reply( 200, {
			sites: [
				makeSite( 201, 'Free Site' ),
				makeSite( 202, 'Plan Site' ),
				makeSite( 203, 'Holding Site' ),
			],
		} );
}

function mockTargets( targets: SiteTransferTargets ) {
	return nock( API )
		.get( '/wpcom/v2/upgrades/10/site-transfer/targets' )
		.query( true )
		.reply( 200, targets );
}

describe( '<SelectTargetSite />', () => {
	test( 'explains why a site can’t receive the purchase, and drops sites the server leaves out', async () => {
		mockSites();
		mockTargets( {
			purchase_blockers: [],
			targets: [
				{ blog_id: 201, blockers: [] },
				{
					blog_id: 202,
					blockers: [ { code: 'target_has_plan', message: 'That site already has a plan.' } ],
				},
			],
		} );
		// The page refills after the holding site is dropped, and is checked again.
		mockTargets( {
			purchase_blockers: [],
			targets: [
				{ blog_id: 201, blockers: [] },
				{
					blog_id: 202,
					blockers: [ { code: 'target_has_plan', message: 'That site already has a plan.' } ],
				},
			],
		} );

		render( <SelectTargetSite purchase={ purchase } onSiteSelect={ vi.fn() } /> );

		await waitFor( () => expect( screen.queryByText( 'Holding Site' ) ).not.toBeInTheDocument() );
		await waitFor( () =>
			expect( screen.getByText( 'That site already has a plan.' ) ).toBeVisible()
		);
		expect( screen.getByText( 'Free Site' ) ).toBeVisible();
	} );

	test( 'explains why the purchase can’t move at all, instead of listing sites', async () => {
		mockSites();
		mockTargets( {
			purchase_blockers: [
				{ code: 'plan_is_p2', message: 'P2 plans can’t be moved to another site.' },
			],
			targets: [],
		} );

		render( <SelectTargetSite purchase={ purchase } onSiteSelect={ vi.fn() } /> );

		expect( await screen.findByText( 'P2 plans can’t be moved to another site.' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Chat with us' } ) ).toBeVisible();
		expect( screen.queryByText( 'Free Site' ) ).not.toBeInTheDocument();
	} );
} );
