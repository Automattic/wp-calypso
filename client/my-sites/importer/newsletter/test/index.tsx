/** @vitest-environment jsdom */

import { Subscriber } from '@automattic/data-stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import configureStore from 'redux-mock-store';
import { SubstackImporter } from 'calypso/blocks/importer/substack';
import wp from 'calypso/lib/wp';
import NewsletterImporter from '../index';
import type { SiteDetails } from '@automattic/data-stores';

vi.mock( 'calypso/lib/wp', () => ( { __esModule: true, default: { req: { get: vi.fn() } } } ) );

const SITE = { ID: 1, slug: 'test.wp.com', URL: 'https://test.wp.com' } as SiteDetails;
const CSV = new File( [ 'email\na@example.com' ], 'subscribers.csv', { type: 'text/csv' } );
const advance = ( ms: number ) => act( () => vi.advanceTimersByTimeAsync( ms ) );

async function setup( mode: 'classic' | 'stepper', ...statuses: string[] ) {
	let polls = 0;
	const subscriberContent = { is_connected_stripe: false, connect_url: 'https://s?state=e30=' };
	vi.mocked( wp.req.get ).mockImplementation( ( { path }: { path: string } ) => {
		if ( ! path.includes( '/site-importer/paid-newsletter' ) ) {
			return Promise.resolve( { url: 'https://example.substack.com', platform: 'substack' } );
		}
		const [ content, subscribers ] =
			statuses[ Math.min( polls++, statuses.length - 1 ) ].split( '/' );
		return Promise.resolve( {
			import_url: 'https://example.substack.com',
			current_step: 'subscribers',
			steps: {
				content: { status: content },
				subscribers: { status: subscribers, content: subscriberContent },
				summary: { status: 'initial' },
			},
		} );
	} );

	const store = configureStore()( { ui: { selectedSiteId: 1 }, sites: { items: { 1: SITE } } } );
	const substackProps = { siteId: 1, siteSlug: SITE.slug, site: SITE, fromSite: '', run: false };
	const ui =
		mode === 'classic' ? (
			<NewsletterImporter siteSlug={ SITE.slug } engine="substack" step="subscribers" />
		) : (
			<SubstackImporter { ...substackProps } />
		);
	render(
		<Provider store={ store }>
			<QueryClientProvider client={ new QueryClient() }>
				<MemoryRouter initialEntries={ [ '/?importerStep=subscribers' ] }>{ ui }</MemoryRouter>
			</QueryClientProvider>
		</Provider>
	);
	await advance( 10 );
	await advance( 10 );
	expect(
		screen.getByRole( 'heading', { name: 'Step 2: Import your subscribers' } )
	).toBeVisible();
	return () => polls;
}

describe( 'Substack subscriber CSV upload polling (NL-1366)', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		dispatch( Subscriber.store ).importCsvSubscribersUpdate( undefined );
	} );
	afterEach( () => vi.useRealTimers() );

	it.each( [ 'classic', 'stepper' ] as const )(
		'%s keeps polling after a background steps update, then stops on pending',
		async ( mode ) => {
			const polls = await setup( mode, 'importing/initial', 'done/initial', 'done/pending' );

			act( () => {
				dispatch( Subscriber.store ).importCsvSubscribersStart( 1, CSV, [], [] );
				dispatch( Subscriber.store ).importCsvSubscribersStartSuccess( 1, 123 );
			} );
			await advance( 2000 );
			await advance( 2000 );
			await advance( 4000 );

			expect(
				screen.getByRole( 'heading', { name: 'Do you have paid subscribers?' } )
			).toBeVisible();
			expect( polls() ).toBe( 3 );
		}
	);

	it( 'stops polling when a subscriber CSV upload fails', async () => {
		const polls = await setup( 'classic', 'done/initial', 'done/initial' );
		act( () => {
			dispatch( Subscriber.store ).importCsvSubscribersStart( 1, CSV, [], [] );
		} );
		await advance( 2000 );

		act( () => {
			dispatch( Subscriber.store ).importCsvSubscribersStartFailed( 1, { error: 'upload_failed' } );
		} );
		await advance( 4000 );

		expect( polls() ).toBe( 2 );
	} );
} );
