/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import registerRoutes from '../index';

vi.mock( '@automattic/calypso-router', () => ( {
	default: Object.assign( vi.fn(), { redirect: vi.fn() } ),
} ) );
vi.mock( 'calypso/controller', async () => ( {
	...( await import( 'calypso/controller/index.web' ) ),
	redirectIfP2: ( context, next ) => next(),
} ) );
vi.mock( 'calypso/my-sites/controller', () => ( {
	siteSelection: ( context, next ) => next(),
	navigation: ( context, next ) => next(),
	sites: vi.fn(),
} ) );
vi.mock( 'calypso/sites/controller', () => ( {
	redirectToDashboardSiteSettings: vi.fn(),
	redirectToHostingFeaturesIfNotAtomic: vi.fn(),
} ) );
vi.mock( 'calypso/state/ui/selectors', () => ( { getSelectedSite: ( state ) => state.site } ) );
vi.mock( 'calypso/dashboard/utils/link', () => ( {
	dashboardLink: ( path ) => `https://my.wordpress.com${ path }`,
} ) );
vi.mock( 'calypso/lib/analytics/mc', () => ( { bumpStat: vi.fn() } ) );

let replace;

beforeEach( () => {
	vi.clearAllMocks();
	replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	registerRoutes();
} );
afterEach( () => vi.restoreAllMocks() );

function visit( { site = {}, query = {} } = {} ) {
	const state = { site };
	const context = { store: { getState: () => state }, params: { site: 'example.com' }, query };
	const [ , ...handlers ] = page.mock.calls.find(
		( [ route ] ) => route === '/hosting-features/:site'
	);
	let index = 0;
	const next = () => handlers[ index++ ]?.( context, next );
	next();
}

describe( 'legacy hosting activation routing', () => {
	it( 'preserves the return URL for a Simple site', () => {
		visit( { query: { redirect_to: '/sites/example.com/settings' } } );
		const destination = new URL( replace.mock.calls[ 0 ][ 0 ] );
		expect( destination.pathname ).toBe( '/sites/example.com' );
		expect( destination.searchParams.get( 'activate-hosting' ) ).toBe( 'true' );
		expect( destination.searchParams.get( 'redirect_to' ) ).toBe( '/sites/example.com/settings' );
	} );
	it.each( [ true, false ] )(
		'keeps the settings redirect for a Jetpack site (Atomic: %s)',
		( atomic ) => {
			visit( {
				site: { jetpack: true, is_wpcom_atomic: atomic, plan: { expired: false } },
				query: { redirect_to: '/sites' },
			} );
			expect( page.redirect ).toHaveBeenCalledWith(
				'/sites/example.com/settings?redirect_to=%2Fsites'
			);
			expect( replace ).not.toHaveBeenCalled();
		}
	);
} );
