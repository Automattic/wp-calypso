/**
 * @vitest-environment jsdom
 */
import { siteScanHistoryQuery, siteScanQuery } from '@automattic/api-queries';
import { act, screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { ScanContent } from '..';
import { render } from '../../../../../test-utils';
import type { Site, SiteScan, Threat } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';
const site = { ID: 1, slug: 'test-site.wordpress.com' } as Site;

function getScan( threats: Threat[] ): SiteScan {
	return {
		state: 'idle',
		threats,
		has_cloud: true,
		current: { is_initial: false, timestamp: '2026-10-03T10:00:00.000Z', progress: 100 },
		most_recent: {
			is_initial: false,
			timestamp: '2026-10-03T10:00:00.000Z',
			duration: 10,
			progress: 100,
			error: false,
		},
	} as unknown as SiteScan;
}

function mockPreferences( preferences: Record< string, unknown > = {} ) {
	nock( API )
		.persist()
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: preferences } );
}

function mockScan( threats: Threat[] ) {
	nock( API ).persist().get( `/wpcom/v2/sites/${ site.ID }/scan` ).reply( 200, getScan( threats ) );
}

function mockScanHistory( threats: Threat[] ) {
	nock( API ).get( `/wpcom/v2/sites/${ site.ID }/scan/history` ).reply( 200, { threats } );
}

describe( '<ScanContent>', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	describe( 'active threats', () => {
		test( 'treats a saved view with an empty filter list as not filtered', async () => {
			mockPreferences( {
				'hosting-dashboard-dataviews-view-site-scan-active': { type: 'table', filters: [] },
			} );
			mockScan( [] );
			render( <ScanContent site={ site } scanTab="active" /> );

			expect( await screen.findByRole( 'heading', { name: 'No threats found' } ) ).toBeVisible();
			expect( screen.queryByText( 'No threats match your filters' ) ).not.toBeInTheDocument();
		} );

		test( 'keeps the empty state when a later refetch fails', async () => {
			mockPreferences();
			mockScan( [] );
			const { queryClient } = render( <ScanContent site={ site } scanTab="active" /> );
			expect( await screen.findByRole( 'heading', { name: 'No threats found' } ) ).toBeVisible();

			nock.cleanAll();
			mockPreferences();
			nock( API )
				.persist()
				.get( `/wpcom/v2/sites/${ site.ID }/scan` )
				.reply( 500, { error: 'server_error' } );
			await act( () => queryClient.invalidateQueries( siteScanQuery( site.ID ) ) );
			await waitFor( () =>
				expect( queryClient.getQueryState( siteScanQuery( site.ID ).queryKey )?.status ).toBe(
					'error'
				)
			);

			expect( screen.getByRole( 'heading', { name: 'No threats found' } ) ).toBeVisible();
			expect( screen.queryByRole( 'searchbox' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'No results' ) ).not.toBeInTheDocument();
		} );

		test( 'does not show an empty state when the scan fails to load', async () => {
			mockPreferences();
			nock( API )
				.persist()
				.get( `/wpcom/v2/sites/${ site.ID }/scan` )
				.reply( 500, { error: 'server_error' } );
			render( <ScanContent site={ site } scanTab="active" /> );

			expect( await screen.findByText( 'No results' ) ).toBeVisible();
			expect( screen.getByRole( 'searchbox' ) ).toBeVisible();
			expect( screen.queryByRole( 'heading', { level: 2 } ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'history', () => {
		test( 'keeps the empty state when a later refetch fails', async () => {
			mockPreferences();
			mockScan( [] );
			mockScanHistory( [] );
			const { queryClient } = render( <ScanContent site={ site } scanTab="history" /> );
			expect( await screen.findByRole( 'heading', { name: 'No history yet' } ) ).toBeVisible();

			nock.cleanAll();
			mockPreferences();
			mockScan( [] );
			nock( API )
				.get( `/wpcom/v2/sites/${ site.ID }/scan/history` )
				.reply( 500, { error: 'server_error' } );
			await act( () => queryClient.invalidateQueries( siteScanHistoryQuery( site.ID ) ) );
			await waitFor( () =>
				expect(
					queryClient.getQueryState( siteScanHistoryQuery( site.ID ).queryKey )?.status
				).toBe( 'error' )
			);

			expect( screen.getByRole( 'heading', { name: 'No history yet' } ) ).toBeVisible();
			expect( screen.queryByRole( 'searchbox' ) ).not.toBeInTheDocument();
		} );

		test( 'does not show an empty state when the history fails to load', async () => {
			mockPreferences();
			mockScan( [] );
			nock( API )
				.get( `/wpcom/v2/sites/${ site.ID }/scan/history` )
				.reply( 500, { error: 'server_error' } );
			render( <ScanContent site={ site } scanTab="history" /> );

			expect( await screen.findByText( 'No results' ) ).toBeVisible();
			expect( screen.queryByRole( 'heading', { level: 2 } ) ).not.toBeInTheDocument();
		} );
	} );
} );
