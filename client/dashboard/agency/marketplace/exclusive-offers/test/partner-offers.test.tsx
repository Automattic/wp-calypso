/**
 * @vitest-environment jsdom
 */
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import PartnerOffers from '../partner-offers';

const LINKS = {
	hostingWpcom: '/marketplace/hosting/wpcom',
	hostingPressable: '/marketplace/hosting/pressable',
	referPressablePremium: '/marketplace/hosting/refer-pressable-premium-plan',
	referEnterprise: '/marketplace/hosting/refer-enterprise-hosting',
	products: '/marketplace/products',
	woopayments: '/woopayments/overview',
};

describe( '<PartnerOffers>', () => {
	test( 'renders plain anchors for in-app CTAs without a router', async () => {
		render( <PartnerOffers links={ LINKS } shouldUseRouterLink={ false } /> );

		expect( await screen.findByRole( 'link', { name: 'Refer WordPress VIP' } ) ).toHaveAttribute(
			'href',
			'/marketplace/hosting/refer-enterprise-hosting'
		);
		expect( screen.getByRole( 'link', { name: 'Earn with WooPayments' } ) ).toHaveAttribute(
			'href',
			'/woopayments/overview'
		);
		expect( screen.getAllByRole( 'link', { name: 'Refer Woo' } )[ 0 ] ).toHaveAttribute(
			'href',
			'/marketplace/products?category=woocommerce'
		);
	} );

	test( 'lists Avalara under trusted partners instead of the exclusive offers', async () => {
		render( <PartnerOffers links={ LINKS } shouldUseRouterLink={ false } /> );

		expect( await screen.findByRole( 'heading', { name: 'Trusted partners' } ) ).toBeVisible();
		expect(
			screen.getByRole( 'link', { name: 'Explore ShipStation (opens in a new tab)' } )
		).toHaveAttribute( 'href', 'https://www.shipstation.com/partnership-options/' );
		expect(
			screen.queryByRole( 'link', { name: 'Explore Packlink PRO' } )
		).not.toBeInTheDocument();
		expect(
			screen.getAllByRole( 'link', { name: 'Explore Avalara (opens in a new tab)' } )
		).toHaveLength( 1 );
	} );

	test( 'groups the offers by how the agency earns and narrows to one group', async () => {
		render( <PartnerOffers links={ LINKS } shouldUseRouterLink={ false } /> );

		expect( screen.getByRole( 'heading', { name: 'Refer and earn' } ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { name: 'Resell and save' } ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'radio', { name: 'Resell' } ) );

		expect( screen.queryByRole( 'heading', { name: 'Refer and earn' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'heading', { name: 'Trusted partners' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Save on Pressable' } ) ).toBeVisible();
	} );

	test( 'records a dedicated event when a trusted partner CTA is clicked', async () => {
		const recordTracksEvent = vi.fn();
		render(
			<PartnerOffers
				links={ LINKS }
				shouldUseRouterLink={ false }
				recordTracksEvent={ recordTracksEvent }
			/>
		);

		await userEvent.click(
			screen.getByRole( 'link', { name: 'Explore Avalara (opens in a new tab)' } )
		);

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_exclusive_offers_cta_click', {
			offer_id: 'avalara-partner-program-refer',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_a4a_exclusive_offers_trusted_partner_avalara_click'
		);
	} );
} );
