/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useCheckoutMigrationIntroductoryOfferSticker } from '../use-checkout-migration-introductory-offer-sticker';

const mockAddMigrationSticker = vi.fn();
vi.mock( '../use-migration-sticker', () => ( {
	useMigrationStickerMutation: () => ( {
		addMigrationSticker: mockAddMigrationSticker,
		addMutationRest: { isIdle: true, isPending: false, isSuccess: false },
	} ),
} ) );

const SITE_ID = 123;

function renderWithSearch( search: string, { siteId }: { siteId?: number } = { siteId: SITE_ID } ) {
	window.history.replaceState( null, '', `/checkout/example.com/business${ search }` );
	return renderHook( () => useCheckoutMigrationIntroductoryOfferSticker( siteId, null ) );
}

describe( 'useCheckoutMigrationIntroductoryOfferSticker', () => {
	beforeEach( () => {
		mockAddMigrationSticker.mockClear();
	} );

	it( 'does not add the sticker for visitors from /move', () => {
		const { result } = renderWithSearch( '?ref=move-lp' );

		expect( result.current.shouldSetMigrationSticker ).toBe( false );
		expect( mockAddMigrationSticker ).not.toHaveBeenCalled();
	} );

	it( 'does not add the sticker when the checkout back URL came from /move', () => {
		const backUrl = encodeURIComponent( 'https://wordpress.com/setup/site-migration?ref=move-lp' );
		const { result } = renderWithSearch( `?checkoutBackUrl=${ backUrl }` );

		expect( result.current.shouldSetMigrationSticker ).toBe( false );
		expect( mockAddMigrationSticker ).not.toHaveBeenCalled();
	} );

	it( 'still adds the sticker for visitors from the logged-out homepage', () => {
		const { result } = renderWithSearch( '?ref=logged-out-homepage-lp' );

		expect( result.current.shouldSetMigrationSticker ).toBe( true );
		expect( mockAddMigrationSticker ).toHaveBeenCalledWith( SITE_ID );
	} );

	it( 'still adds the sticker when the introductory offer is requested', () => {
		const { result } = renderWithSearch( '?introductoryOffer=1' );

		expect( result.current.shouldSetMigrationSticker ).toBe( true );
		expect( mockAddMigrationSticker ).toHaveBeenCalledWith( SITE_ID );
	} );

	it( 'does not add the sticker without a site', () => {
		const { result } = renderWithSearch( '?ref=logged-out-homepage-lp', { siteId: undefined } );

		expect( result.current.shouldSetMigrationSticker ).toBe( false );
		expect( mockAddMigrationSticker ).not.toHaveBeenCalled();
	} );
} );
