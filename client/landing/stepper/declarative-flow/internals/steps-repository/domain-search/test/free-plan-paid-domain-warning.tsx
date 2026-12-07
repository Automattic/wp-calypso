/**
 * @vitest-environment jsdom
 */
import { PLAN_PERSONAL, PLAN_PREMIUM } from '@automattic/calypso-products';
import { Plans } from '@automattic/data-stores';
import { render } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import FreePlanPaidDomainWarning from '../free-plan-paid-domain-warning';

vi.mock( '@automattic/data-stores', async () => {
	const actual =
		await vi.importActual< typeof import( '@automattic/data-stores' ) >(
			'@automattic/data-stores'
		);
	return { ...actual, Plans: { ...actual.Plans, usePricingMetaForGridPlans: vi.fn() } };
} );
vi.mock( 'calypso/state', () => ( { useSelector: vi.fn( () => null ) } ) );
vi.mock(
	'calypso/my-sites/plans-features-main/hooks/use-check-plan-availability-for-purchase',
	() => ( { default: vi.fn() } )
);
vi.mock( 'calypso/my-sites/plans-features-main/components/plan-upsell-modal', () => ( {
	default: () => <div data-testid="upsell-modal" />,
} ) );
vi.mock(
	'calypso/my-sites/plans-features-main/components/plan-upsell-modal/hooks/use-modal-resolution-callback',
	() => ( { useModalResolutionCallback: () => () => 'PAID_PLAN_PAID_DOMAIN_DIALOG' } )
);
vi.mock(
	'calypso/my-sites/plans-features-main/hooks/use-suggested-free-domain-from-paid-domain',
	() => ( {
		useGetFreeSubdomainSuggestion: () => ( {
			wpcomFreeDomainSuggestion: { isLoading: false, result: null },
			invalidateDomainSuggestionCache: vi.fn(),
		} ),
	} )
);

const priced = ( monthly: number ) => ( { originalPrice: { monthly, full: monthly * 12 } } );

const renderWarning = ( pricing: unknown ) => {
	( Plans.usePricingMetaForGridPlans as Mock ).mockReturnValue( pricing );
	const onPricesReady = vi.fn();
	const view = render(
		<FreePlanPaidDomainWarning
			domainItem={ { product_slug: 'dotcom_domain', meta: 'example.com' } }
			onPricesReady={ onPricesReady }
			onClose={ vi.fn() }
			onKeepDomain={ vi.fn() }
			onUseFreeSubdomain={ vi.fn() }
		/>
	);
	return { ...view, onPricesReady };
};

describe( 'FreePlanPaidDomainWarning', () => {
	// The warning quotes these prices, so it must never offer a plan at $0.
	it.each( [
		[ 'still loading', null ],
		[ 'missing a plan', { [ PLAN_PERSONAL ]: priced( 400 ) } ],
		[ 'priced at zero', { [ PLAN_PERSONAL ]: priced( 0 ), [ PLAN_PREMIUM ]: priced( 800 ) } ],
	] )( 'stays closed while prices are %s', ( _, pricing ) => {
		const { queryByTestId, onPricesReady } = renderWarning( pricing );

		expect( queryByTestId( 'upsell-modal' ) ).toBeNull();
		expect( onPricesReady ).toHaveBeenLastCalledWith( false );
	} );

	it( 'opens once both plans have prices', () => {
		const { queryByTestId, onPricesReady } = renderWarning( {
			[ PLAN_PERSONAL ]: priced( 400 ),
			[ PLAN_PREMIUM ]: priced( 800 ),
		} );

		expect( queryByTestId( 'upsell-modal' ) ).not.toBeNull();
		expect( onPricesReady ).toHaveBeenLastCalledWith( true );
	} );
} );
