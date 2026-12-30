/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { renderHook } from '@testing-library/react';
import { type MockedFunction, vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import {
	CHECKOUT_REDESIGN_EXPERIMENT,
	useCheckoutRedesignVariant,
} from '../use-checkout-redesign-variant';
import type { CheckoutRedesignPreview } from '../variant';

vi.mock( '@automattic/calypso-config', () => ( {
	default: Object.assign(
		vi.fn( () => 'development' ),
		{ isEnabled: vi.fn() }
	),
} ) );
vi.mock( 'calypso/lib/explat', () => ( { useExperiment: vi.fn() } ) );

const mockIsEnabled = config.isEnabled as MockedFunction< typeof config.isEnabled >;
const mockConfig = config as unknown as MockedFunction< ( key: string ) => string >;
const mockUseExperiment = useExperiment as unknown as MockedFunction<
	( name: string, options: { isEligible: boolean } ) => [ boolean, unknown ]
>;

type Props = {
	isEligibilityLoading: boolean;
	isEligible: boolean;
	preview?: CheckoutRedesignPreview | null;
};

function renderVariant( initialProps: Props ) {
	return renderHook( ( props: Props ) => useCheckoutRedesignVariant( props ), { initialProps } );
}

const askedExPlat = () =>
	mockUseExperiment.mock.calls.some( ( [ , options ] ) => options.isEligible );

describe( 'useCheckoutRedesignVariant', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockIsEnabled.mockReturnValue( true );
		mockConfig.mockReturnValue( 'production' );
		mockUseExperiment.mockReturnValue( [ false, null ] );
	} );

	it( 'is control and never asks ExPlat while the flag is off, even with a preview', () => {
		mockIsEnabled.mockReturnValue( false );
		const { result } = renderVariant( {
			isEligibilityLoading: false,
			isEligible: true,
			preview: { variant: 'faster_to_pay', includeGiftsAndRenewals: false },
		} );
		expect( result.current ).toEqual( {
			variant: 'control',
			source: 'flag_off',
			isLoading: false,
		} );
		expect( askedExPlat() ).toBe( false );
	} );

	it.each( [ true, false ] )(
		'previews signup independently with redesign enabled = %s',
		( enabled ) => {
			mockIsEnabled.mockImplementation(
				( flag ) => flag === 'checkout/single-page-signup' || enabled
			);
			mockConfig.mockReturnValue( 'stage' );
			const { result } = renderVariant( {
				isEligibilityLoading: false,
				isEligible: true,
				preview: { variant: 'single_page_signup', includeGiftsAndRenewals: false },
			} );
			expect( result.current.variant ).toBe( 'single_page_signup' );
			expect( askedExPlat() ).toBe( false );
		}
	);
	it( 'rejects a signup preview passed directly while its flag is off', () => {
		mockIsEnabled.mockImplementation( ( flag ) => flag !== 'checkout/single-page-signup' );
		const { result } = renderVariant( {
			isEligibilityLoading: false,
			isEligible: true,
			preview: { variant: 'single_page_signup', includeGiftsAndRenewals: false },
		} );
		expect( result.current.variant ).toBe( 'control' );
		expect( askedExPlat() ).toBe( false );
	} );
	it.each( [ true, false ] )(
		'keeps domain signup out of ExPlat with its flag enabled = %s',
		( enabled ) => {
			mockIsEnabled.mockImplementation(
				( flag ) => flag === 'checkout/single-page-signup-domains' && enabled
			);
			const { result } = renderVariant( {
				isEligibilityLoading: false,
				isEligible: true,
				preview: { variant: 'single_page_signup_domains', includeGiftsAndRenewals: false },
			} );
			expect( result.current.variant ).toBe( enabled ? 'single_page_signup_domains' : 'control' );
			expect( askedExPlat() ).toBe( false );
		}
	);
	it( 'waits for the cart and site before deciding, without asking ExPlat', () => {
		const { result } = renderVariant( { isEligibilityLoading: true, isEligible: true } );
		expect( result.current.source ).toBe( 'pending' );
		expect( askedExPlat() ).toBe( false );
	} );

	it( 'never asks ExPlat for an ineligible cart, even once it becomes eligible', () => {
		const { result, rerender } = renderVariant( {
			isEligibilityLoading: false,
			isEligible: false,
		} );
		rerender( { isEligibilityLoading: false, isEligible: true } );
		expect( result.current ).toEqual( {
			variant: 'control',
			source: 'ineligible',
			isLoading: false,
		} );
		expect( askedExPlat() ).toBe( false );
	} );

	it( 'shows a preview without asking ExPlat, so QA never counts', () => {
		mockConfig.mockReturnValue( 'development' );
		const { result } = renderVariant( {
			isEligibilityLoading: false,
			isEligible: true,
			preview: { variant: 'price_clarity', includeGiftsAndRenewals: false },
		} );
		expect( result.current ).toEqual( {
			variant: 'price_clarity',
			source: 'preview',
			isLoading: false,
		} );
		expect( askedExPlat() ).toBe( false );
	} );

	it( 'asks ExPlat once eligible, and holds checkout while it answers', () => {
		mockUseExperiment.mockReturnValue( [ true, null ] );
		const { result } = renderVariant( { isEligibilityLoading: false, isEligible: true } );
		expect( mockUseExperiment ).toHaveBeenLastCalledWith( CHECKOUT_REDESIGN_EXPERIMENT, {
			isEligible: true,
		} );
		expect( result.current ).toEqual( { variant: 'control', source: 'explat', isLoading: true } );
	} );

	it.each( [
		[ 'control', 'control' ],
		[ 'faster_to_pay', 'faster_to_pay' ],
		[ 'price_clarity', 'price_clarity' ],
		[ 'something_else', 'control' ],
	] )( 'shows ExPlat’s %s as %s', ( variationName, variant ) => {
		mockUseExperiment.mockReturnValue( [ false, { variationName } ] );
		const { result } = renderVariant( { isEligibilityLoading: false, isEligible: true } );
		expect( result.current ).toEqual( { variant, source: 'explat', isLoading: false } );
	} );

	it( 'shows control when the assignment fails or times out', () => {
		mockUseExperiment.mockReturnValue( [
			false,
			{ variationName: null, isFallbackExperimentAssignment: true },
		] );
		const { result } = renderVariant( { isEligibilityLoading: false, isEligible: true } );
		expect( result.current ).toEqual( { variant: 'control', source: 'explat', isLoading: false } );
	} );

	it( 'keeps the arm for the rest of checkout', () => {
		mockUseExperiment.mockReturnValue( [ false, { variationName: 'faster_to_pay' } ] );
		const { result, rerender } = renderVariant( {
			isEligibilityLoading: false,
			isEligible: true,
		} );
		mockUseExperiment.mockReturnValue( [ false, { variationName: 'price_clarity' } ] );
		rerender( { isEligibilityLoading: false, isEligible: false } );
		expect( result.current.variant ).toBe( 'faster_to_pay' );
		expect( result.current.isLoading ).toBe( false );
	} );

	it( 'never asks ExPlat outside production: control, unless previewed', () => {
		mockConfig.mockReturnValue( 'wpcalypso' );
		const { result } = renderVariant( { isEligibilityLoading: false, isEligible: true } );
		expect( result.current ).toEqual( {
			variant: 'control',
			source: 'not_production',
			isLoading: false,
		} );
		expect( askedExPlat() ).toBe( false );
	} );
} );
