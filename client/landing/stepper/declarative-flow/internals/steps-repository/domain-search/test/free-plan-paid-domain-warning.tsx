/**
 * @vitest-environment jsdom
 */
import { PLAN_PERSONAL, PLAN_PREMIUM } from '@automattic/calypso-products';
import { Plans } from '@automattic/data-stores';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import FreePlanPaidDomainWarning from '../free-plan-paid-domain-warning';

vi.mock( '@automattic/data-stores', async () => {
	const actual =
		await vi.importActual< typeof import( '@automattic/data-stores' ) >(
			'@automattic/data-stores'
		);
	return {
		...actual,
		Plans: {
			...actual.Plans,
			usePlans: vi.fn(),
			useSitePlans: vi.fn(),
			usePricingMetaForGridPlans: vi.fn(),
		},
	};
} );
vi.mock( 'calypso/state', () => ( { useSelector: vi.fn( () => null ) } ) );
vi.mock(
	'calypso/my-sites/plans-features-main/hooks/use-check-plan-availability-for-purchase',
	() => ( { default: vi.fn() } )
);
vi.mock( 'calypso/my-sites/plans-features-main/components/plan-upsell-modal', () => ( {
	default: ( { onFreePlanSelected }: { onFreePlanSelected: ( retained: boolean ) => void } ) => (
		<div data-testid="upsell-modal">
			<button onClick={ () => onFreePlanSelected( true ) }>Continue with Free plan</button>
		</div>
	),
} ) );
vi.mock(
	'calypso/my-sites/plans-features-main/components/plan-upsell-modal/hooks/use-modal-resolution-callback',
	() => ( { useModalResolutionCallback: () => () => 'PAID_PLAN_PAID_DOMAIN_DIALOG' } )
);
vi.mock(
	'calypso/my-sites/plans-features-main/hooks/use-suggested-free-domain-from-paid-domain',
	() => ( {
		useGetFreeSubdomainSuggestion: () => ( {
			wpcomFreeDomainSuggestion: {
				isLoading: false,
				result: { domain_name: 'suggested-address.wordpress.com' },
			},
			invalidateDomainSuggestionCache: vi.fn(),
		} ),
	} )
);

const priced = ( monthly: number ) => ( { originalPrice: { monthly, full: monthly * 12 } } );

const domain = { product_slug: 'dotcom_domain', meta: 'example.com' };

const renderWarning = ( pricing: unknown, isFetching = false ) => {
	( Plans.usePricingMetaForGridPlans as Mock ).mockReturnValue( pricing );
	const refetch = vi.fn();
	( Plans.usePlans as Mock ).mockReturnValue( { isFetching, refetch } );
	( Plans.useSitePlans as Mock ).mockReturnValue( { isFetching: false } );
	const props = {
		domainItem: domain,
		onClose: vi.fn(),
		onKeepDomain: vi.fn(),
		onUseFreeSubdomain: vi.fn(),
	};
	return { ...render( <FreePlanPaidDomainWarning { ...props } /> ), props, refetch };
};

const prices = { [ PLAN_PERSONAL ]: priced( 400 ), [ PLAN_PREMIUM ]: priced( 800 ) };

describe( 'FreePlanPaidDomainWarning', () => {
	it( 'shows progress for a pending domain and opens the warning when prices arrive', () => {
		const { getByRole, queryByTestId, props, rerender } = renderWarning( null, true );
		expect( getByRole( 'status' ).textContent ).toBe( 'Loading plan prices…' );
		expect( queryByTestId( 'upsell-modal' ) ).not.toBeInTheDocument();

		( Plans.usePricingMetaForGridPlans as Mock ).mockReturnValue( prices );
		rerender( <FreePlanPaidDomainWarning { ...props } /> );
		expect( queryByTestId( 'upsell-modal' ) ).toBeInTheDocument();
	} );

	it( 'provides the suggested free address when the visitor keeps a moved domain', async () => {
		const { getByRole, props } = renderWarning( prices );

		await userEvent.click( getByRole( 'button', { name: 'Continue with Free plan' } ) );
		expect( props.onUseFreeSubdomain ).toHaveBeenCalledWith(
			'suggested-address.wordpress.com',
			true
		);
	} );

	it.each( [
		[ 'missing a plan', { [ PLAN_PERSONAL ]: priced( 400 ) } ],
		[ 'priced at zero', { [ PLAN_PERSONAL ]: priced( 0 ), [ PLAN_PREMIUM ]: priced( 800 ) } ],
	] )( 'offers a retry instead of showing the warning when pricing is %s', async ( _, pricing ) => {
		const { getByRole, queryByTestId, refetch, props } = renderWarning( pricing );

		expect( queryByTestId( 'upsell-modal' ) ).not.toBeInTheDocument();
		await userEvent.click( getByRole( 'button', { name: 'Try again' } ) );
		expect( refetch ).toHaveBeenCalledOnce();
		await userEvent.click( getByRole( 'button', { name: 'Cancel' } ) );
		expect( props.onClose ).toHaveBeenCalledOnce();
	} );
} );
