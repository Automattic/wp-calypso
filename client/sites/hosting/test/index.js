/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { vi } from 'vitest';
import { hostingFeatures } from '../controller';
import registerRoutes from '../index';

vi.mock( '@automattic/calypso-router', () => ( {
	default: Object.assign( vi.fn(), { redirect: vi.fn() } ),
} ) );
vi.mock( 'calypso/controller', async () => ( {
	...( await import( 'calypso/controller/index.web' ) ),
	redirectIfP2: ( context, next ) => next(),
} ) );
vi.mock( 'calypso/controller/preferences', () => ( {
	setupPreferences: ( context, next ) => next(),
} ) );
vi.mock( 'calypso/my-sites/controller', () => ( {
	siteSelection: ( context, next ) => next(),
	navigation: ( context, next ) => next(),
	sites: vi.fn(),
} ) );
vi.mock( 'calypso/sites/controller', () => ( {
	siteDashboard: vi.fn(),
	redirectToHostingFeaturesIfNotAtomic: vi.fn(),
} ) );
vi.mock( 'calypso/hosting/overview/controller', () => ( {
	hostingConfiguration: vi.fn(),
	redirectToSettingsIfDuplicatedView: vi.fn(),
} ) );
vi.mock( 'calypso/hosting/server-settings/controller', () => ( {
	handleHostingPanelRedirect: vi.fn(),
} ) );
vi.mock( 'calypso/state/ui/selectors', () => ( { getSelectedSite: ( state ) => state.site } ) );
vi.mock( '../controller', () => ( { hostingFeatures: vi.fn() } ) );
vi.mock( 'calypso/dashboard/utils/link', () => ( {
	dashboardLink: ( path ) => `https://my.wordpress.com${ path }`,
} ) );
vi.mock( 'calypso/lib/analytics/mc', () => ( { bumpStat: vi.fn() } ) );

const originalLocation = Object.getOwnPropertyDescriptor( window, 'location' );
let replace;

beforeEach( () => {
	vi.clearAllMocks();
	replace = vi.fn();
	Object.defineProperty( window, 'location', { configurable: true, value: { replace } } );
	registerRoutes();
} );
afterEach( () => Object.defineProperty( window, 'location', originalLocation ) );

function visit( { site = {}, preference = 'forced-opt-in', query = {} } = {} ) {
	const state = {
		site,
		currentUser: { id: 99 },
		preferences: { remoteValues: { 'hosting-dashboard-opt-in': { value: preference } } },
	};
	const context = { store: { getState: () => state }, params: { site: 'example.com' }, query };
	const [ , ...handlers ] = page.mock.calls.find(
		( [ route ] ) => route === '/hosting-features/:site'
	);
	let index = 0;
	const next = () => handlers[ index++ ]?.( context, next );
	next();
}

describe( 'legacy hosting activation routing', () => {
	it( 'preserves the return URL for an enrolled Simple site', () => {
		visit( { query: { redirect_to: '/sites/example.com/settings' } } );
		const destination = new URL( replace.mock.calls[ 0 ][ 0 ] );
		expect( destination.pathname ).toBe( '/sites/example.com' );
		expect( destination.searchParams.get( 'activate-hosting' ) ).toBe( 'true' );
		expect( destination.searchParams.get( 'redirect_to' ) ).toBe( '/sites/example.com/settings' );
		expect( hostingFeatures ).not.toHaveBeenCalled();
	} );
	it( 'keeps opted-out users on the legacy page', () => {
		visit( { preference: 'forced-opt-out' } );
		expect( replace ).not.toHaveBeenCalled();
		expect( hostingFeatures ).toHaveBeenCalled();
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
