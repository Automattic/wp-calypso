/**
 * @vitest-environment jsdom
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { StaticSiteImportProgress } from '..';
import { render } from '../../../../../test-utils';
import type { StaticSiteImportSearch } from '../../../types';
import type { StaticSiteImportSession } from '@automattic/api-core';
import type { StaticSiteImport as StaticSiteImportState } from '@automattic/api-queries';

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

describe( 'StaticSiteImportProgress', () => {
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

	test.each( [
		[ true, 'We’re copying busybearscleaning.com into a private preview on WordPress.com.' ],
		[ false, 'We’re copying busybearscleaning.com onto your WordPress.com site.' ],
	] )( 'says where the copy goes (preview: %s)', ( isPreview, description ) => {
		const siteImport = {
			status: 'moving',
			session: session( 'capture_queued' ) as StaticSiteImportSession,
		} as StaticSiteImportState;
		render( <StaticSiteImportProgress siteImport={ siteImport } isPreview={ isPreview } /> );

		expect(
			screen.getByText( `${ description } Your current site stays live and unchanged.` )
		).toBeVisible();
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
} );
