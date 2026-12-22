/**
 * @vitest-environment jsdom
 */
import { DomainSubtype } from '@automattic/api-core';
import { queryClient } from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import { act, renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { requestLaunchCelebration } from 'calypso/dashboard/sites/site-launch/celebration-request';
import { useLaunchSiteInPlace } from '../index';

let mockSite: Record< string, unknown >;
let mockDomains: unknown;
let mockIsPaid = true;
let mockLaunchFails = false;
const mockLaunchSite = vi.fn();
const mockDispatch = vi.fn();

vi.mock( '@automattic/api-queries', async () => ( {
	queryClient: new (
		await vi.importActual< typeof import( '@tanstack/react-query' ) >( '@tanstack/react-query' )
	).QueryClient( {
		defaultOptions: { queries: { retry: false } },
	} ),
	siteByIdQuery: ( siteId: number ) => ( {
		queryKey: [ 'site', siteId ],
		queryFn: async () => mockSite,
	} ),
	domainsQuery: () => ( {
		queryKey: [ 'domains' ],
		queryFn: async () => mockDomains,
	} ),
	siteLaunchMutation: ( siteId: number ) => ( {
		mutationFn: async () => {
			mockLaunchSite( siteId );
			if ( mockLaunchFails ) {
				throw new Error( 'boom' );
			}
			return {};
		},
	} ),
} ) );

vi.mock( 'calypso/dashboard/utils/site-plan', () => ( {
	isSitePlanPaid: () => mockIsPaid,
} ) );

vi.mock( 'calypso/dashboard/sites/site-launch/celebration-request', () => ( {
	requestLaunchCelebration: vi.fn(),
} ) );

vi.mock( 'calypso/state', () => ( {
	useDispatch: () => mockDispatch,
} ) );

vi.mock( 'calypso/state/sites/actions', () => ( {
	requestSite: ( siteId: number ) => ( { type: 'SITE_REQUEST', siteId } ),
} ) );

vi.mock( 'calypso/state/notices/actions', () => ( {
	errorNotice: ( text: string ) => ( { type: 'NOTICE_CREATE', text } ),
} ) );

vi.mock( '@automattic/calypso-url', () => ( {
	browserLocation: { assign: vi.fn() },
} ) );

const SITE_ID = 123;
const LAUNCH_URL = '/setup/launch-site?siteSlug=example.com';

function customDomain( domain = 'example.com' ) {
	return { blog_id: SITE_ID, domain, subtype: { id: DomainSubtype.DOMAIN_REGISTRATION } };
}

function defaultAddress() {
	return {
		blog_id: SITE_ID,
		domain: 'example.wordpress.com',
		subtype: { id: DomainSubtype.DEFAULT_ADDRESS },
	};
}

describe( 'useLaunchSiteInPlace', () => {
	beforeEach( () => {
		queryClient.clear();
		vi.clearAllMocks();
		mockSite = { ID: SITE_ID, slug: 'example.com', name: 'Example', URL: 'https://example.com' };
		mockDomains = [ defaultAddress(), customDomain() ];
		mockIsPaid = true;
		mockLaunchFails = false;
	} );

	function renderLaunch( onLaunched = vi.fn() ) {
		return renderHook( () =>
			useLaunchSiteInPlace( { siteId: SITE_ID, launchUrl: LAUNCH_URL, onLaunched } )
		);
	}

	it( 'launches a paid site with a custom domain in place and asks to celebrate', async () => {
		const onLaunched = vi.fn();
		const { result } = renderLaunch( onLaunched );

		act( () => result.current.launch() );
		expect( result.current.isLaunching ).toBe( true );

		await waitFor( () => expect( onLaunched ).toHaveBeenCalled() );
		expect( mockLaunchSite ).toHaveBeenCalledWith( SITE_ID );
		expect( requestLaunchCelebration ).toHaveBeenCalledWith( SITE_ID );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
		await waitFor( () => expect( result.current.isLaunching ).toBe( false ) );
	} );

	it( 'sends a site without a custom domain to the launch flow', async () => {
		mockDomains = [ defaultAddress() ];
		const { result } = renderLaunch();

		act( () => result.current.launch() );

		await waitFor( () => expect( browserLocation.assign ).toHaveBeenCalledWith( LAUNCH_URL ) );
		expect( mockLaunchSite ).not.toHaveBeenCalled();
	} );

	it( 'sends a site without a paid plan to the launch flow', async () => {
		mockIsPaid = false;
		const { result } = renderLaunch();

		act( () => result.current.launch() );

		await waitFor( () => expect( browserLocation.assign ).toHaveBeenCalledWith( LAUNCH_URL ) );
		expect( mockLaunchSite ).not.toHaveBeenCalled();
	} );

	it( 'launches once when clicked twice', async () => {
		const onLaunched = vi.fn();
		const { result } = renderLaunch( onLaunched );

		act( () => {
			result.current.launch();
			result.current.launch();
		} );

		await waitFor( () => expect( onLaunched ).toHaveBeenCalled() );
		expect( mockLaunchSite ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'shows an error and does not celebrate when the launch fails', async () => {
		mockLaunchFails = true;
		const onLaunched = vi.fn();
		const { result } = renderLaunch( onLaunched );

		act( () => result.current.launch() );

		await waitFor( () =>
			expect( mockDispatch ).toHaveBeenCalledWith(
				expect.objectContaining( { type: 'NOTICE_CREATE' } )
			)
		);
		expect( requestLaunchCelebration ).not.toHaveBeenCalled();
		expect( onLaunched ).not.toHaveBeenCalled();
		await waitFor( () => expect( result.current.isLaunching ).toBe( false ) );
	} );
} );
