/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { render } from '../../test-utils';
import { OfferBanner } from '../components/offer-banner';
import { OfferCard } from '../components/offer-card';
import { OfferDialog } from '../components/offer-dialog';
import { offersPrototypeActions, resetOffersPrototypeStoreForTests } from '../store';

describe( 'offer surfaces', () => {
	beforeEach( () => {
		window.localStorage.clear();
		resetOffersPrototypeStoreForTests();
		// These tests are about each surface, not about which offer the account earns.
		offersPrototypeActions.setRelevantOnly( false );
	} );

	test( 'shows the banner when there is no splash on the screen', () => {
		offersPrototypeActions.setSurface( 'splash', false );
		render( <OfferBanner /> );
		expect( screen.getByRole( 'region', { name: /Try Business free for 14 days/ } ) ).toBeVisible();
		expect( screen.getByRole( 'timer' ) ).toBeInTheDocument();
	} );

	test( 'does not repeat the splash offer on Home, while it is open or after it closes', () => {
		offersPrototypeActions.setSurface( 'splash', true );
		const { unmount } = render( <OfferBanner /> );
		expect( screen.queryByRole( 'region' ) ).not.toBeInTheDocument();
		unmount();

		offersPrototypeActions.closeDialog();
		render( <OfferBanner /> );
		expect( screen.queryByRole( 'region' ) ).not.toBeInTheDocument();
	} );

	test( 'retires the Home banner after a few page loads', () => {
		offersPrototypeActions.setSurface( 'splash', false );
		for ( let load = 0; load < 3; load++ ) {
			const { unmount } = render( <OfferBanner /> );
			expect( screen.getByRole( 'region' ) ).toBeVisible();
			unmount();
			// A new page load: the same stored views, not yet counted.
			resetOffersPrototypeStoreForTests();
		}
		render( <OfferBanner /> );
		expect( screen.queryByRole( 'region' ) ).not.toBeInTheDocument();
	} );

	test( 'hides the banner when the Home surface is off', () => {
		offersPrototypeActions.setSurface( 'home', false );
		render( <OfferBanner /> );
		expect( screen.queryByRole( 'region' ) ).not.toBeInTheDocument();
	} );

	test( 'hides the banner once its offer has ended', () => {
		offersPrototypeActions.setSurface( 'splash', false );
		offersPrototypeActions.setFeaturedDeadlineIn( 0 );
		render( <OfferBanner /> );
		expect( screen.queryByRole( 'region' ) ).not.toBeInTheDocument();
	} );

	test( 'opens the splash on a first visit and not after it has been seen', () => {
		offersPrototypeActions.setSurface( 'splash', true );
		const { unmount } = render( <OfferDialog /> );
		expect( screen.getByRole( 'dialog' ) ).toBeInTheDocument();
		unmount();

		offersPrototypeActions.replaySplash();
		offersPrototypeActions.closeDialog();
		render( <OfferDialog /> );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	test( 'takes an ended offer off the Offers page call to action', () => {
		offersPrototypeActions.setFeaturedDeadlineIn( 0 );
		render( <OfferCard offerId="business-trial" /> );
		expect( screen.getByText( 'This offer has ended' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: /Start my free trial/ } ) ).not.toBeInTheDocument();
	} );

	test( 'an always-on offer shows how many sites got it, not a countdown', () => {
		render( <OfferBanner offerId="free-domain" /> );
		expect( screen.getByText( 'sites got a free domain' ) ).toBeInTheDocument();
		expect( screen.getByText( '9,840' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'timer' ) ).not.toBeInTheDocument();
	} );

	test( 'an offer that ends keeps its countdown', () => {
		render( <OfferBanner offerId="business-trial" /> );
		expect( screen.getByRole( 'timer' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'sites got a free domain' ) ).not.toBeInTheDocument();
	} );
} );
