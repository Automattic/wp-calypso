/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../test-utils';
import { withFullPlanName, withPressablePlan } from '../plan-field';
import type { AgencySite, Site } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

const API = 'https://public-api.wordpress.com';

const signature4 = {
	name: 'Pressable Signature 4',
	slug: 'pressable-signature-4',
	product_id: 104,
	metadata: { category: 'signature', sites: 10, visits: 100000, storage: 50, php_worker_count: 5 },
};

const signature4License = {
	license_key: 'pressable-signature-4_abc',
	product_id: signature4.product_id,
	referral: null,
	revoked_at: null,
	quantity: null,
};

const renderSharedPlan = vi.fn( () => <span>Jetpack Complete</span> );

const sharedPlanField: Field< AgencySite > = {
	id: 'plan',
	label: 'Plan',
	render: renderSharedPlan,
};

function mockAgency( licenses: unknown[], { productsReady = Promise.resolve() } = {} ) {
	nock( API )
		.get( '/wpcom/v2/agency' )
		.query( true )
		.reply( 200, [ { id: 1 } ] );
	nock( API )
		.get( '/wpcom/v2/agency/products' )
		.query( true )
		.reply( async () => {
			await productsReady;
			return [ 200, [ { slug: 'pressable-hosting', products: [ signature4 ] } ] ];
		} );
	return nock( API )
		.get( '/wpcom/v2/jetpack-licensing/licenses' )
		.query( true )
		.reply( 200, { items: licenses, total_pages: 1 } );
}

function renderPlanCell( item: AgencySite ) {
	const PlanCell = withPressablePlan( sharedPlanField )!.render!;
	return render( <PlanCell item={ item } field={ {} as never } /> );
}

describe( 'withPressablePlan', () => {
	test( 'shows the agency’s Pressable plan for a Pressable site', async () => {
		mockAgency( [ signature4License ] );

		renderPlanCell( { blog_id: 1, hosting_provider_guess: 'pressable' } as AgencySite );

		expect( await screen.findByText( 'Pressable Signature 4' ) ).toBeVisible();
		expect( screen.queryByText( 'Jetpack Complete' ) ).not.toBeInTheDocument();
	} );

	test( 'does not show the site’s own plan while the plan catalog loads', async () => {
		renderSharedPlan.mockClear();
		let releaseProducts = () => {};
		const productsReady = new Promise< void >( ( resolve ) => {
			releaseProducts = resolve;
		} );
		const licenses = mockAgency( [ signature4License ], { productsReady } );

		renderPlanCell( { blog_id: 1, hosting_provider_guess: 'pressable' } as AgencySite );

		await waitFor( () => expect( licenses.isDone() ).toBe( true ) );
		expect( renderSharedPlan ).not.toHaveBeenCalled();

		releaseProducts();
		expect( await screen.findByText( 'Pressable Signature 4' ) ).toBeVisible();
		expect( renderSharedPlan ).not.toHaveBeenCalled();
	} );

	test( 'keeps the site’s own plan when the agency has no Pressable plan', async () => {
		mockAgency( [] );

		renderPlanCell( { blog_id: 1, hosting_provider_guess: 'pressable' } as AgencySite );

		expect( await screen.findByText( 'Jetpack Complete' ) ).toBeVisible();
	} );

	test( 'keeps the site’s own plan for other hosts', () => {
		renderPlanCell( { blog_id: 1, hosting_provider_guess: 'unknown' } as AgencySite );

		expect( screen.getByText( 'Jetpack Complete' ) ).toBeVisible();
	} );
} );

describe( 'withFullPlanName', () => {
	beforeEach( () => {
		nock( API ).persist().get( '/rest/v1.2/me/purchases' ).query( true ).reply( 200, [] );
	} );

	test( 'shows the full name of a WordPress.com plan', () => {
		const PlanCell = withFullPlanName( { id: 'plan' } ).render!;
		const site = {
			ID: 1,
			plan: {
				product_slug: 'business-bundle',
				product_name_short: 'Business',
				product_name: 'WordPress.com Business',
			},
		} as Site;

		render( <PlanCell item={ site } field={ {} as never } /> );

		expect( screen.getByText( 'WordPress.com Business' ) ).toBeVisible();
	} );

	test( 'keeps the staging label for a staging site', () => {
		const PlanCell = withFullPlanName( { id: 'plan' } ).render!;
		const site = {
			ID: 1,
			is_wpcom_staging_site: true,
			plan: {
				product_slug: 'business-bundle',
				product_name_short: 'Business',
				product_name: 'WordPress.com Business',
			},
		} as Site;

		render( <PlanCell item={ site } field={ {} as never } /> );

		expect( screen.getByText( 'Staging Site' ) ).toBeVisible();
	} );
} );
