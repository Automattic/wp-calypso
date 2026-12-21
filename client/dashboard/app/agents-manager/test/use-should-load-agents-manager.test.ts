/**
 * @vitest-environment jsdom
 */
import { bigSkyPluginQuery, siteAdminBarQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { act, renderHook, waitFor } from '@testing-library/react';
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

describe( 'Agents Everywhere experiment', () => {
	const siteId = 123;
	const experimentOn = { routeIsEnabled: true, isInternalOnly: false };

	function setChatNodeClass( className?: string ) {
		queryClient.setQueryData( siteAdminBarQuery( siteId ).queryKey, {
			nodes: [
				{
					id: 'agents-manager-ai-chat',
					title: false,
					parent: false,
					href: '',
					group: false,
					meta: { class: className },
				},
			],
		} );
	}

	beforeEach( () => {
		mockedIsEnabled.mockReturnValue( false );
	} );

	test.each( [ '/sites/example.com', '/sites/example.com/domains' ] )(
		'loads Agents Manager for everyone at %s while it is on',
		( route ) => {
			setChatNodeClass( 'is-chat-visible is-agents-everywhere' );

			const { result } = renderHook( () => useShouldLoadAgentsManager( route, siteId ) );

			expect( result.current ).toEqual( experimentOn );
		}
	);

	test.each( [ '/sites', '/me', null ] )( 'does not load Agents Manager at %s', ( route ) => {
		setChatNodeClass( 'is-agents-everywhere' );

		const { result } = renderHook( () => useShouldLoadAgentsManager( route, siteId ) );

		expect( result.current.routeIsEnabled ).toBe( false );
	} );

	test.each( [ undefined, 'is-chat-visible' ] )(
		'does not load Agents Manager for a chat node with class %s, as WooCommerce AI adds',
		( className ) => {
			setChatNodeClass( className );

			const { result } = renderHook( () =>
				useShouldLoadAgentsManager( '/sites/example.com', siteId )
			);

			expect( result.current.routeIsEnabled ).toBe( false );
		}
	);

	test( 'follows the site admin bar as it changes', async () => {
		const { result } = renderHook( () =>
			useShouldLoadAgentsManager( '/sites/example.com/domains', siteId )
		);

		expect( result.current.routeIsEnabled ).toBe( false );

		act( () => setChatNodeClass( 'is-agents-everywhere' ) );

		await waitFor( () => expect( result.current ).toEqual( experimentOn ) );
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
