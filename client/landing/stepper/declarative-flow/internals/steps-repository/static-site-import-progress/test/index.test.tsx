/**
 * @vitest-environment jsdom
 */
import { useStaticSiteImport } from '@automattic/api-queries';
import { HelpCenter } from '@automattic/data-stores';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { select } from '@wordpress/data';
import nock from 'nock';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { startWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
import documentHeadReducer from 'calypso/state/document-head/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import StaticSiteImportProgressStep from '..';
import { mockStepProps } from '../../test/helpers';
import type { StaticSiteImportProgressStartedImport } from '..';
import type { StaticSiteImport } from '@automattic/api-queries';

vi.mock( '@automattic/api-queries', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/api-queries' ) >(
		'@automattic/api-queries'
	) ),
	useStaticSiteImport: vi.fn(),
} ) );

vi.mock( 'calypso/landing/stepper/utils/wow-funnel-site', () => ( {
	startWowFunnelSite: vi.fn(),
} ) );

const mockApi = () => nock( 'https://public-api.wordpress.com:443' );

const STARTED: StaticSiteImportProgressStartedImport = {
	action: 'started',
	importSessionId: 'abc123',
	previewSiteId: 456,
	previewSiteSlug: 'preview.wpcomstaging.com',
	sourceUrl: 'https://source.example.com',
};

const MOVE = { from: 'source.example.com', startedImport: STARTED };

type Props = { from?: string; startedImport?: StaticSiteImportProgressStartedImport };

const render = ( siteImport: StaticSiteImport | null, props: Props = MOVE ) => {
	vi.mocked( useStaticSiteImport ).mockReturnValue( siteImport );
	const submit = vi.fn();
	const ui = () => (
		<MemoryRouter>
			<StaticSiteImportProgressStep
				{ ...mockStepProps( { navigation: { submit }, stepName: 'static-site-import-progress' } ) }
				{ ...props }
			/>
		</MemoryRouter>
	);
	const { rerender } = renderWithProvider( ui(), {
		reducers: { documentHead: documentHeadReducer, ui: uiReducer },
	} );
	return Object.assign( submit, {
		/** Updates the move the step follows, as its next poll would. */
		update( next: StaticSiteImport | null ) {
			vi.mocked( useStaticSiteImport ).mockReturnValue( next );
			rerender( ui() );
		},
	} );
};

/** Renders a move the step watches finish. */
const renderFinishing = ( finished: StaticSiteImport ) => {
	const submit = render( { status: 'moving' } );
	submit.update( finished );
	return submit;
};

describe( 'StaticSiteImportProgressStep', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'shows the move’s steps beside a window onto the site', () => {
		const submit = render( { status: 'moving' } );

		expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
		expect(
			screen.getByText(
				'We’re copying source.example.com into a private preview on WordPress.com. Your current site stays live and unchanged.'
			)
		).toBeVisible();
		expect( screen.getByText( 'Preparing your preview' ) ).toBeVisible();
		expect( useStaticSiteImport ).toHaveBeenCalledWith( 456, 'abc123', { approve: false } );
		expect( submit ).not.toHaveBeenCalled();
	} );

	it( 'fills the bar stage by stage, and says what each finished stage did', () => {
		render( {
			status: 'moving',
			session: {
				state: 'building',
				preview_summary: [],
				progress: {
					phase: 'building',
					pages_total: 12,
					pages_captured: 12,
					step_seconds: { inspecting: 14, capturing: 48 },
					building: { stage: 'compile_pages', current: 6, total: 12 },
				},
			},
		} as StaticSiteImport );

		expect( screen.getByText( '12 pages found · 14s' ) ).toBeVisible();
		expect( screen.getByText( '12 pages copied · 48s' ) ).toBeVisible();
		expect( screen.getByText( 'Turning your pages into blocks · 6 of 12' ) ).toBeVisible();
		expect( screen.getByRole( 'progressbar', { name: 'Copy progress' } ) ).toHaveAttribute(
			'aria-valuenow',
			'63'
		);
		const fills = Array.from(
			document.querySelectorAll< HTMLElement >( '.static-site-import-stage-progress__fill' )
		).map( ( fill ) => fill.style.inlineSize );
		expect( fills ).toEqual( [ '100%', '100%', '50%', '0%' ] );
	} );

	it( 'submits to continue while the move runs', async () => {
		const submit = render( { status: 'moving' } );

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue while we’re copying' } ) );

		expect( submit ).toHaveBeenCalledWith( { action: 'continue' } );
	} );

	it( 'shows the stages and the window before the move has any progress', () => {
		render( null );

		expect( screen.getByText( 'Finding your pages' ) ).toBeVisible();
		expect( screen.getByText( 'Preparing your preview' ) ).toBeVisible();
		expect( screen.getByRole( 'progressbar', { name: 'Copy progress' } ) ).toBeVisible();
		expect( document.querySelector( '.static-site-import-colliding-cards' ) ).toBeVisible();
	} );

	it( 'shows the colliding cards until a page is copied', () => {
		render( {
			status: 'moving',
			session: {
				state: 'capturing',
				progress: { pages: [ { path: '/', captured: false } ] },
			},
		} as StaticSiteImport );

		expect( document.querySelector( '.static-site-import-colliding-cards' ) ).toBeVisible();
		expect(
			document.querySelector( '.static-site-import-snapshot__pages' )
		).not.toBeInTheDocument();
	} );

	it( 'lists the pages in place of the colliding cards once one is copied', () => {
		render( {
			status: 'moving',
			session: {
				state: 'building',
				preview_image_url: 'https://preview.example/shot.png',
				progress: {
					pages: [
						{ path: '/', captured: true },
						{ path: '/about/', captured: false },
					],
				},
			},
		} as StaticSiteImport );

		const pages = document.querySelectorAll( '.static-site-import-snapshot__pages li' );
		expect( pages ).toHaveLength( 2 );
		expect( pages[ 0 ] ).toHaveClass( 'is-captured' );
		expect( pages[ 1 ] ).not.toHaveClass( 'is-captured' );
		expect(
			document.querySelector( '.static-site-import-colliding-cards' )
		).not.toBeInTheDocument();
		expect(
			document.querySelector( '.static-site-import-snapshot__image' )
		).not.toBeInTheDocument();
	} );

	it( 'submits a finished move with the preview’s share link', () => {
		const submit = renderFinishing( {
			status: 'finished',
			isPreview: true,
			previewUrl: 'https://preview.wpcomstaging.com/?share=abc',
		} );

		expect( submit ).toHaveBeenCalledTimes( 1 );
		expect( submit ).toHaveBeenCalledWith( {
			action: 'finished',
			previewUrl: 'https://preview.wpcomstaging.com/?share=abc',
		} );
	} );

	it( 'submits a finished move without a share link once waiting for one ends', () => {
		vi.useFakeTimers();
		try {
			const submit = renderFinishing( { status: 'finished', isPreview: true } );
			expect( submit ).not.toHaveBeenCalled();

			act( () => vi.advanceTimersByTime( 30000 ) );

			expect( submit ).toHaveBeenCalledTimes( 1 );
			expect( submit ).toHaveBeenCalledWith( { action: 'finished', previewUrl: undefined } );
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'waits on a move that had finished before the step opened, until the customer continues', async () => {
		const previewUrl = 'https://preview.wpcomstaging.com/?share=abc';
		const submit = render( { status: 'finished', isPreview: true, previewUrl } );

		expect( submit ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( submit ).toHaveBeenCalledWith( { action: 'finished', previewUrl } );
	} );

	it.each( [
		[ 'failed', { status: 'failed' } ],
		[ 'was refused', { status: 'failed', isRefused: true } ],
		[ 'stalled', { status: 'stalled' } ],
		[ 'is unavailable', { status: 'unavailable' } ],
	] as const )( 'submits a move that %s as stopped', ( _name, siteImport ) => {
		const submit = render( siteImport );

		expect( submit ).toHaveBeenCalledWith( { action: 'stopped' } );
	} );

	it( 'submits as stopped when the preview’s ID is unknown', () => {
		const submit = render( null, {
			...MOVE,
			startedImport: { ...STARTED, previewSiteId: undefined },
		} );

		expect( submit ).toHaveBeenCalledWith( { action: 'stopped' } );
	} );

	describe( 'without a started move', () => {
		beforeAll( () => nock.disableNetConnect() );
		afterEach( () => nock.cleanAll() );

		it( 'starts the import onto a new preview, and shows it', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 200, { session_id: 'abc123', state: 'capture_queued' } );
			vi.mocked( startWowFunnelSite ).mockResolvedValue( {
				blogId: 456,
				siteSlug: 'preview.wpcomstaging.com',
				funnelSlug: 'preview',
				funnelKey: 'key',
			} );
			const submit = render( { status: 'moving' }, { from: 'source.example.com' } );

			expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
			await waitFor( () => expect( submit ).toHaveBeenCalledWith( STARTED ) );
			expect( startWowFunnelSite ).toHaveBeenCalledWith( {
				funnelSlug: 'preview',
				funnelArgs: { import_session_id: 'abc123' },
			} );
			expect( useStaticSiteImport ).toHaveBeenLastCalledWith( 456, 'abc123', { approve: false } );
			expect( submit ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'submits that no preview can be built', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 200, { session_id: 'abc123', state: 'capture_queued' } );
			vi.mocked( startWowFunnelSite ).mockRejectedValue( new Error( 'nope' ) );
			const submit = render( null, { from: 'source.example.com' } );

			await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action: 'preview_failed' } ) );
		} );

		it( 'submits a WordPress source to migrate', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 400, { code: 'static_site_import_source_is_wordpress' } );
			const submit = render( null, { from: 'source.example.com' } );

			await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action: 'migrate' } ) );
			expect( startWowFunnelSite ).not.toHaveBeenCalled();
		} );

		it( 'says a refused source can’t be imported', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 400, { code: 'static_site_import_source_refused' } );
			const submit = render( null, { from: 'source.example.com' } );

			expect(
				await screen.findByRole( 'heading', { name: 'We can’t import this site' } )
			).toBeVisible();
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'keeps the site in view, holding still, when the copy can’t start', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 400, { code: 'rest_invalid_param' } );
			render( null, { from: 'source.example.com' } );

			await screen.findByRole( 'heading', { name: 'We couldn’t copy your site' } );

			expect( document.querySelector( '.static-site-import-snapshot__host' ) ).toHaveTextContent(
				'source.example.com'
			);
			expect( document.querySelector( '.static-site-import-snapshot' ) ).not.toHaveClass(
				'is-copying'
			);
			expect( document.querySelector( '.static-site-import-colliding-cards' ) ).toBeNull();
		} );

		it.each( [
			[ 500, 'internal_server_error', 'Something went wrong on our side', 'Get help' ],
			[ 404, 'static_site_import_disabled', 'Something went wrong on our side', 'Get help' ],
			[ 400, 'rest_invalid_param', 'It may be offline', 'Change address' ],
		] )(
			'says a %d %s error stopped the copy, and tries again',
			async ( status, code, reason, otherAction ) => {
				mockApi()
					.post( '/wpcom/v2/static-site-import-session' )
					.query( true )
					.reply( status, { code, message: code } );
				mockApi()
					.post( '/wpcom/v2/static-site-import-session' )
					.query( true )
					.reply( 200, { session_id: 'abc123', state: 'capture_queued' } );
				vi.mocked( startWowFunnelSite ).mockResolvedValue( {
					blogId: 456,
					siteSlug: 'preview.wpcomstaging.com',
					funnelSlug: 'preview',
					funnelKey: 'key',
				} );
				const submit = render( { status: 'moving' }, { from: 'source.example.com' } );

				expect(
					await screen.findByRole( 'heading', { name: 'We couldn’t copy your site' } )
				).toBeVisible();
				expect( screen.getByText( new RegExp( reason ) ) ).toBeVisible();
				expect( screen.getByRole( 'button', { name: otherAction } ) ).toBeVisible();
				expect( submit ).not.toHaveBeenCalled();

				await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

				await waitFor( () => expect( submit ).toHaveBeenCalledWith( STARTED ) );
				expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
			}
		);

		it( 'says the copy failed on our side when the request gets no answer', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.replyWithError( 'socket hang up' );
			const submit = render( null, { from: 'source.example.com' } );

			expect(
				await screen.findByRole( 'heading', { name: 'We couldn’t copy your site' } )
			).toBeVisible();
			expect( screen.getByText( /Something went wrong on our side/ ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Get help' } ) ).toBeVisible();
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'opens the Help Center after the copy failed on our side', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 500, { code: 'internal_server_error' } );
			render( null, { from: 'source.example.com' } );

			await userEvent.click( await screen.findByRole( 'button', { name: 'Get help' } ) );

			expect( select( HelpCenter.register() ).isHelpCenterShown() ).toBe( true );
		} );

		it( 'says the copy failed again when trying again fails too', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.times( 2 )
				.reply( 500, { code: 'internal_server_error' } );
			const submit = render( null, { from: 'source.example.com' } );

			await userEvent.click( await screen.findByRole( 'button', { name: 'Try again' } ) );

			await waitFor( () => expect( nock.isDone() ).toBe( true ) );
			expect(
				await screen.findByRole( 'heading', { name: 'We couldn’t copy your site' } )
			).toBeVisible();
			expect( startWowFunnelSite ).not.toHaveBeenCalled();
			expect( submit ).not.toHaveBeenCalled();
		} );

		it( 'submits to change the address after the source couldn’t be copied', async () => {
			mockApi()
				.post( '/wpcom/v2/static-site-import-session' )
				.query( true )
				.reply( 400, { code: 'rest_invalid_param' } );
			const submit = render( null, { from: 'source.example.com' } );

			await userEvent.click( await screen.findByRole( 'button', { name: 'Change address' } ) );

			expect( submit ).toHaveBeenCalledWith( { action: 'change_source' } );
		} );

		it( 'submits as unavailable without a source', () => {
			const submit = render( null, {} );

			expect( submit ).toHaveBeenCalledWith( { action: 'unavailable' } );
		} );
	} );
} );
