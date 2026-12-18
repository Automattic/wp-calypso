/**
 * @vitest-environment jsdom
 */
import '@testing-library/jest-dom';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import WpcomSection from '..';
import { render } from '../../../../../test-utils';
import type { AgencyProduct } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';

const personal: AgencyProduct = {
	name: 'WordPress.com Personal',
	slug: 'wpcom-hosting-personal',
	product_id: 3350,
	currency: 'USD',
	family_slug: 'wpcom-hosting',
	monthly_price: 6,
	yearly_price: 48,
};

const premium: AgencyProduct = {
	...personal,
	name: 'WordPress.com Premium',
	slug: 'wpcom-hosting-premium',
	product_id: 3352,
	monthly_price: 12,
	yearly_price: 96,
};

const plan: AgencyProduct = {
	name: 'WordPress.com Business',
	slug: 'wpcom-hosting-business',
	product_id: 1,
	currency: 'USD',
	family_slug: 'wpcom-hosting',
	monthly_price: 25,
	yearly_price: 250,
};

// The development CTA opens the configuration modal in place, which needs an
// agency to create against and an address to suggest.
function mockDevSiteModal( approvalStatus = 'approved' ) {
	nock( API )
		.persist()
		.get( '/wpcom/v2/agency' )
		.query( true )
		.reply( 200, [ { id: 1, approval_status: approvalStatus } ] );
	nock( API )
		.persist()
		.get( '/wpcom/v2/site-suggestions' )
		.reply( 200, { suggestions: [ { title: 'Rambling Thoughts' } ] } );
	nock( API )
		.persist()
		.get( '/rest/v1.1/domains/suggestions' )
		.query( true )
		.reply( 200, [ { domain_name: 'ramblingthoughts.wordpress.com' } ] );
}

function renderSection( props: Partial< React.ComponentProps< typeof WpcomSection > > = {} ) {
	return render(
		<WpcomSection
			plans={ [ plan ] }
			term="monthly"
			isReferralMode={ false }
			ownedSites={ 0 }
			isOwnedSitesReady
			isAgencyApproved
			availableDevSites={ 3 }
			getCartQuantity={ () => undefined }
			onAddToCart={ vi.fn() }
			onOpenCart={ vi.fn() }
			{ ...props }
		/>
	);
}

const devSiteButton = () => screen.getByRole( 'button', { name: 'Create a development site' } );

describe( '<WpcomSection>', () => {
	beforeEach( () => {
		sessionStorage.clear();
	} );

	test( 'shows when the selected sites are already in the cart', async () => {
		mockDevSiteModal();
		sessionStorage.setItem( 'a4a-marketplace-slider-wpcom-quantity', '4' );
		const onAddToCart = vi.fn();
		const onOpenCart = vi.fn();

		const { unmount } = renderSection( { getCartQuantity: () => 4, onAddToCart, onOpenCart } );
		await userEvent.click( screen.getByRole( 'button', { name: 'View in cart' } ) );
		expect( onOpenCart ).toHaveBeenCalled();
		expect( onAddToCart ).not.toHaveBeenCalled();
		unmount();

		renderSection( { getCartQuantity: () => 2, onAddToCart, onOpenCart } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Update cart to 4 sites' } ) );
		expect( onAddToCart ).toHaveBeenCalledWith( plan, 4 );
	} );

	test( 'configures the development site in place rather than leaving for the classic page', async () => {
		mockDevSiteModal();
		const { recordTracksEvent } = renderSection();

		await userEvent.click( devSiteButton() );

		expect(
			await screen.findByRole( 'dialog', { name: 'Configure your new site' } )
		).toBeVisible();
		await waitFor( () =>
			expect( screen.getByLabelText( 'Site address' ) ).toHaveValue( 'ramblingthoughts' )
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_a4a_hosting_page_create_wpcom_dev_site_click'
		);
	} );

	test( 'blocks the development CTA with no free licenses left', () => {
		mockDevSiteModal();
		renderSection( { availableDevSites: 0 } );

		expect( devSiteButton() ).toBeDisabled();
	} );

	test( 'opens the approval gate instead of the configuration while the agency is in review', async () => {
		mockDevSiteModal( 'pending' );
		renderSection( { isAgencyApproved: false } );

		await waitFor( () => expect( devSiteButton() ).toBeEnabled() );
		await userEvent.click( devSiteButton() );

		expect(
			await screen.findByRole( 'dialog', {
				name: 'Development sites unlock once you’re approved',
			} )
		).toBeVisible();
		expect(
			screen.queryByRole( 'dialog', { name: 'Configure your new site' } )
		).not.toBeInTheDocument();
	} );

	describe( 'with a choice of plans', () => {
		const business: AgencyProduct = {
			...plan,
			tier_monthly_prices: [
				{ units: 5, price: 22.5 },
				{ units: 10, price: 20 },
			],
		};
		const plans = [ personal, premium, business ];
		const planRadio = ( name: string ) =>
			within( screen.getByRole( 'radiogroup', { name: 'Plan' } ) ).getByRole( 'radio', {
				name: new RegExp( `^${ name }` ),
			} );

		test( 'lists the plans with Business selected', () => {
			mockDevSiteModal();
			renderSection( { plans } );

			const radios = within( screen.getByRole( 'radiogroup', { name: 'Plan' } ) ).getAllByRole(
				'radio'
			);
			expect( radios.map( ( radio ) => radio.textContent ) ).toEqual( [
				expect.stringMatching( /^Personal/ ),
				expect.stringMatching( /^Premium/ ),
				expect.stringMatching( /^Business/ ),
			] );
			expect( planRadio( 'Business' ) ).toHaveAttribute( 'aria-checked', 'true' );
		} );

		test( 'sells Personal at one price per site, without the volume tiers', async () => {
			mockDevSiteModal();
			const { recordTracksEvent } = renderSection( { plans } );
			expect( screen.getByText( '1–4 sites' ) ).toBeVisible();

			await userEvent.click( planRadio( 'Personal' ) );

			expect( planRadio( 'Personal' ) ).toHaveAttribute( 'aria-checked', 'true' );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_a4a_marketplace_hosting_wpcom_select_plan',
				{ slug: 'wpcom-hosting-personal' }
			);
			expect(
				screen.getByText( 'Same price for every site. Volume pricing is on Business.' )
			).toBeVisible();
			expect( screen.queryByText( '1–4 sites' ) ).not.toBeInTheDocument();
		} );

		test( 'prices Personal without waiting for the owned sites', async () => {
			mockDevSiteModal();
			renderSection( { plans, isOwnedSitesReady: false } );
			expect( screen.getByRole( 'button', { name: 'Add 1 site to cart' } ) ).toBeDisabled();

			await userEvent.click( planRadio( 'Personal' ) );

			expect( screen.getByRole( 'button', { name: 'Add 1 site to cart' } ) ).toBeEnabled();
		} );

		test( 'refers the chosen plan to a client', async () => {
			mockDevSiteModal();
			const onAddToCart = vi.fn();
			renderSection( { plans, isReferralMode: true, onAddToCart } );

			await userEvent.click( planRadio( 'Personal' ) );
			await userEvent.click( screen.getByRole( 'button', { name: 'Add to referral' } ) );

			expect( onAddToCart ).toHaveBeenCalledWith( personal, 1 );
		} );

		test( 'counts the owned Business sites for Business only', async () => {
			mockDevSiteModal();
			renderSection( { plans, ownedSites: 40 } );
			expect( screen.getByText( 'You own 40 sites' ) ).toBeVisible();

			await userEvent.click( planRadio( 'Premium' ) );

			expect( screen.queryByText( 'You own 40 sites' ) ).not.toBeInTheDocument();
			expect( screen.getByText( 'How many sites do you need?' ) ).toBeVisible();
		} );

		test( 'hides the tier table once a single price is left', () => {
			mockDevSiteModal();
			const { unmount } = renderSection( { plans, ownedSites: 0 } );
			expect( screen.getByText( '10 or more sites' ) ).toBeVisible();
			unmount();

			renderSection( { plans, ownedSites: 12 } );
			expect( screen.queryByText( '10 or more sites' ) ).not.toBeInTheDocument();
		} );

		test( 'names the plan that replaces another one in the cart', async () => {
			mockDevSiteModal();
			const onAddToCart = vi.fn();
			renderSection( {
				plans,
				getCartQuantity: ( candidate ) => ( candidate.slug === business.slug ? 2 : undefined ),
				onAddToCart,
			} );

			await userEvent.click( planRadio( 'Personal' ) );
			await userEvent.click(
				screen.getByRole( 'button', { name: 'Update cart to 1 Personal site' } )
			);

			expect( onAddToCart ).toHaveBeenCalledWith( personal, 1 );
		} );
	} );
} );
