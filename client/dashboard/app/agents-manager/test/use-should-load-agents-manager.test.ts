/**
 * @vitest-environment jsdom
 */
import { bigSkyPluginQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { queryClient } from '../../../test-utils';
import useShouldLoadAgentsManager, {
	getAgentsManagerEligibility,
} from '../use-should-load-agents-manager';

vi.mock( '@automattic/calypso-config', () => ( {
	isEnabled: vi.fn(),
} ) );

const mockedIsEnabled = vi.mocked( isEnabled );

describe( 'useShouldLoadAgentsManager', () => {
	beforeEach( () => {
		mockedIsEnabled.mockReturnValue( true );
	} );

	test.each( [ '/sites/example.wordpress.com', '/sites/example.com/' ] )(
		'loads Agents Manager on a site overview at %s',
		( currentRoute ) => {
			expect( getAgentsManagerEligibility( currentRoute, true ) ).toEqual( {
				routeIsEnabled: true,
				isInternalOnly: true,
			} );
		}
	);

	test.each( [ '/sites', '/sites/example.com/domains', '/me', '/', null, undefined ] )(
		'does not load Agents Manager at %s',
		( currentRoute ) => {
			expect( getAgentsManagerEligibility( currentRoute, true ) ).toEqual( {
				routeIsEnabled: false,
				isInternalOnly: false,
			} );
		}
	);

	test( 'does not load Agents Manager when WordPress Agent is disabled', () => {
		expect( getAgentsManagerEligibility( '/sites/example.com', false ) ).toEqual( {
			routeIsEnabled: false,
			isInternalOnly: true,
		} );
	} );

	test.each( [ true, false ] )(
		'returns %s when the WordPress Agent setting has that value',
		( enabled ) => {
			const siteId = 123;
			queryClient.setQueryData( bigSkyPluginQuery( siteId ).queryKey, {
				blog_id: siteId,
				enabled,
				available: true,
				on_free_trial: false,
			} );

			const { result } = renderHook( () =>
				useShouldLoadAgentsManager( '/sites/example.com', siteId )
			);

			expect( result.current ).toEqual( {
				routeIsEnabled: enabled,
				isInternalOnly: true,
			} );
		}
	);

	test( 'does not load an internal-only route when the internal feature is disabled', () => {
		mockedIsEnabled.mockReturnValue( false );

		expect( getAgentsManagerEligibility( '/sites/example.com', true ) ).toEqual( {
			routeIsEnabled: false,
			isInternalOnly: true,
		} );
		expect( mockedIsEnabled ).toHaveBeenCalledWith( 'calypso/agents-manager-internal' );
	} );
} );

describe( 'marketplace eligibility', () => {
	test( 'keeps the dashboard plugin management page disabled', () => {
		expect( getAgentsManagerEligibility( '/plugins', true ).routeIsEnabled ).toBe( false );
	} );

	test.each( [
		'/plugins',
		'/plugins/',
		'/plugins/example.com',
		'/plugins/wordpress-seo',
		'/plugins/wordpress-seo/example.com',
		'/plugins/browse/seo',
		'/plugins/browse/seo/example.com',
		'/plugins?search=seo',
	] )( 'loads %s without Big Sky or a selected site', ( route ) => {
		mockedIsEnabled.mockReturnValue( false );
		const { result } = renderHook( () => useShouldLoadAgentsManager( route, null, true ) );
		expect( result.current ).toEqual( { routeIsEnabled: true, isInternalOnly: false } );
	} );

	test.each( [
		'manage',
		'upload',
		'setup',
		'scheduled-updates',
		'active',
		'inactive',
		'updates',
		'plans',
	] )( 'excludes %s routes', ( route ) => {
		for ( const suffix of [ '', '/example.com', '/edit/123' ] ) {
			expect(
				getAgentsManagerEligibility( `/plugins/${ route }${ suffix }`, true, true ).routeIsEnabled
			).toBe( false );
		}
	} );
} );
