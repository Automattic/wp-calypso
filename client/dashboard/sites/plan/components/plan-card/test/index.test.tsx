/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url": "http://my.a4a.localhost/"}
 */

import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { render } from '../../../../../test-utils';
import { dashboardLink, wpcomLink } from '../../../../../utils/link';
import PlanCard from '../index';
import type { AppConfig } from '../../../../../app/context';
import type { Site } from '@automattic/api-core';

const site = {
	ID: 123,
	slug: 'example.com',
	is_wpcom_atomic: true,
	plan: { product_slug: 'business-bundle', product_name_short: 'Business' },
} as unknown as Site;

function mockMediaStorage() {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ site.ID }/media-storage` )
		.query( true );
}

const mediaStorage = { max_storage_bytes: 1000, storage_used_bytes: 100 };

function mockPlans() {
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.4/sites/${ site.ID }/plans` )
		.query( true )
		.reply( 200, {
			plans: {
				1: { id: 456, current_plan: true, original_price: { amount: 0 }, cost_overrides: [] },
			},
		} );
}

function mockPurchases() {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/upgrades' )
		.query( { site: site.ID } );
}

function mockMetrics() {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/sites/${ site.ID }/hosting/metrics` )
		.query( true )
		.reply( 200, { data: { periods: [] } } );
}

const purchases = [ { ID: '456' } ];

describe( '<PlanCard>', () => {
	beforeEach( () => {
		mockPlans();
		mockPurchases().reply( 200, purchases );
		mockMetrics();
	} );

	test( 'links the plan and purchases to WordPress.com when the app has no billing routes', async () => {
		const withoutBillingRoutes: AppConfig = {
			...APP_CONTEXT_DEFAULT_CONFIG,
			supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, me: false },
		};
		mockMediaStorage().reply( 200, mediaStorage );

		render( <PlanCard site={ site } />, { config: withoutBillingRoutes } );

		const planLink = await screen.findByRole( 'link', { name: /Business/ } );
		const purchasesLink = await screen.findByRole( 'link', { name: /See all purchases/ } );

		expect( planLink ).toHaveAttribute(
			'href',
			expect.stringMatching( /\/purchases\/subscriptions\/example\.com\/456$/ )
		);
		expect( purchasesLink ).toHaveAttribute(
			'href',
			expect.stringMatching( /\/purchases\/subscriptions\/example\.com$/ )
		);
		expect( purchasesLink ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'does not refetch the bandwidth when the hour turns', async () => {
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		vi.setSystemTime( new Date( 2026, 11, 17, 10, 59, 59 ) );
		nock.cleanAll();
		mockPlans();
		const metrics = mockMetrics();
		mockMediaStorage().reply( 200, mediaStorage );
		let sendPurchases = () => {};
		const purchasesSent = new Promise< void >( ( resolve ) => ( sendPurchases = resolve ) );
		mockPurchases().reply( async () => {
			await purchasesSent;
			return [ 200, purchases ];
		} );

		try {
			render( <PlanCard site={ site } /> );

			await waitFor( () => expect( metrics.isDone() ).toBe( true ) );
			vi.setSystemTime( new Date( 2026, 11, 17, 11, 0, 0 ) );
			sendPurchases();

			expect( await screen.findByRole( 'link', { name: /See all purchases/ } ) ).toBeVisible();
		} finally {
			vi.useRealTimers();
		}
	} );

	test( 'shows a preview site the date it is deleted and a link to keep it', async () => {
		const preview = {
			...site,
			slug: 'test.wpcomstaging.com',
			plan: { is_free: true },
		} as Site;
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.reply( 200, {
				preview_sites: [
					{
						blog_id: preview.ID,
						site_slug: preview.slug,
						expires_at: Date.UTC( 2026, 11, 16, 12 ) / 1000,
					},
				],
			} );
		mockMediaStorage().reply( 200, mediaStorage );

		render( <PlanCard site={ preview } /> );

		const deletionDate = await screen.findByText( /deleted on December 16, 2026/ );

		expect( deletionDate ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /Preview/ } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( '/setup/launch-site' )
		);
	} );

	test( 'links a preview to where WordPress.com says to buy it', async () => {
		const preview = {
			...site,
			slug: 'test.wpcomstaging.com',
			plan: { is_free: true },
		} as Site;
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.reply( 200, {
				preview_sites: [
					{
						blog_id: preview.ID,
						site_slug: preview.slug,
						expires_at: Date.UTC( 2026, 11, 16, 12 ) / 1000,
						launch_url:
							'https://wordpress.com/setup/plan-upgrade/plans?siteSlug=test.wpcomstaging.com&hide_free_plan=1&hide_enterprise_plan=1&redirect_to=https%3A%2F%2Fmy.wordpress.com%2Fsites%2Ftest.wpcomstaging.com',
					},
				],
			} );
		mockMediaStorage().reply( 200, mediaStorage );

		render( <PlanCard site={ preview } /> );

		await screen.findByText( /deleted on December 16, 2026/ );
		const link = new URL(
			screen.getByRole( 'link', { name: /Preview/ } ).getAttribute( 'href' ) ?? ''
		);
		// Opened, and landing, on this environment rather than on production.
		expect( link.origin + link.pathname ).toBe( wpcomLink( '/setup/plan-upgrade/plans' ) );
		expect( Object.fromEntries( link.searchParams ) ).toEqual( {
			siteSlug: 'test.wpcomstaging.com',
			hide_free_plan: '1',
			hide_enterprise_plan: '1',
			redirect_to: dashboardLink( '/sites/test.wpcomstaging.com' ),
			back_to: expect.any( String ),
		} );
	} );

	test( 'shows the storage as unavailable when the user cannot read media storage', async () => {
		const onCaughtError = vi.fn();
		mockMediaStorage().reply( 403, {
			error: 'unauthorized',
			message: 'User cannot view media storage limits',
		} );

		render( <PlanCard site={ site } />, { onCaughtError } );

		expect( await screen.findByText( 'Information unavailable' ) ).toBeVisible();
		expect( onCaughtError ).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining( { message: 'User cannot view media storage limits' } ),
			expect.anything()
		);
	} );
} );
