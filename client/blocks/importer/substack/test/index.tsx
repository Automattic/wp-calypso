/**
 * @vitest-environment jsdom
 */

import { Subscriber } from '@automattic/data-stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import configureStore from 'redux-mock-store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import wp from 'calypso/lib/wp';
import { SubstackImporter } from '../index';
import type { SiteDetails } from '@automattic/data-stores';
import type {
	PaidNewsletterData,
	SubscribersStepContent,
} from 'calypso/data/paid-newsletter/use-paid-newsletter-query';

vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: { req: { get: vi.fn() } },
} ) );

const SITE_ID = 1;
const SITE_SLUG = 'example.wordpress.com';
const SITE_URL = 'https://example.wordpress.com';
const FROM_SITE = 'https://example.substack.com';
const CONNECT_URL = `https://connect.stripe.com/oauth/authorize?state=${ btoa(
	JSON.stringify( { blog_id: SITE_ID } )
) }`;

function makePaidNewsletterData(
	contentStatus: PaidNewsletterData[ 'steps' ][ 'content' ][ 'status' ],
	subscribersStatus: PaidNewsletterData[ 'steps' ][ 'subscribers' ][ 'status' ]
): PaidNewsletterData {
	return {
		import_url: FROM_SITE,
		current_step: 'subscribers',
		steps: {
			content: { status: contentStatus },
			subscribers: {
				status: subscribersStatus,
				content:
					subscribersStatus === 'pending'
						? {
								is_connected_stripe: false,
								connect_url: CONNECT_URL,
								available_tiers: [],
								meta: { email_count: '5', comp_count: 0 } as SubscribersStepContent[ 'meta' ],
							}
						: { is_connected_stripe: false },
			},
			summary: { status: 'initial' },
		},
	};
}

function mockPaidNewsletterResponses( responses: PaidNewsletterData[] ) {
	let calls = 0;

	vi.mocked( wp.req.get ).mockImplementation( ( params: { path: string } ) => {
		if ( params.path.includes( '/site-importer/paid-newsletter' ) ) {
			const response = responses[ Math.min( calls, responses.length - 1 ) ];
			calls += 1;
			return Promise.resolve( response );
		}
		if ( params.path.includes( '/imports/analyze-url' ) ) {
			return Promise.resolve( {
				url: FROM_SITE,
				platform: 'substack',
				meta: { title: 'Example Substack' },
			} );
		}
		return Promise.resolve( {} );
	} );

	return () => calls;
}

async function flushPendingWork() {
	for ( let i = 0; i < 3; i++ ) {
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 10 );
		} );
	}
}

async function advancePollInterval() {
	await act( async () => {
		await vi.advanceTimersByTimeAsync( 2000 );
	} );
	await flushPendingWork();
}

function renderSubstackImporter() {
	const site = {
		ID: SITE_ID,
		slug: SITE_SLUG,
		URL: SITE_URL,
		name: 'Example',
		jetpack: false,
		options: { admin_url: `${ SITE_URL }/wp-admin/` },
	} as unknown as SiteDetails;
	const store = configureStore()( {
		ui: { selectedSiteId: SITE_ID },
		sites: {
			items: {
				[ SITE_ID ]: site,
			},
		},
	} );
	const queryClient = new QueryClient( {
		defaultOptions: {
			queries: { retry: false },
		},
	} );

	return render(
		<Provider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<MemoryRouter
					initialEntries={ [
						`/setup/site-setup/importerSubstack?siteSlug=${ SITE_SLUG }&importerStep=subscribers`,
					] }
				>
					<SubstackImporter
						siteId={ SITE_ID }
						siteSlug={ SITE_SLUG }
						site={ site }
						fromSite=""
						job={ undefined }
						run={ false }
					/>
				</MemoryRouter>
			</QueryClientProvider>
		</Provider>
	);
}

describe( '<SubstackImporter> polling during subscriber CSV upload', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.mocked( wp.req.get ).mockReset();
		dispatch( Subscriber.store ).importCsvSubscribersUpdate( undefined );
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'keeps polling paid-newsletter status during subscriber CSV upload after a background steps update', async () => {
		const getPollCount = mockPaidNewsletterResponses( [
			makePaidNewsletterData( 'importing', 'initial' ),
			makePaidNewsletterData( 'done', 'initial' ),
			makePaidNewsletterData( 'done', 'pending' ),
		] );

		renderSubstackImporter();
		await flushPendingWork();

		expect( screen.getByText( 'Step 2: Import your subscribers' ) ).toBeVisible();
		expect( getPollCount() ).toBe( 1 );

		act( () => {
			const file = new File( [ 'email\na@example.com' ], 'subscribers.csv', { type: 'text/csv' } );
			dispatch( Subscriber.store ).importCsvSubscribersStart( SITE_ID, file, [], [] );
			dispatch( Subscriber.store ).importCsvSubscribersStartSuccess( SITE_ID, 123 );
		} );

		expect( screen.getByText( 'Uploading…' ) ).toBeVisible();

		await advancePollInterval();

		expect( getPollCount() ).toBe( 2 );
		expect( screen.getByText( 'Uploading…' ) ).toBeVisible();

		await advancePollInterval();

		expect( getPollCount() ).toBe( 3 );
		expect(
			screen.getByRole( 'heading', { name: 'Do you have paid subscribers?' } )
		).toBeVisible();

		await advancePollInterval();
		await advancePollInterval();
		await advancePollInterval();

		expect( getPollCount() ).toBe( 3 );
	} );

	it( 'keeps polling while content is importing and stops once idle without a subscriber upload', async () => {
		const getPollCount = mockPaidNewsletterResponses( [
			makePaidNewsletterData( 'importing', 'pending' ),
			makePaidNewsletterData( 'done', 'pending' ),
		] );

		renderSubstackImporter();
		await flushPendingWork();

		expect( getPollCount() ).toBe( 1 );

		await advancePollInterval();

		expect( getPollCount() ).toBe( 2 );

		await advancePollInterval();
		await advancePollInterval();
		await advancePollInterval();

		expect( getPollCount() ).toBe( 2 );
	} );
} );
