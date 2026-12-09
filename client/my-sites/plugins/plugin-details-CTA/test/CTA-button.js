/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { vi } from 'vitest';
import { navigate } from 'calypso/lib/navigate';
import { IntervalLength } from 'calypso/my-sites/marketplace/components/billing-interval-switcher/constants';
import { consumeDirectInstallToken } from 'calypso/my-sites/marketplace/pages/marketplace-product-install/direct-install-token';
import { onClickInstallPlugin } from '../CTA-button';

// The module is a callable config function carrying isEnabled; keep it callable.
vi.mock( '@automattic/calypso-config', async () => {
	const actual = await vi.importActual( '@automattic/calypso-config' );
	const config = ( key ) => actual.default( key );
	config.isEnabled = vi.fn();
	return { ...config, default: config };
} );
vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/navigate', () => ( { navigate: vi.fn() } ) );

const selectedSite = { slug: 'example.wordpress.com' };
const paidPlugin = {
	slug: 'sensei-pro',
	tags: {},
	variations: { monthly: { product_slug: 'sensei_pro_monthly' } },
};
const freePlugin = { slug: 'givewp', tags: {} };

const clickUpgradeAndActivate = ( plugin, isMarketplaceProduct = false ) =>
	onClickInstallPlugin( {
		dispatch: vi.fn(),
		selectedSite,
		plugin,
		upgradeAndInstall: true,
		isMarketplaceProduct,
		billingPeriod: IntervalLength.MONTHLY,
		productsList: {},
	} );

const upgradeFlowArgs = () =>
	Object.fromEntries(
		new URL( navigate.mock.calls[ 0 ][ 0 ], 'https://example.com' ).searchParams
	);

describe( 'onClickInstallPlugin', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		window.sessionStorage.clear();
		window.history.replaceState( {}, '', '/plugins/sensei-pro/example.wordpress.com' );
	} );

	describe( 'with the plan upgrade flow', () => {
		beforeEach( () => isEnabled.mockReturnValue( true ) );

		it( 'takes a paid plugin to the flow, leaving the destination to checkout', () => {
			clickUpgradeAndActivate( paidPlugin, true );

			expect( navigate ).toHaveBeenCalledWith(
				expect.stringContaining( '/setup/plan-upgrade?' ),
				false,
				true
			);
			expect( upgradeFlowArgs() ).toEqual( {
				siteSlug: 'example.wordpress.com',
				products: 'sensei_pro_monthly',
				intervalType: 'monthly',
				cancel_to: '/plugins/sensei-pro/example.wordpress.com',
			} );
			expect( page ).not.toHaveBeenCalled();
		} );

		it( 'sends a free plugin back to an installation that can run without the queued state', () => {
			clickUpgradeAndActivate( freePlugin );

			expect( upgradeFlowArgs() ).toMatchObject( { intervalType: 'yearly' } );
			expect( upgradeFlowArgs() ).not.toHaveProperty( 'products' );

			const redirectTo = new URL( upgradeFlowArgs().redirect_to, 'https://example.com' );
			expect( redirectTo.pathname ).toBe(
				'/marketplace/plugin/givewp/install/example.wordpress.com'
			);
			const token = redirectTo.searchParams.get( 'directInstall' );
			expect( token ).not.toBe( '1' );
			expect( consumeDirectInstallToken( token ) ).toBe( true );
		} );
	} );

	describe( 'with the flag off', () => {
		beforeEach( () => isEnabled.mockReturnValue( false ) );

		it( 'takes a paid plugin to the site plans page', () => {
			clickUpgradeAndActivate( paidPlugin, true );

			expect( page ).toHaveBeenCalledWith(
				expect.stringContaining(
					'/plans/example.wordpress.com?plan=personal-bundle&plugin=sensei_pro_monthly'
				)
			);
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'takes a free plugin to the site plans page', () => {
			clickUpgradeAndActivate( freePlugin );

			expect( page ).toHaveBeenCalledWith(
				expect.stringContaining( '/plans/example.wordpress.com?plan=personal-bundle&redirect_to=' )
			);
			expect( navigate ).not.toHaveBeenCalled();
		} );
	} );
} );
