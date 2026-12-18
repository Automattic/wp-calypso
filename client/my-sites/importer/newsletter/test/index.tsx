/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { applyMiddleware, createStore } from 'redux';
import { vi } from 'vitest';
import wp from 'calypso/lib/wp';
import NewsletterImporter from '../index';
import type { Middleware } from 'redux';

vi.mock( '@automattic/calypso-router', () => {
	const mockPage = Object.assign( vi.fn(), { redirect: vi.fn() } );
	return {
		default: mockPage,
	};
} );

vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		req: {
			get: vi.fn(),
			post: vi.fn(),
		},
	},
} ) );

const SITE_ID = 123;
const SITE_SLUG = 'example.wordpress.com';
const SITE_URL = 'https://example.wordpress.com';

const SERVER_ERROR =
	"We couldn't find a Substack newsletter at that address. Check the URL or try one like example.substack.com.";

const emptyPaidNewsletterData = {
	import_url: '',
	current_step: 'content',
	steps: {
		content: { status: 'initial' },
		subscribers: { status: 'initial' },
		summary: { status: 'initial' },
	},
};

const ignoreThunks: Middleware = () => ( next ) => ( action ) =>
	typeof action === 'function' ? undefined : next( action );

function renderNewsletterImporter(
	step: 'content' | 'subscribers' | 'summary' | 'reset' = 'content'
) {
	const queryClient = new QueryClient( {
		defaultOptions: {
			queries: { retry: false },
			mutations: { retry: false },
		},
	} );

	const initialState = {
		ui: { selectedSiteId: SITE_ID },
		sites: {
			items: {
				[ SITE_ID ]: {
					ID: SITE_ID,
					slug: SITE_SLUG,
					URL: SITE_URL,
					name: 'Example',
					title: 'Example',
					options: { admin_url: `${ SITE_URL }/wp-admin/` },
				},
			},
		},
		imports: {
			importerStatus: {},
			importerLocks: {},
			isImporterStatusHydrated: true,
		},
	};
	const store = createStore(
		( state = initialState ) => state,
		initialState,
		applyMiddleware( ignoreThunks )
	);

	return {
		...render(
			<QueryClientProvider client={ queryClient }>
				<Provider store={ store }>
					<NewsletterImporter siteSlug={ SITE_SLUG } engine="substack" step={ step } />
				</Provider>
			</QueryClientProvider>
		),
		queryClient,
	};
}

describe( '<NewsletterImporter>', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( wp.req.get ).mockImplementation( ( { path }: { path: string } ) => {
			if ( path.includes( '/site-importer/paid-newsletter' ) ) {
				return Promise.resolve( emptyPaidNewsletterData );
			}
			return Promise.resolve( {} );
		} );
	} );

	it( 'stays on SelectNewsletterForm with the typed URL and server error when setOriginSite rejects, and clears error on edit', async () => {
		const user = userEvent.setup();
		let rejectPost!: ( err: Error ) => void;
		vi.mocked( wp.req.post ).mockImplementation(
			() =>
				new Promise( ( _resolve, reject ) => {
					rejectPost = reject;
				} )
		);

		renderNewsletterImporter();

		const input = await screen.findByRole( 'textbox' );
		await user.type( input, 'nonexistent-test-domain.substack.co' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		} );
		expect( page ).not.toHaveBeenCalled();

		rejectPost( new Error( 'Invalid import URL' ) );

		expect( await screen.findByText( SERVER_ERROR ) ).toBeVisible();
		expect( screen.getByRole( 'textbox' ) ).toHaveValue( 'nonexistent-test-domain.substack.co' );
		expect( page ).not.toHaveBeenCalled();

		await user.type( screen.getByRole( 'textbox' ), 'm' );

		await waitFor( () => {
			expect( screen.queryByText( SERVER_ERROR ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'waits for setOriginSite to resolve before advancing to the content step and navigating', async () => {
		const user = userEvent.setup();
		let resolvePost!: ( value: unknown ) => void;
		vi.mocked( wp.req.post ).mockImplementation(
			() =>
				new Promise( ( resolve ) => {
					resolvePost = resolve;
				} )
		);

		renderNewsletterImporter( 'reset' );

		const input = await screen.findByRole( 'textbox' );
		await user.type( input, 'https://substack.com/@testauthor' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( wp.req.post ).toHaveBeenCalledWith(
				expect.anything(),
				expect.objectContaining( { import_url: 'https://substack.com/@testauthor' } )
			);
		} );
		expect( page ).not.toHaveBeenCalled();

		resolvePost( {
			...emptyPaidNewsletterData,
			import_url: 'https://substack.com/@testauthor',
		} );

		await waitFor( () => {
			expect( page ).toHaveBeenCalledWith(
				`/import/newsletter/substack/${ SITE_SLUG }/content?from=substack.com%2F%40testauthor`
			);
		} );

		expect( await screen.findByText( 'Content' ) ).toBeVisible();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	} );

	it( 'does not navigate if unmounted before setOriginSite resolves', async () => {
		const user = userEvent.setup();
		let resolvePost!: ( value: unknown ) => void;
		vi.mocked( wp.req.post ).mockImplementation(
			() =>
				new Promise( ( resolve ) => {
					resolvePost = resolve;
				} )
		);

		const { unmount, queryClient } = renderNewsletterImporter( 'reset' );

		const input = await screen.findByRole( 'textbox' );
		await user.type( input, 'https://substack.com/@testauthor' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( wp.req.post ).toHaveBeenCalled();
		} );

		unmount();

		resolvePost( {
			...emptyPaidNewsletterData,
			import_url: 'https://substack.com/@testauthor',
		} );

		await waitFor( () => {
			expect( queryClient.isMutating() ).toBe( 0 );
		} );
		expect( page ).not.toHaveBeenCalled();
	} );
} );
