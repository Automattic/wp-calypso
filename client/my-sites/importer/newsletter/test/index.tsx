/** @vitest-environment jsdom */

import page from '@automattic/calypso-router';
import { Subscriber } from '@automattic/data-stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
import { SubstackImporter } from 'calypso/blocks/importer/substack';
import wp from 'calypso/lib/wp';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import NewsletterImporter from '../index';
import type { SiteDetails } from '@automattic/data-stores';

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: { req: { get: vi.fn(), post: vi.fn() } },
} ) );

const SITE_SLUG = 'example.wordpress.com';
const SERVER_ERROR =
	"We couldn't find a Substack newsletter at that address. Check the URL or try one like example.substack.com.";
const initialState = {
	ui: { selectedSiteId: 123 },
	sites: { items: { 123: { ID: 123, slug: SITE_SLUG, URL: `https://${ SITE_SLUG }` } } },
	imports: { importerStatus: {}, importerLocks: {}, isImporterStatusHydrated: true },
};

function renderImporter() {
	return renderWithProvider( <NewsletterImporter siteSlug={ SITE_SLUG } engine="substack" />, {
		initialState,
		reducers: { ui: ( s = initialState.ui ) => s, imports: ( s = initialState.imports ) => s },
		queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
	} );
}

describe( '<NewsletterImporter>', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( wp.req.get ).mockResolvedValue( { import_url: '' } );
	} );

	it( 'stays on the form with the typed URL and server error when setOriginSite rejects', async () => {
		const user = userEvent.setup();
		vi.mocked( wp.req.post ).mockRejectedValueOnce( new Error( 'Invalid import URL' ) );

		renderImporter();
		await user.type( await screen.findByRole( 'textbox' ), 'nonexistent-test-domain.substack.co' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByText( SERVER_ERROR ) ).toBeVisible();
		expect( screen.getByRole( 'textbox' ) ).toHaveValue( 'nonexistent-test-domain.substack.co' );
		expect( page ).not.toHaveBeenCalled();
	} );

	it( 'advances to the content step and navigates after setOriginSite resolves', async () => {
		const user = userEvent.setup();
		vi.mocked( wp.req.post ).mockResolvedValueOnce( {
			import_url: 'https://substack.com/@testauthor',
			steps: { content: { status: 'initial' } },
		} );

		renderImporter();
		await user.type( await screen.findByRole( 'textbox' ), 'https://substack.com/@testauthor' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( page ).toHaveBeenCalledWith(
				`/import/newsletter/substack/${ SITE_SLUG }/content?from=substack.com%2F%40testauthor`
			);
		} );
		expect( await screen.findByText( 'Content' ) ).toBeVisible();
	} );
} );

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
