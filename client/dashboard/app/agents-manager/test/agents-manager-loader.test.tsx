/**
 * @vitest-environment jsdom
 */
import {
	omnibarAgentsManagerEnabledQuery,
	omnibarSiteIdQuery,
	queryClient,
	siteByIdQuery,
} from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../test-utils';
import AgentsManagerLoader from '../agents-manager-loader';
import useShouldLoadAgentsManager from '../use-should-load-agents-manager';
import type { Site } from '@automattic/api-core';

vi.mock( '../use-should-load-agents-manager' );
vi.mock( '@automattic/agents-manager', () => ( {
	__esModule: true,
	default: () => <div role="region" aria-label="Agents Manager" />,
} ) );

const mockedUseShouldLoadAgentsManager = vi.mocked( useShouldLoadAgentsManager );
const siteId = 123;
const site = {
	ID: siteId,
	slug: 'example.wordpress.com',
	URL: 'https://example.wordpress.com',
} as Site;

describe( '<AgentsManagerLoader />', () => {
	beforeEach( () => {
		queryClient.clear();
		queryClient.setQueryData( omnibarSiteIdQuery().queryKey, siteId );
		queryClient.setQueryData( siteByIdQuery( siteId ).queryKey, site );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ siteId }` )
			.query( true )
			.reply( 200, site );
	} );
	afterEach( () => vi.restoreAllMocks() );

	test( 'publishes enabled eligibility for the independently mounted omnibar', async () => {
		const cancelQueries = vi.spyOn( queryClient, 'cancelQueries' );
		mockedUseShouldLoadAgentsManager.mockReturnValue( {
			routeIsEnabled: true,
			isInternalOnly: true,
		} );

		render( <AgentsManagerLoader pathname="/sites/example.wordpress.com" />, {
			queryClient,
		} );

		expect( await screen.findByRole( 'region', { name: 'Agents Manager' } ) ).toBeVisible();
		await waitFor( () =>
			expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe( true )
		);
		expect( cancelQueries ).toHaveBeenCalledWith( {
			queryKey: omnibarAgentsManagerEnabledQuery().queryKey,
		} );
	} );

	test( 'publishes disabled eligibility outside the allowlist', async () => {
		mockedUseShouldLoadAgentsManager.mockReturnValue( {
			routeIsEnabled: false,
			isInternalOnly: false,
		} );

		const { container } = render( <AgentsManagerLoader pathname="/sites" />, { queryClient } );

		expect( container ).toBeEmptyDOMElement();
		await waitFor( () =>
			expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe(
				false
			)
		);
	} );
} );
