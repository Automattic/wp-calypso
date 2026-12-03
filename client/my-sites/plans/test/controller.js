import page from '@automattic/calypso-router';
import { vi } from 'vitest';
import { getSelectedSite } from 'calypso/state/ui/selectors';
import { redirectIfInvalidInterval } from '../controller';

vi.mock( '@automattic/calypso-router', () => ( { default: { redirect: vi.fn() } } ) );
vi.mock( 'calypso/state/ui/selectors', () => ( {
	getSelectedSite: vi.fn(),
	getSelectedSiteId: vi.fn(),
} ) );
vi.mock( '../main', () => ( { default: () => null } ) );
vi.mock( 'calypso/my-sites/plans/jetpack-plans/controller', () => ( { productSelect: vi.fn() } ) );
vi.mock( 'calypso/my-sites/plans/jetpack-plans/plans-header', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/sites/controller', () => ( { siteDashboard: vi.fn() } ) );

const makeContext = ( intervalType, querystring = '' ) => ( {
	params: { intervalType },
	querystring,
	store: { getState: () => ( {} ) },
} );

describe( 'redirectIfInvalidInterval', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( getSelectedSite ).mockReturnValue( { slug: 'example.wordpress.com' } );
	} );

	it.each( [
		[ 'source=wp_ai_credits', '/plans/yearly/example.wordpress.com?source=wp_ai_credits' ],
		[ '', '/plans/yearly/example.wordpress.com' ],
	] )( 'keeps the query (%j) when redirecting an unknown interval', ( querystring, expected ) => {
		const next = vi.fn();
		redirectIfInvalidInterval( makeContext( 'weekly', querystring ), next );

		expect( page.redirect ).toHaveBeenCalledWith( expected );
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'keeps the query when no site is selected', () => {
		vi.mocked( getSelectedSite ).mockReturnValue( null );
		redirectIfInvalidInterval( makeContext( 'weekly', 'source=wp_ai_credits' ), vi.fn() );

		expect( page.redirect ).toHaveBeenCalledWith( '/plans?source=wp_ai_credits' );
	} );

	it( 'lets a known interval through', () => {
		const next = vi.fn();
		redirectIfInvalidInterval( makeContext( 'monthly', 'source=wp_ai_credits' ), next );

		expect( page.redirect ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );
} );
