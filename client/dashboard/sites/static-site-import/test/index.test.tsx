/**
 * @vitest-environment jsdom
 */
import { useStaticSiteImport } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { vi } from 'vitest';
import { render } from '../../../test-utils';
import {
	StaticSiteImportFailed,
	StaticSiteImportNotice,
	StaticSiteImportProgress,
	useOpenPreviewWhenReady,
} from '../index';
import type { StaticSiteImportSearch } from '../index';
import type { Site, StaticSiteImportSession } from '@automattic/api-core';
import type { StaticSiteImport as StaticSiteImportState } from '@automattic/api-queries';

const site = {
	ID: 42,
	slug: 'busybears.wordpress.com',
	URL: 'https://busybears.wordpress.com',
	options: { admin_url: 'https://busybears.wordpress.com/wp-admin/' },
} as unknown as Site;

const search = {
	importSessionId: 'abc123',
	from: 'busybearscleaning.com',
	platform: 'wix',
};

function setSearch( values: StaticSiteImportSearch ) {
	const query = new URLSearchParams();
	for ( const [ key, value ] of Object.entries( values ) ) {
		if ( value !== undefined ) {
			query.set( key, value );
		}
	}
	window.history.replaceState( {}, '', `/?${ query }` );
}

beforeEach( () => setSearch( search ) );

const session = ( state: string, extra = {} ) => ( {
	session_id: 'abc123',
	status: 'new',
	state,
	source_digest: 'digest',
	preview_summary: { pages: 12 },
	site_url: '',
	connectable_domain: 'busybearscleaning.com',
	...extra,
} );

const mockApi = () => nock( 'https://public-api.wordpress.com' );

const mockNoPreviewSites = () =>
	mockApi().get( '/wpcom/v2/wow-funnel/pending' ).query( true ).reply( 200, { pending: false } );

function StaticSiteImport() {
	const siteImport = useStaticSiteImport( site.ID, search.importSessionId );
	if ( ! siteImport ) {
		return null;
	}
	// Mirrors the site Overview: a failed move (unless refused) replaces the progress card.
	if ( siteImport.status === 'moving' ) {
		return <StaticSiteImportProgress siteImport={ siteImport } isPreview={ false } />;
	}
	if ( siteImport.status === 'failed' && ! siteImport.isRefused ) {
		return <StaticSiteImportFailed site={ site } />;
	}
	return <StaticSiteImportNotice site={ site } siteImport={ siteImport } />;
}

describe( 'StaticSiteImportCard', () => {
	test( 'names this site as the destination while the site is still being read', async () => {
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'capturing' ) );
		const approve = mockApi()
			.post(
				'/wpcom/v2/static-site-import-session/abc123/approve',
				( body ) => body.destination_blog_id === 42 && body.launch === false
			)
			.reply( 200, session( 'queued' ) );
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'queued' ) );

		render( <StaticSiteImport /> );

		expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
		await waitFor( () => expect( approve.isDone() ).toBe( true ) );
	} );

	test( 'does not approve again once delivery is bound to this site', async () => {
		const sessionRequest = mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'queued', { site_url: 'https://busybears.wordpress.com' } ) );
		const approve = mockApi()
			.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
			.reply( 200, session( 'queued' ) );

		render( <StaticSiteImport /> );

		await waitFor( () => expect( sessionRequest.isDone() ).toBe( true ) );
		expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
		expect( approve.isDone() ).toBe( false );
	} );

	test( 'leaves the destination alone when asked not to approve', async () => {
		const sessionRequest = mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'capturing' ) );
		const approve = mockApi()
			.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
			.reply( 409, { code: 'static_site_import_session_not_ready', message: 'Not ready.' } );

		function MoveStatus() {
			const siteImport = useStaticSiteImport( site.ID, search.importSessionId, {
				approve: false,
			} );
			return <p>{ siteImport?.session?.state }</p>;
		}
		render( <MoveStatus /> );

		expect( await screen.findByText( 'capturing' ) ).toBeVisible();
		expect( sessionRequest.isDone() ).toBe( true );
		expect( approve.isDone() ).toBe( false );
	} );

	test( 'keeps moving while another approval holds the delivery', async () => {
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.times( 2 )
			.query( true )
			.reply( 200, session( 'building' ) );
		const approve = mockApi()
			.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
			.reply( 409, {
				code: 'static_site_import_session_approval_in_progress',
				message: 'Another approval is in progress.',
			} );

		render( <StaticSiteImport /> );

		await waitFor( () => expect( approve.isDone() ).toBe( true ) );
		expect( screen.getByRole( 'heading', { name: 'Copying your site' } ) ).toBeVisible();
	} );

	const currentStepOf = (
		state: string,
		extra = {},
		moveSearch: StaticSiteImportSearch = search
	) => {
		const siteImport = {
			status: 'moving',
			session: session( state, extra ) as StaticSiteImportSession,
		} as StaticSiteImportState;
		setSearch( moveSearch );
		render( <StaticSiteImportProgress siteImport={ siteImport } isPreview={ false } /> );
		const current = screen
			.getAllByRole( 'listitem' )
			.filter( ( item ) => item.getAttribute( 'aria-current' ) === 'step' );
		expect( current ).toHaveLength( 1 );
		return current[ 0 ];
	};

	test.each( [
		[ 'capture_queued', {}, 'Finding your pages' ],
		[ 'capturing', { progress: { phase: 'inspecting' } }, 'Finding your pages' ],
		[
			'capturing',
			{ progress: { phase: 'capturing', finding_pages: true } },
			'Finding your pages',
		],
		[
			'capturing',
			{ progress: { phase: 'capturing', pages_captured: 3, pages_total: 12 } },
			'Copying your pages',
		],
		[ 'building', { progress: { phase: 'building' } }, 'Building your site' ],
		[ 'building', { progress: { phase: 'exporting' } }, 'Building your site' ],
		[ 'preview_ready', {}, 'Moving it onto your site' ],
		[ 'queued', {}, 'Moving it onto your site' ],
	] )( 'shows a %s session on the step the server reports', ( state, extra, currentStep ) => {
		expect( currentStepOf( state, extra ) ).toHaveTextContent( currentStep );
	} );

	test( 'counts the pages copied so far while copying', () => {
		const current = currentStepOf( 'capturing', {
			progress: { phase: 'capturing', pages_captured: 3, pages_total: 12 },
		} );

		expect( current ).toHaveTextContent( 'Copying your pages' );
		expect( current ).toHaveTextContent( '3 of 12' );
		expect( screen.getAllByRole( 'listitem' )[ 0 ] ).toHaveTextContent( '12 pages found' );
	} );

	test( 'says it is on the first page before any page is copied', () => {
		const current = currentStepOf( 'capturing', {
			progress: { phase: 'capturing', pages_captured: 0, pages_total: 12 },
		} );

		expect( current ).toHaveTextContent( 'Working on the first page' );
		expect( current ).not.toHaveTextContent( '0 of 12' );
	} );

	test.each( [
		[ { phase: 'building' }, 'Setting up WordPress' ],
		[
			{ phase: 'building', building: { stage: 'prepare_shared', current: 0, total: 13 } },
			'Preparing your styles and layout',
		],
		[
			{ phase: 'building', building: { stage: 'compile_pages', current: 5, total: 13 } },
			'Turning your pages into blocks · 5 of 13',
		],
		[
			{ phase: 'building', building: { stage: 'prepare_pages', current: 0, total: 13 } },
			'Preparing your pages · Working on the first page',
		],
		[
			{ phase: 'building', building: { stage: 'compile_pages', current: 0, total: 13 } },
			'Turning your pages into blocks · Working on the first block',
		],
		[
			{ phase: 'building', building: { stage: 'compose', current: 13, total: 13 } },
			'Putting your theme together',
		],
		[
			{ phase: 'building', building: { stage: 'materialize', current: 13, total: 13 } },
			'Creating your pages and theme',
		],
		[
			{ phase: 'exporting', building: { stage: 'completed', current: 13, total: 13 } },
			'Packaging your site',
		],
	] )( 'says what the build is doing: %o', ( progress, detail ) => {
		expect( currentStepOf( 'building', { progress } ) ).toHaveTextContent( detail );
	} );

	test( 'shows no build detail for a step it doesn’t know', () => {
		expect(
			currentStepOf( 'building', {
				progress: { phase: 'building', building: { stage: 'something_new', current: 1, total: 2 } },
			} )
		).toHaveTextContent( /^Building your site$/ );
	} );

	test( 'shows no page count it can’t back once the server stops reporting progress', () => {
		currentStepOf( 'queued', { preview_summary: { pages: 15 } } );

		expect( screen.getAllByRole( 'listitem' )[ 0 ] ).toHaveTextContent( /^Finding your pages$/ );
	} );

	test( 'moves the checklist forward when the session moves on', async () => {
		function Moving() {
			const [ state, setState ] = useState( 'capturing' );
			const siteImport = { status: 'moving', session: session( state ) } as StaticSiteImportState;
			return (
				<>
					<button onClick={ () => setState( 'building' ) }>Move on</button>
					<StaticSiteImportProgress siteImport={ siteImport } isPreview={ false } />
				</>
			);
		}
		render( <Moving /> );

		await userEvent.click( screen.getByRole( 'button', { name: 'Move on' } ) );

		expect( screen.getAllByRole( 'listitem' )[ 2 ] ).toHaveAttribute( 'aria-current', 'step' );
	} );

	test.each( [
		[ { current_page: '/about-us/' }, '4 of 12' ],
		[ { current_page: '/contact/', capture_stage: 'media' }, 'Saving your images' ],
		[ { capture_stage: 'finalizing' }, 'Saving your pages' ],
	] )( 'says what the copy is doing: %o', ( progress, activity ) => {
		const current = currentStepOf( 'capturing', {
			progress: { phase: 'capturing', pages_captured: 4, pages_total: 12, ...progress },
		} );

		expect( within( current ).getByRole( 'status' ) ).toHaveTextContent( activity );
	} );

	test( 'follows the page being copied in the window’s address bar', () => {
		currentStepOf( 'capturing', {
			progress: { pages_captured: 4, pages_total: 12, current_page: '/caf%C3%A9/' },
		} );

		expect( document.querySelector( '.static-site-import-snapshot__address' ) ).toHaveTextContent(
			'busybearscleaning.com/café/'
		);
	} );

	// Without the source's address there are no cards to collide, so the snapshot lists the pages.
	const searchWithoutSource = { ...search, from: undefined };

	// The page list is decoration beside the checklist, hidden from assistive technology.
	const pageList = () =>
		document.querySelector< HTMLElement >( '.static-site-import-snapshot__pages' ) as HTMLElement;

	test( 'lists every page found and ticks only the copied ones', () => {
		currentStepOf(
			'capturing',
			{
				progress: {
					phase: 'capturing',
					pages_captured: 1,
					pages_total: 3,
					current_page: '/about/',
					pages: [
						{ path: '/', captured: false },
						{ path: '/about/', captured: true },
						{ path: '/caf%C3%A9/', captured: false },
					],
				},
			},
			searchWithoutSource
		);

		const list = within( pageList() );
		const rows = [ 'Home page', '/about/', '/café/' ].map( ( name ) =>
			list.getByText( name ).closest( 'li' )
		);
		expect( rows.map( ( row ) => row?.classList.contains( 'is-captured' ) ) ).toEqual( [
			false,
			true,
			false,
		] );
	} );

	test( 'says how many pages were copied once copying is done', () => {
		currentStepOf( 'building', {
			progress: { phase: 'building', pages_captured: 12, pages_total: 12 },
		} );

		expect( screen.getAllByRole( 'listitem' )[ 1 ] ).toHaveTextContent( '12 pages copied' );
	} );

	test( 'keeps the colliding cards up until a page is copied, then lists the pages', async () => {
		function Capturing() {
			const [ captured, setCaptured ] = useState( false );
			const siteImport = {
				status: 'moving',
				session: session( 'capturing', {
					progress: { pages_total: 2, pages: [ { path: '/', captured } ] },
					preview_image_url: 'https://example.com/preview.png',
				} ),
			} as StaticSiteImportState;
			return (
				<>
					<button onClick={ () => setCaptured( true ) }>Copy a page</button>
					<StaticSiteImportProgress siteImport={ siteImport } isPreview={ false } />
				</>
			);
		}
		render( <Capturing /> );
		const cards = () => document.querySelector( '.static-site-import-colliding-cards' );

		expect( cards() ).toBeInTheDocument();
		expect( pageList() ).not.toBeInTheDocument();

		await userEvent.click( screen.getByRole( 'button', { name: 'Copy a page' } ) );

		expect( cards() ).not.toBeInTheDocument();
		expect( within( pageList() ).getByText( 'Home page' ) ).toBeVisible();
		expect( screen.queryByRole( 'img' ) ).not.toBeInTheDocument();
	} );

	test( 'lists the pages copied while watching when the server lists none', () => {
		currentStepOf(
			'capturing',
			{
				progress: {
					phase: 'capturing',
					pages_captured: 1,
					pages_total: 3,
					current_page: '/about/',
				},
			},
			searchWithoutSource
		);

		const list = within( pageList() );
		expect( list.getByText( '/about/' ).closest( 'li' ) ).toHaveClass( 'is-captured' );
		expect( list.queryByText( 'Home page' ) ).not.toBeInTheDocument();
	} );

	test( 'says how long each finished step took', () => {
		currentStepOf( 'building', {
			progress: { phase: 'building', step_seconds: { inspecting: 12, capturing: 130 } },
		} );

		const [ found, copied ] = screen.getAllByRole( 'listitem' );
		expect( found ).toHaveTextContent( '12s' );
		expect( copied ).toHaveTextContent( '2m 10s' );
	} );

	test( 'shows what the restore onto the site is doing', () => {
		const current = currentStepOf( 'queued', {
			progress: {
				delivery: {
					stage: 'process_files',
					step: 5,
					total_steps: 9,
					stage_started_at: Math.floor( Date.now() / 1000 ) - 20,
					restore_started_at: Math.floor( Date.now() / 1000 ) - 65,
					files: { done: 1204, total: 3800 },
				},
			},
		} );

		expect( current ).toHaveTextContent( 'Moving it onto your site' );
		expect( current ).toHaveTextContent( 'Copying your files' );
	} );

	test.each( [
		[ 'convert_to_atomic', 'Setting up your site’s hosting' ],
		[ 'recreate_database', 'Setting up your content' ],
		[ 'verify_site_integrity', 'Checking everything works' ],
	] )( 'names the %s restore step', ( stage, activity ) => {
		const current = currentStepOf( 'queued', {
			progress: {
				delivery: { stage, step: 1, total_steps: 9, stage_started_at: 1 },
			},
		} );

		expect( current ).toHaveTextContent( activity );
	} );

	test( 'fills each stage’s part of the bar as that stage goes', () => {
		currentStepOf( 'building', {
			progress: {
				phase: 'building',
				pages_total: 12,
				building: { stage: 'compile_pages', current: 6, total: 12 },
			},
		} );

		expect( screen.getByRole( 'progressbar', { name: 'Copy progress' } ) ).toHaveAttribute(
			'aria-valuenow',
			'63'
		);
		const fills = Array.from(
			document.querySelectorAll< HTMLElement >( '.static-site-import-stage-progress__fill' )
		).map( ( fill ) => fill.style.inlineSize );
		expect( fills ).toEqual( [ '100%', '100%', '50%', '0%' ] );
	} );

	test.each( [
		[ true, 'Preparing your preview' ],
		[ false, 'Moving it onto your site' ],
	] )( 'names the last stage for where the copy goes (preview: %s)', ( isPreview, label ) => {
		const siteImport = {
			status: 'moving',
			session: session( 'queued' ) as StaticSiteImportSession,
		} as StaticSiteImportState;
		render( <StaticSiteImportProgress siteImport={ siteImport } isPreview={ isPreview } /> );

		expect( screen.getAllByRole( 'listitem' )[ 3 ] ).toHaveTextContent( label );
	} );

	test( 'shows the old site’s home page once capture has a picture of it', () => {
		currentStepOf(
			'building',
			{ preview_image_url: 'https://example.com/preview.png' },
			searchWithoutSource
		);

		expect(
			screen.getByRole( 'img', { name: 'The home page of your current site' } )
		).toHaveAttribute( 'src', 'https://example.com/preview.png' );
	} );

	test( 'offers to connect the kept domain and preview the site once it is ready', async () => {
		mockNoPreviewSites();
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );

		render( <StaticSiteImport /> );

		expect( await screen.findByText( 'Your site is ready' ) ).toBeVisible();
		expect(
			screen.getByText(
				'busybearscleaning.com is copied and live on WordPress.com. Its visitors see your old site until you connect your domain.'
			)
		).toBeVisible();

		const connect = screen.getByRole( 'link', { name: 'Connect busybearscleaning.com' } );
		expect( connect ).toHaveAttribute(
			'href',
			expect.stringContaining( 'initialQuery=busybearscleaning.com' )
		);

		const preview = screen.getByRole( 'link', { name: /View site/ } );
		expect( preview ).toHaveAttribute( 'href', 'https://busybears.wordpress.com' );
		expect( preview ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'offers to get a domain when the old address is missing', () => {
		setSearch( { ...search, from: undefined } );
		render( <StaticSiteImportNotice site={ site } siteImport={ { status: 'finished' } } /> );

		expect( screen.getByText( 'Your site is ready' ) ).toBeVisible();
		const getDomain = screen.getByRole( 'link', { name: 'Get a domain' } );
		// Domain search: /setup/domain, or /domains/add/<site> in the backported dashboard.
		expect( getDomain ).toHaveAttribute(
			'href',
			expect.stringMatching( /\/setup\/domain|\/domains\/add\/busybears\.wordpress\.com/ )
		);
		expect( getDomain ).not.toHaveAttribute( 'href', expect.stringContaining( 'use-my-domain' ) );
		expect( getDomain ).not.toHaveAttribute( 'href', expect.stringContaining( 'initialQuery' ) );
	} );

	test( 'offers to get a domain when the server names none the customer can connect', () => {
		setSearch( { ...search, from: 'https://ellenbauer37.wixsite.com/my-site-2' } );
		render(
			<StaticSiteImportNotice
				site={ site }
				siteImport={ {
					status: 'finished',
					session: session( 'finished', { connectable_domain: '' } ) as StaticSiteImportSession,
				} }
			/>
		);

		expect( screen.queryByRole( 'link', { name: /^Connect / } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Get a domain' } ) ).not.toHaveAttribute(
			'href',
			expect.stringContaining( 'initialQuery' )
		);
	} );

	describe( 'Tracks', () => {
		beforeEach( () => {
			mockNoPreviewSites();
		} );

		const finished = () =>
			mockApi()
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );
		const props = { site_id: 42, source_platform: 'wix' };

		test( 'records the ready notice being shown once', async () => {
			finished();
			const { recordTracksEvent } = render( <StaticSiteImport /> );

			await screen.findByText( 'Your site is ready' );
			const impressions = vi
				.mocked( recordTracksEvent )
				.mock.calls.filter(
					( [ name ] ) => name === 'calypso_dashboard_static_site_import_ready_notice_impression'
				);
			expect( impressions ).toEqual( [
				[ 'calypso_dashboard_static_site_import_ready_notice_impression', props ],
			] );
		} );

		test( 'records which button in the ready notice was clicked', async () => {
			finished();
			const { recordTracksEvent } = render( <StaticSiteImport /> );

			const connect = await screen.findByRole( 'link', { name: 'Connect busybearscleaning.com' } );
			connect.addEventListener( 'click', ( event ) => event.preventDefault() );
			await userEvent.click( connect );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_static_site_import_ready_notice_click',
				{ ...props, action: 'connect_domain' }
			);

			await userEvent.click( screen.getByRole( 'link', { name: /View site/ } ) );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_static_site_import_ready_notice_click',
				{ ...props, action: 'preview_site' }
			);
		} );

		test( 'records the ready notice being closed', async () => {
			finished();
			const { recordTracksEvent } = render( <StaticSiteImport /> );

			await screen.findByText( 'Your site is ready' );
			await userEvent.click( screen.getByRole( 'button', { name: 'Dismiss' } ) );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_static_site_import_ready_notice_dismiss',
				props
			);
		} );
	} );

	test( 'shows the failed move with the team and refund options when the move failed', async () => {
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'failed' ) );
		const purchases = mockApi()
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [ { ID: 991, is_plan: true, product_slug: 'personal-bundle' } ] );

		render( <StaticSiteImport /> );

		expect( await screen.findByRole( 'heading', { name: 'Your move stopped' } ) ).toBeVisible();
		await waitFor( () => expect( purchases.isDone() ).toBe( true ) );
		expect( await screen.findByRole( 'link', { name: 'Get a refund' } ) ).toBeVisible();
	} );

	test( 'hands the move to our migrations team as a non-WordPress migration ticket', async () => {
		mockApi().get( '/rest/v1.2/upgrades' ).query( true ).reply( 200, [] );
		const ticket = mockApi()
			.post( '/wpcom/v2/help/migration-ticket/new', {
				blog_url: 'busybears.wordpress.com',
				from_url: 'busybearscleaning.com',
				locale: 'en',
				context: 'site_is_not_wordpress',
				import_session_id: 'abc123',
			} )
			.reply( 200, { success: true } );

		render( <StaticSiteImportFailed site={ site } /> );
		await userEvent.click( screen.getByRole( 'button', { name: 'Let our team move it' } ) );

		expect( await screen.findByText( 'Our team has your move' ) ).toBeVisible();
		expect( ticket.isDone() ).toBe( true );
	} );

	describe( 'preview site', () => {
		const shareUrl = 'https://busybears.wpcomstaging.com/?share=code';

		test( 'offers to view and keep a finished preview instead of connecting a domain', async () => {
			mockApi()
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );
			mockApi()
				.get( '/wpcom/v2/wow-funnel/pending' )
				.query( true )
				.reply( 200, {
					pending: false,
					preview_sites: [ { blog_id: 42, site_slug: site.slug, share_url: shareUrl } ],
				} );

			render( <StaticSiteImport /> );

			expect( await screen.findByText( 'Your preview is ready' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: /View site/ } ) ).toHaveAttribute(
				'href',
				shareUrl
			);
			expect( screen.getByRole( 'link', { name: 'Choose a plan' } ) ).toHaveAttribute(
				'href',
				expect.stringContaining( `/plans/${ site.slug }` )
			);
			expect( screen.queryByRole( 'link', { name: /Connect/ } ) ).not.toBeInTheDocument();
		} );

		test( 'treats a site bought during the move as ready, even while the list still names it a preview', async () => {
			mockApi()
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );
			const pendingRequest = mockApi()
				.get( '/wpcom/v2/wow-funnel/pending' )
				.query( true )
				.reply( 200, {
					pending: false,
					preview_sites: [ { blog_id: 42, site_slug: site.slug, share_url: shareUrl } ],
				} );

			function BoughtSiteImport() {
				const siteImport = useStaticSiteImport( site.ID, search.importSessionId, {
					couldBePreview: false,
				} );
				return siteImport && <StaticSiteImportNotice site={ site } siteImport={ siteImport } />;
			}
			render( <BoughtSiteImport /> );

			expect( await screen.findByText( 'Your site is ready' ) ).toBeVisible();
			expect( screen.queryByText( 'Your preview is ready' ) ).not.toBeInTheDocument();
			expect( pendingRequest.isDone() ).toBe( false );
			nock.cleanAll();
		} );

		test( 'shows no ready notice while it looks up whether the site is a preview', () => {
			render(
				<StaticSiteImportNotice
					site={ site }
					siteImport={ { status: 'finished', isLookingUpPreview: true } }
				/>
			);

			expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'Your preview is ready' ) ).not.toBeInTheDocument();
		} );

		test( 'keeps looking up the preview while a list read before the build refreshes', async () => {
			mockApi()
				.get( '/wpcom/v2/static-site-import-session/abc123' )
				.query( true )
				.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );
			mockApi()
				.get( '/wpcom/v2/wow-funnel/pending' )
				.query( true )
				.delay( 100 )
				.reply( 200, {
					pending: false,
					preview_sites: [ { blog_id: 42, site_slug: site.slug, share_url: shareUrl } ],
				} );
			const queryClient = new QueryClient( {
				defaultOptions: { queries: { retry: false } },
			} );
			queryClient.setQueryData( [ 'wow-funnel', 'pending' ], { pending: false } );

			const { result } = renderHook(
				() => useStaticSiteImport( site.ID, search.importSessionId, { approve: false } ),
				{
					wrapper: ( { children } ) => (
						<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
					),
				}
			);

			await waitFor( () => expect( result.current?.status ).toBe( 'finished' ) );
			expect( result.current ).toMatchObject( { isPreview: false, isLookingUpPreview: true } );
			await waitFor( () =>
				expect( result.current ).toMatchObject( {
					isPreview: true,
					previewUrl: shareUrl,
					isLookingUpPreview: false,
				} )
			);
		} );

		const moving: StaticSiteImportState = { status: 'moving' };
		const finishedPreview: StaticSiteImportState = {
			status: 'finished',
			isPreview: true,
			previewUrl: shareUrl,
		};

		test.each( [
			{ name: 'opens a preview whose move finishes here', first: moving, opens: true },
			{
				name: 'stays on a preview that had already finished',
				first: finishedPreview,
				opens: false,
			},
		] )( '$name', async ( { first, opens } ) => {
			const assign = vi.fn();
			const originalLocation = window.location;
			Object.defineProperty( window, 'location', { value: { ...originalLocation, assign } } );

			const { rerender } = renderHook( ( siteImport ) => useOpenPreviewWhenReady( siteImport ), {
				initialProps: first,
			} );
			rerender( finishedPreview );

			await waitFor( () => expect( assign.mock.calls ).toEqual( opens ? [ [ shareUrl ] ] : [] ) );
			Object.defineProperty( window, 'location', { value: originalLocation } );
		} );
		test.each( [
			{
				name: 'keeps the progress up while a finished move looks up its preview',
				last: { status: 'finished', isLookingUpPreview: true },
				willOpen: true,
			},
			{
				name: 'keeps the progress up while the preview opens',
				last: finishedPreview,
				willOpen: true,
			},
			{
				name: 'shows the Overview once a finished move turns out not to be a preview',
				last: { status: 'finished', isPreview: false },
				willOpen: false,
			},
		] as { name: string; last: StaticSiteImportState; willOpen: boolean }[] )(
			'$name',
			( { last, willOpen } ) => {
				const assign = vi.fn();
				const originalLocation = window.location;
				Object.defineProperty( window, 'location', { value: { ...originalLocation, assign } } );

				const { result, rerender } = renderHook(
					( siteImport ) => useOpenPreviewWhenReady( siteImport ),
					{ initialProps: moving }
				);
				rerender( last );

				expect( result.current ).toBe( willOpen );
				Object.defineProperty( window, 'location', { value: originalLocation } );
			}
		);
	} );

	test( 'shows a neutral notice, not a failed move, when the move can’t be read', async () => {
		// Another account's move, or a wrong or expired link.
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 404, { code: 'static_site_import_session_not_found', message: 'Not found' } );

		render( <StaticSiteImport /> );

		expect( await screen.findByText( 'We can’t show this move' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'Your move stopped' } )
		).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: 'Get a refund' } ) ).not.toBeInTheDocument();
	} );

	test( 'offers to try again, not a refund, when naming the destination fails', async () => {
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.times( 2 )
			.reply( 200, session( 'queued' ) );
		mockApi()
			.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
			.reply( 500, { code: 'internal_error', message: 'Something went wrong' } );

		render( <StaticSiteImport /> );

		expect( await screen.findByText( 'Your move hasn’t started yet' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Contact us' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Let our team move it' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'heading', { name: 'Your move stopped' } )
		).not.toBeInTheDocument();
		nock.cleanAll();
	} );

	test( 'asks again to name the destination when trying again, even if the session has not changed', async () => {
		const user = userEvent.setup();
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.times( 3 )
			.reply( 200, session( 'preview_ready' ) );
		mockApi()
			.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
			.reply( 500, { code: 'internal_error', message: 'Something went wrong' } );
		const secondApprove = mockApi()
			.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
			.reply( 200, session( 'queued' ) );

		render( <StaticSiteImport /> );

		await user.click( await screen.findByRole( 'button', { name: 'Try again' } ) );

		await waitFor( () => expect( secondApprove.isDone() ).toBe( true ) );
		nock.cleanAll();
	} );

	test( 'trusts the move over a stale approval error once it finishes', async () => {
		mockNoPreviewSites();
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'queued' ) );
		mockApi()
			.post( '/wpcom/v2/static-site-import-session/abc123/approve' )
			.reply( 500, { code: 'internal_error', message: 'Something went wrong' } );
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );

		render( <StaticSiteImport /> );

		expect( await screen.findByText( 'Your site is ready' ) ).toBeVisible();
		expect( screen.queryByText( 'Your move hasn’t started yet' ) ).not.toBeInTheDocument();
	} );

	test( 'stops at a refused site instead of offering to read it again', async () => {
		mockApi()
			.get( '/wpcom/v2/static-site-import-session/abc123' )
			.query( true )
			.reply(
				200,
				session( 'failed', { receipt: { success: false, code: 'static_site_capture_blocked' } } )
			);

		render( <StaticSiteImport /> );

		expect( await screen.findByText( 'We can’t import this site' ) ).toBeVisible();
	} );
} );

describe( 'StaticSiteImportNotice site state', () => {
	const finished = { status: 'finished' as const };

	test.each( [
		[
			'says a Coming Soon Atomic site is private and logs the owner in on the way',
			{ is_coming_soon: true, is_wpcom_atomic: true },
			'It stays private until you launch it.',
			'https://busybears.wpcomstaging.com/wp-login.php?redirect_to=%2F',
		],
		[
			'says a private site is private',
			{ is_private: true },
			'It stays private until you launch it.',
			'https://busybears.wordpress.com',
		],
		[
			'says a launched site is live and links it directly',
			{ is_coming_soon: false },
			'Its visitors see your old site until you connect your domain.',
			'https://busybears.wordpress.com',
		],
	] )( '%s', ( _, props, copy, href ) => {
		const target = { ...site, ...props } as unknown as Site;

		render( <StaticSiteImportNotice site={ target } siteImport={ finished } /> );

		expect( screen.getByText( copy, { exact: false } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /View site/ } ) ).toHaveAttribute( 'href', href );
	} );
} );

describe( 'StaticSiteImportNotice help with the move', () => {
	test( 'hands the move to our migrations team when the moved site isn’t right', async () => {
		const ticket = mockApi()
			.post( '/wpcom/v2/help/migration-ticket/new', {
				blog_url: 'busybears.wordpress.com',
				from_url: 'busybearscleaning.com',
				locale: 'en',
				context: 'site_is_not_wordpress',
				import_session_id: 'abc123',
			} )
			.reply( 200, { success: true } );
		const { recordTracksEvent } = render(
			<StaticSiteImportNotice site={ site } siteImport={ { status: 'finished' } } />
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Something not right? Let our team fix it' } )
		);
		expect( await screen.findByText( /Our team has your move/ ) ).toBeVisible();
		expect( ticket.isDone() ).toBe( true );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_static_site_import_ready_notice_click',
			{ site_id: 42, source_platform: 'wix', action: 'request_handoff' }
		);
	} );

	test( 'stops offering help once wpcom refused the handoff', async () => {
		mockApi()
			.post( '/wpcom/v2/help/migration-ticket/new' )
			.reply( 429, { code: 'too_many_requests', message: 'Server message' } );
		render( <StaticSiteImportNotice site={ site } siteImport={ { status: 'finished' } } /> );

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Something not right? Let our team fix it' } )
		);

		expect(
			await screen.findByText( /You’ve already sent us several migration requests today/ )
		).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Something not right? Let our team fix it' } )
		).not.toBeInTheDocument();
	} );

	test( 'shows the note wpcom wrote about what the move found', () => {
		const finished = {
			status: 'finished' as const,
			session: session( 'finished', {
				review_note: 'We found a store on busybearscleaning.com.',
			} ) as StaticSiteImportSession,
		};
		render( <StaticSiteImportNotice site={ site } siteImport={ finished } /> );

		expect( screen.getByText( 'We found a store on busybearscleaning.com.' ) ).toBeVisible();
	} );

	test( 'leaves a failed move to the failure card', () => {
		const { container } = render(
			<StaticSiteImportNotice site={ site } siteImport={ { status: 'failed' } } />
		);

		expect( container ).toBeEmptyDOMElement();
	} );
} );

describe( 'StaticSiteImportFailed', () => {
	beforeEach( () => nock.cleanAll() );
	afterEach( () => nock.cleanAll() );

	test( 'says nothing is lost and names the old site', async () => {
		const purchases = mockApi().get( '/rest/v1.2/upgrades' ).query( true ).reply( 200, [] );
		render( <StaticSiteImportFailed site={ site } /> );
		await waitFor( () => expect( purchases.isDone() ).toBe( true ) );

		expect( screen.getByRole( 'heading', { name: 'Your move stopped' } ) ).toBeVisible();
		expect(
			screen.getByText( 'Nothing is lost, and busybearscleaning.com is still online.' )
		).toBeVisible();
	} );

	test( 'sends Get a refund to cancelling the site’s plan', async () => {
		mockApi()
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [
				{ ID: 777, is_plan: false, product_slug: 'domain_map' },
				{ ID: 991, is_plan: true, product_slug: 'personal-bundle-monthly' },
			] );
		// Its own site, so an earlier test's cached purchases don't answer for it.
		const paidSite = { ...site, ID: 77, slug: 'paid.wordpress.com' } as unknown as Site;
		render( <StaticSiteImportFailed site={ paidSite } /> );

		await waitFor( () =>
			expect( screen.getByRole( 'link', { name: 'Get a refund' } ) ).toHaveAttribute(
				'href',
				expect.stringContaining( '/me/purchases/paid.wordpress.com/991/cancel' )
			)
		);
	} );

	test.each( [
		[
			'tells the customer our team will reach out when wpcom refused the handoff',
			'migration_request_not_submitted',
			'We couldn’t submit your migration request automatically. Our team has been notified and will reach out by email.',
			false,
		],
		[
			'tells the customer they reached today’s limit',
			'too_many_requests',
			'You’ve already sent us several migration requests today. Our team will follow up by email on the ones we’ve received. If you need to add details, just reply to that email.',
			false,
		],
		[
			'asks the customer to try again when our team couldn’t be reached',
			'internal_error',
			'We couldn’t reach our team. Please try again.',
			true,
		],
	] )( '%s', async ( _, code, message, canRetry ) => {
		mockApi().get( '/rest/v1.2/upgrades' ).query( true ).reply( 200, [] );
		mockApi()
			.post( '/wpcom/v2/help/migration-ticket/new' )
			.reply( 422, { code, message: 'Server message', data: { status: 422 } } );
		render( <StaticSiteImportFailed site={ site } /> );

		await userEvent.click( screen.getByRole( 'button', { name: 'Let our team move it' } ) );

		expect( await screen.findByText( message ) ).toBeVisible();
		// A refused handoff would only be refused again, so it isn't offered.
		expect( screen.queryAllByRole( 'button', { name: 'Let our team move it' } ) ).toHaveLength(
			canRetry ? 1 : 0
		);
	} );

	test( 'offers no refund when the site has no plan to refund', async () => {
		const purchases = mockApi().get( '/rest/v1.2/upgrades' ).query( true ).reply( 200, [] );
		render( <StaticSiteImportFailed site={ site } /> );
		await waitFor( () => expect( purchases.isDone() ).toBe( true ) );

		expect( screen.queryByRole( 'link', { name: 'Get a refund' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Let our team move it' } ) ).toBeVisible();
	} );
} );
