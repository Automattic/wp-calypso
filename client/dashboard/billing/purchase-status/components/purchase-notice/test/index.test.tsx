/**
 * @vitest-environment jsdom
 */

import { purchaseQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { PurchaseNotice } from '..';
import { queryClient, render, renderLoaded } from '../../../../../test-utils';
import { getRenewUrlForPurchases } from '../../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

vi.mock( '../../../../../utils/purchase', async () => ( {
	...( await vi.importActual< typeof import( '../../../../../utils/purchase' ) >(
		'../../../../../utils/purchase'
	) ),
	getRenewUrlForPurchases: vi.fn( () => '#renew' ),
} ) );

vi.mock( '@automattic/calypso-config', () => {
	const fn = vi.fn( () => '' );
	return {
		...Object.assign( fn, {
			__esModule: true,
			default: fn,
			isEnabled: vi.fn( () => false ),
			serverEnvId: 'dashboard-development',
		} ),
	};
} );

vi.mock( '../../../../../app-dotcom/routes/me/billing/purchases/purchase/route', async () => {
	const { useRouterState } =
		await vi.importActual< typeof import( '@tanstack/react-router' ) >( '@tanstack/react-router' );
	const actual = await vi.importActual<
		typeof import( '../../../../../app-dotcom/routes/me/billing/purchases/purchase/route' )
	>( '../../../../../app-dotcom/routes/me/billing/purchases/purchase/route' );
	return {
		...actual,
		billingPurchaseRoute: {
			...actual.billingPurchaseRoute,
			// The test router has only a root route, so read its parsed search directly.
			useSearch: () =>
				useRouterState( {
					select: ( state: { location: { search: unknown } } ) => state.location.search,
				} ),
		},
	};
} );

function setSearch( search: string ) {
	window.history.replaceState( null, '', `/me/billing/purchases/1245242${ search }` );
}

function makePurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 1245242,
		user_id: 1,
		blog_id: 253964809,
		product_name: 'WordPress.com Personal',
		product_slug: 'personal-bundle',
		is_plan: true,
		domain: 'example.wordpress.com',
		expiry_date: '2027-04-06T12:00:00+00:00',
		...overrides,
	} as Purchase;
}

function mockRequests( sitePurchases: Partial< Purchase >[] = [] ) {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } );
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/upgrades' )
		.query( true )
		.reply( 200, sitePurchases );
}

function daysFromNow( days: number ): string {
	return new Date( Date.now() + days * 24 * 60 * 60 * 1000 ).toISOString();
}

function makeRenewableDomainPurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return makePurchase( {
		product_name: 'Domain Registration',
		product_slug: 'domain_reg',
		is_plan: false,
		is_domain: true,
		is_domain_registration: true,
		is_renewable: true,
		can_explicit_renew: true,
		subscription_status: 'active',
		site_slug: 'example.wordpress.com',
		...overrides,
	} );
}

describe( '<PurchaseNotice />', () => {
	beforeEach( () => {
		setSearch( '' );
		mockRequests();
	} );

	test( 'shows the cancelled notice with the expiry date after a cancel', async () => {
		setSearch( '?cancelled=true' );
		await renderLoaded( <PurchaseNotice purchase={ makePurchase() } /> );

		expect(
			await screen.findByText(
				'Your subscription is cancelled and you won’t be billed again. You’ll continue to have access to the plan until April 6, 2027.'
			)
		).toBeVisible();
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
	} );

	test( 'shows the backup link in the cancelled notice for an Atomic site', async () => {
		setSearch( '?cancelled=true' );
		await renderLoaded(
			<PurchaseNotice purchase={ makePurchase( { will_atomic_revert_after_removal: true } ) } />
		);

		expect(
			await screen.findByText(
				'Your subscription is cancelled and you won’t be billed again. Your site stays live until April 6, 2027. Download a backup to save your content, themes, and plugins.'
			)
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: /^Download backup/ } ) ).toHaveAttribute(
			'href',
			'https://example.wordpress.com/wp-admin/export.php'
		);
		expect( screen.getByRole( 'link', { name: /^Download backup/ } ) ).toHaveAttribute(
			'target',
			'_blank'
		);
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
	} );

	test( 'shows the cancelled notice after the param is cleared from the URL', async () => {
		setSearch( '?cancelled=true' );
		await renderLoaded( <PurchaseNotice purchase={ makePurchase() } /> );

		await screen.findByText( /Your subscription is cancelled/ );
		await waitFor( () => expect( window.location.search ).toBe( '' ) );

		expect( screen.getByText( /Your subscription is cancelled/ ) ).toBeVisible();
	} );

	test( 'hides the cancelled notice when it is dismissed', async () => {
		const user = userEvent.setup();
		setSearch( '?cancelled=true' );
		await renderLoaded( <PurchaseNotice purchase={ makePurchase() } /> );

		await screen.findByText( /Your subscription is cancelled/ );
		await user.click( screen.getByRole( 'button', { name: 'Dismiss' } ) );

		expect( screen.queryByText( /Your subscription is cancelled/ ) ).not.toBeInTheDocument();
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
	} );

	test( 'closes the cancelled notice once auto-renew is back on', async () => {
		const user = userEvent.setup();
		setSearch( '?cancelled=true' );
		const purchase = makePurchase( { subscription_status: 'active', is_rechargeable: true } );
		const enableAutoRenew = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/upgrades/1245242/enable-auto-renew' )
			.reply( 200, { success: true, upgrade: {} } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades/1245242' )
			.query( true )
			.reply( 200, { ...purchase, is_auto_renew_enabled: true } );
		mockRequests();
		queryClient.setQueryData( purchaseQuery( purchase.ID ).queryKey, purchase );
		// Like the purchase page, re-render with the purchase that the mutation refetches.
		function Page() {
			const { data } = useQuery( { ...purchaseQuery( purchase.ID ), staleTime: Infinity } );
			return data ? <PurchaseNotice purchase={ data } /> : null;
		}
		await renderLoaded( <Page />, { queryClient } );

		await screen.findByText( /Your subscription is cancelled/ );
		await user.click( screen.getByRole( 'button', { name: 'Turn on auto-renew' } ) );

		await waitFor( () => expect( enableAutoRenew.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect( screen.queryByText( /Your subscription is cancelled/ ) ).not.toBeInTheDocument()
		);
	} );

	test( 'links a purchase without a chargeable payment method to adding one', async () => {
		setSearch( '?cancelled=true&intent=auto-renew' );
		await renderLoaded(
			<PurchaseNotice
				purchase={ makePurchase( { subscription_status: 'active', is_rechargeable: false } ) }
			/>
		);

		await screen.findByText( /Auto-renew has been disabled/ );
		expect( screen.getByRole( 'link', { name: 'Turn on auto-renew' } ) ).toBeVisible();
	} );

	test( 'shows the free month notice after a free month is added', async () => {
		setSearch( '?free_month=true' );
		await renderLoaded( <PurchaseNotice purchase={ makePurchase() } /> );

		expect(
			await screen.findByText( 'Your free month is added to your account! Enjoy!' )
		).toBeVisible();
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
	} );

	test( 'hides the free month notice when it is dismissed', async () => {
		const user = userEvent.setup();
		setSearch( '?free_month=true' );
		await renderLoaded( <PurchaseNotice purchase={ makePurchase() } /> );

		await screen.findByText( 'Your free month is added to your account! Enjoy!' );
		await user.click( screen.getByRole( 'button', { name: 'Dismiss' } ) );

		expect(
			screen.queryByText( 'Your free month is added to your account! Enjoy!' )
		).not.toBeInTheDocument();
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
	} );

	test( 'removes the notice params it shows and keeps the rest', async () => {
		setSearch(
			'?cancelled=true&intent=auto-renew&downgraded=true&free_month=true&plan_changed=true&delayed_downgrade_scheduled=true&upgraded=true&keep=1'
		);
		render( <PurchaseNotice purchase={ makePurchase() } /> );

		await waitFor( () => expect( window.location.search ).toBe( '?keep=1' ) );
	} );

	describe( 'other renewable purchases on the site', () => {
		const currentPurchase = makeRenewableDomainPurchase( {
			meta: 'example.com',
			expiry_status: 'auto-renewing',
			expiry_date: daysFromNow( 300 ),
		} );

		test( 'renews only the purchases the user owns', async () => {
			const user = userEvent.setup();
			nock.cleanAll();
			mockRequests( [
				currentPurchase,
				makeRenewableDomainPurchase( {
					ID: 2,
					user_id: 2,
					meta: 'other-owner.fr',
					expiry_status: 'manual-renew',
					expiry_date: daysFromNow( 20 ),
				} ),
				makeRenewableDomainPurchase( {
					ID: 3,
					meta: 'example.fr',
					expiry_status: 'manual-renew',
					expiry_date: daysFromNow( 20 ),
				} ),
			] );
			nock( 'https://public-api.wordpress.com' )
				.get( `/rest/v1.1/sites/${ currentPurchase.site_slug }` )
				.query( true )
				.reply( 200, { ID: currentPurchase.blog_id, slug: currentPurchase.site_slug } );
			await renderLoaded( <PurchaseNotice purchase={ currentPurchase } /> );

			await user.click( await screen.findByRole( 'button', { name: 'Renew Now' } ) );

			expect( getRenewUrlForPurchases ).toHaveBeenCalledWith( [
				expect.objectContaining( { ID: 3 } ),
			] );
		} );
	} );
} );
