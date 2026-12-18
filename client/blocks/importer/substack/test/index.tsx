/**
 * @vitest-environment jsdom
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { applyMiddleware, createStore } from 'redux';
import { vi } from 'vitest';
import wp from 'calypso/lib/wp';
import { SubstackImporter } from '../index';
import type { SiteDetails } from '@automattic/data-stores';
import type { Middleware } from 'redux';

vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		req: {
			get: vi.fn(),
			post: vi.fn(),
		},
	},
} ) );

const SITE_ID = 456;
const SITE_SLUG = 'stepper.wordpress.com';
const SITE_URL = 'https://stepper.wordpress.com';

const SERVER_ERROR =
	"We couldn't find a Substack newsletter at that address. Check the URL and try again.";

const emptyPaidNewsletterData = {
	import_url: '',
	current_step: 'content',
	steps: {
		content: { status: 'initial' },
		subscribers: { status: 'initial' },
		summary: { status: 'initial' },
	},
};

const skippedPaidNewsletterData = {
	import_url: 'https://example.substack.com',
	current_step: 'summary',
	steps: {
		content: { status: 'skipped' },
		subscribers: { status: 'skipped' },
		summary: { status: 'initial' },
	},
};

const site = {
	ID: SITE_ID,
	slug: SITE_SLUG,
	URL: SITE_URL,
	name: 'Stepper Site',
	title: 'Stepper Site',
	options: { admin_url: `${ SITE_URL }/wp-admin/` },
} as unknown as SiteDetails;

const ignoreThunks: Middleware = () => ( next ) => ( action ) =>
	typeof action === 'function' ? undefined : next( action );

function renderSubstackImporter( {
	fromSite = '',
	initialEntry = '/setup/site-setup/importerSubstack',
}: {
	fromSite?: string;
	initialEntry?: string;
} = {} ) {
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
				[ SITE_ID ]: site,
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

	return render(
		<QueryClientProvider client={ queryClient }>
			<Provider store={ store }>
				<MemoryRouter initialEntries={ [ initialEntry ] }>
					<SubstackImporter
						run={ false }
						siteId={ SITE_ID }
						siteSlug={ SITE_SLUG }
						site={ site }
						fromSite={ fromSite }
					/>
				</MemoryRouter>
			</Provider>
		</QueryClientProvider>
	);
}

describe( '<SubstackImporter>', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( wp.req.get ).mockImplementation( ( { path }: { path: string } ) => {
			if ( path.includes( '/site-importer/paid-newsletter' ) ) {
				return Promise.resolve( emptyPaidNewsletterData );
			}
			return Promise.resolve( {} );
		} );
	} );

	it( 'shows the server error with the typed URL when resetPaidNewsletter rejects and clears it on edit', async () => {
		const user = userEvent.setup();
		let rejectPost!: ( err: Error ) => void;
		vi.mocked( wp.req.post ).mockImplementation(
			() =>
				new Promise( ( _resolve, reject ) => {
					rejectPost = reject;
				} )
		);

		renderSubstackImporter();

		const input = await screen.findByRole( 'textbox' );
		await user.type( input, 'nonexistent-test-domain.substack.co' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		} );

		rejectPost( new Error( 'Invalid import URL' ) );

		const remountedInput = await screen.findByRole( 'textbox' );
		expect( remountedInput ).toHaveValue( 'nonexistent-test-domain.substack.co' );
		expect( screen.getByText( SERVER_ERROR ) ).toBeVisible();

		await user.type( remountedInput, 'm' );

		await waitFor( () => {
			expect( screen.queryByText( SERVER_ERROR ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'shows the server error with fromSite prop when setOriginSite rejects on mount and clears it on edit', async () => {
		const user = userEvent.setup();
		let rejectPost!: ( err: Error ) => void;
		vi.mocked( wp.req.post ).mockImplementation(
			() =>
				new Promise( ( _resolve, reject ) => {
					rejectPost = reject;
				} )
		);

		renderSubstackImporter( { fromSite: 'bad-from-migration.substack.co' } );

		await waitFor( () => {
			expect( wp.req.post ).toHaveBeenCalledTimes( 1 );
		} );
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();

		rejectPost( new Error( 'Invalid import URL' ) );

		const input = await screen.findByRole( 'textbox' );
		expect( input ).toHaveValue( 'bad-from-migration.substack.co' );
		expect( screen.getByText( SERVER_ERROR ) ).toBeVisible();

		await user.type( input, 'm' );

		await waitFor( () => {
			expect( screen.queryByText( SERVER_ERROR ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'clears setOriginSite error when retrying Continue without editing', async () => {
		const user = userEvent.setup();
		let rejectInitialPost!: ( err: Error ) => void;
		vi.mocked( wp.req.post )
			.mockImplementationOnce(
				() =>
					new Promise( ( _resolve, reject ) => {
						rejectInitialPost = reject;
					} )
			)
			.mockResolvedValueOnce( emptyPaidNewsletterData );

		renderSubstackImporter( { fromSite: 'retry-me.substack.com' } );

		await waitFor( () => {
			expect( wp.req.post ).toHaveBeenCalledTimes( 1 );
		} );
		rejectInitialPost( new Error( 'Transient error' ) );

		expect( await screen.findByText( SERVER_ERROR ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		await waitFor( () => {
			expect( screen.queryByText( SERVER_ERROR ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'clears submittedUrl when resetting the importer from summary', async () => {
		const user = userEvent.setup();
		vi.mocked( wp.req.get ).mockImplementation( ( { path }: { path: string } ) => {
			if ( path.includes( '/site-importer/paid-newsletter' ) ) {
				return Promise.resolve( skippedPaidNewsletterData );
			}
			return Promise.resolve( {} );
		} );
		vi.mocked( wp.req.post ).mockResolvedValue( emptyPaidNewsletterData );

		renderSubstackImporter( {
			fromSite: 'https://example.substack.com',
			initialEntry: '/setup/site-setup/importerSubstack?importerStep=summary',
		} );

		const startOverButton = await screen.findByRole( 'button', { name: 'Start over' } );
		await user.click( startOverButton );

		const input = await screen.findByRole( 'textbox' );
		expect( input ).toHaveValue( '' );
	} );

	it( 'clears submittedUrl when resetImporter runs on beforeunload after completion', async () => {
		const donePaidNewsletterData = {
			import_url: 'https://example.substack.com',
			current_step: 'summary',
			steps: {
				content: { status: 'done' },
				subscribers: { status: 'done' },
				summary: { status: 'done' },
			},
		};
		vi.mocked( wp.req.get ).mockImplementation( ( { path }: { path: string } ) => {
			if ( path.includes( '/site-importer/paid-newsletter' ) ) {
				return Promise.resolve( donePaidNewsletterData );
			}
			return Promise.resolve( {} );
		} );
		vi.mocked( wp.req.post ).mockResolvedValue( emptyPaidNewsletterData );

		renderSubstackImporter( {
			fromSite: 'https://example.substack.com',
			initialEntry: '/setup/site-setup/importerSubstack?importerStep=summary',
		} );

		await screen.findByRole( 'heading', { name: /Success!/ } );

		act( () => {
			window.dispatchEvent( new Event( 'beforeunload' ) );
		} );

		const input = await screen.findByRole( 'textbox' );
		expect( input ).toHaveValue( '' );
	} );
} );
