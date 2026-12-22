/**
 * @vitest-environment jsdom
 */
import { siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { LocaleProvider } from '@automattic/i18n-utils';
import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMediaQuery } from '@wordpress/compose';
import { useState } from 'react';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { getStarterPrompt } from 'calypso/site-starters/components/starter-prompt';
import { SiteStartersContext } from 'calypso/site-starters/context';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SiteStarterDetails } from '../index';
// Loaded lazily when the full preview opens; importing it here keeps its first load out of the
// `findByRole` timeouts.
import 'calypso/site-starters/components/starter-preview-modal';
import type { SiteStarter, SiteStarterQuestion, SiteStartersResponse } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/calypso-config' ) >();
	return { ...actual, isEnabled: vi.fn( actual.isEnabled ) };
} );
vi.mock( '@wordpress/compose', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/compose' ) >() ),
	useMediaQuery: vi.fn( () => false ),
} ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/page-view-tracker', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( {
	default: ( { title, meta }: { title: string; meta: { content: string }[] } ) => (
		<div data-testid="document-head" data-title={ title } data-meta={ JSON.stringify( meta ) } />
	),
} ) );

const starter: SiteStarter = {
	id: 1,
	slug: 'neighbourhood-bakery',
	title: 'Neighbourhood bakery',
	excerpt: 'A warm homepage with menu, opening hours and online orders.',
	content: '<p>Everything a <strong>bakery</strong> needs.</p>',
	preview_url: 'https://neighbourhood-bakery-preview.wordpress.com',
	images: [
		{
			id: 456,
			url: 'https://example.files.wordpress.com/2026/12/cover.png',
			alt: 'Bakery homepage',
			width: 1600,
			height: 1000,
		},
		{
			id: 457,
			url: 'https://example.files.wordpress.com/2026/12/menu.png',
			alt: 'Menu section',
			width: 1600,
			height: 2400,
		},
	],
	categories: [
		{ slug: 'food-drink', name: 'Food and drink' },
		{ slug: 'local-business', name: 'Local business' },
	],
	questions: [],
	link: 'https://wordpress.com/starters/neighbourhood-bakery',
	modified: '2026-12-14T10:00:00+00:00',
	locale: 'en',
};

const nameQuestion: SiteStarterQuestion = {
	id: 'business_name',
	type: 'text',
	label: 'What’s your bakery called?',
	help: '',
	placeholder: '',
	required: true,
};

const summary = ( slug: string, title: string ) => ( {
	id: slug.length,
	slug,
	title,
	excerpt: '',
	image: null,
	categories: [ 'food-drink' ],
	modified: '2026-12-14T10:00:00+00:00',
} );

const related: SiteStartersResponse = {
	starters: [
		summary( 'neighbourhood-bakery', 'Neighbourhood bakery' ),
		summary( 'coffee-shop', 'Coffee shop' ),
		summary( 'pizzeria', 'Pizzeria' ),
	],
	categories: [],
	total: 3,
	locale: 'en',
};

function renderDetails( {
	locale = 'en',
	data = starter,
	relatedData = related,
	isLoggedIn = false,
	screenshot,
}: {
	locale?: string;
	data?: SiteStarter;
	relatedData?: SiteStartersResponse | null;
	isLoggedIn?: boolean;
	screenshot?: number;
} = {} ) {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, queryFn: () => Promise.reject( new Error() ) } },
	} );
	queryClient.setQueryData( siteStarterQuery( locale, data.slug ).queryKey, data );
	if ( relatedData ) {
		queryClient.setQueryData(
			siteStartersQuery( locale, data.categories[ 0 ]?.slug ).queryKey,
			relatedData
		);
	}

	return renderWithProvider(
		<LocaleProvider localeSlug={ locale }>
			<SiteStartersContext.Provider value={ { locale, slug: data.slug, screenshot } }>
				<SiteStarterDetails />
			</SiteStartersContext.Provider>
		</LocaleProvider>,
		{ queryClient, initialState: isLoggedIn ? { currentUser: { id: 1 } } : undefined }
	);
}

const themed: SiteStarter = {
	...starter,
	theme: {
		slug: 'assembler',
		name: 'Assembler',
		link: 'https://wordpress.com/theme/assembler',
	},
};

function getMeta() {
	return JSON.parse( screen.getByTestId( 'document-head' ).dataset.meta ?? '[]' );
}

describe( 'SiteStarterDetails', () => {
	beforeEach( () => {
		vi.mocked( useMediaQuery ).mockReturnValue( false );
		vi.mocked( recordTracksEvent ).mockClear();
	} );

	it( 'shows the title, excerpt and description', () => {
		renderDetails();

		expect(
			screen.getByRole( 'heading', { level: 1, name: 'Neighbourhood bakery' } )
		).toBeVisible();
		expect(
			screen.getByText( 'A warm homepage with menu, opening hours and online orders.' )
		).toBeVisible();
		expect( screen.getByText( 'bakery', { selector: 'strong' } ) ).toBeVisible();
	} );

	it( 'copies the same brief the app links use and keeps the prompt collapsed', async () => {
		const user = userEvent.setup();
		const write = vi.spyOn( navigator.clipboard, 'writeText' ).mockResolvedValue( undefined );
		renderDetails();

		expect( screen.queryByRole( 'link', { name: /Continue in/ } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Copy prompt' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'View prompt' } ) ).not.toBeInTheDocument();
		expect( write ).not.toHaveBeenCalled();
		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		const dialog = screen.getByRole( 'dialog', { name: 'Build with AI' } );
		const chatgpt = within( dialog ).getByRole( 'link', { name: /Continue in ChatGPT/ } );
		const claude = within( dialog ).getByRole( 'link', { name: /Continue in Claude/ } );
		const url = new URL( chatgpt.getAttribute( 'href' ) ?? '' );
		const prompt = url.searchParams.get( 'q' );
		expect( url.origin ).toBe( 'https://chatgpt.com' );
		expect( prompt ).toBe( getStarterPrompt( { slug: 'neighbourhood-bakery' } ) );
		const claudeUrl = new URL( claude.getAttribute( 'href' ) ?? '' );
		expect( claudeUrl.origin + claudeUrl.pathname ).toBe( 'https://claude.ai/new' );
		expect( claudeUrl.searchParams.get( 'q' ) ).toBe( prompt );

		const view = within( dialog ).getByRole( 'button', { name: 'View prompt', expanded: false } );
		expect( claude ).toAppearBefore( view );
		expect( within( dialog ).queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		expect( within( dialog ).getByRole( 'status' ) ).toHaveTextContent(
			'Prompt copied to your clipboard'
		);
		expect( write ).toHaveBeenCalledExactlyOnceWith( prompt );

		claude.addEventListener( 'click', ( event ) => event.preventDefault() );
		await user.click( claude );
		expect( write ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_prompt_open', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
			tool: 'claude',
		} );

		write.mockRestore();
	} );

	it( 'lets visitors read, copy again, and hide the prompt without leaving the app chooser', async () => {
		const user = userEvent.setup();
		const write = vi.spyOn( navigator.clipboard, 'writeText' ).mockResolvedValue( undefined );
		renderDetails();

		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		const dialog = within( screen.getByRole( 'dialog', { name: 'Build with AI' } ) );
		const copy = dialog.getByRole( 'button', { name: 'Copy prompt' } );
		expect( copy ).toBeVisible();
		expect( copy ).not.toHaveTextContent( /\S/ );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_prompt_copy', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
			trigger: 'auto',
		} );
		await user.click( copy );
		expect( write ).toHaveBeenCalledTimes( 2 );
		expect( dialog.getByRole( 'status' ) ).toHaveTextContent( 'Prompt copied again' );
		expect( recordTracksEvent ).toHaveBeenLastCalledWith(
			'calypso_site_starters_prompt_copy',
			expect.objectContaining( { trigger: 'button' } )
		);
		expect( dialog.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		await user.click( dialog.getByRole( 'button', { name: 'View prompt' } ) );
		const prompt = dialog.getByRole( 'textbox', { name: 'Starter prompt' } );
		expect( prompt ).toHaveAttribute( 'dir', 'auto' );
		expect( prompt ).toHaveAttribute( 'readonly' );
		expect( prompt ).toHaveValue( write.mock.calls[ 0 ][ 0 ] );
		expect( write ).toHaveBeenCalledTimes( 2 );
		expect( copy ).toBeVisible();
		await user.click( copy );
		expect( write ).toHaveBeenCalledTimes( 3 );
		expect( write ).toHaveBeenLastCalledWith( write.mock.calls[ 0 ][ 0 ] );
		await user.click( dialog.getByRole( 'button', { name: 'Hide prompt', expanded: true } ) );
		expect( prompt ).not.toBeVisible();
		expect( dialog.getByRole( 'link', { name: /Continue in Claude/ } ) ).toBeVisible();
		write.mockRestore();
	} );

	it( 'keeps the apps available and offers manual copying when the clipboard is blocked', async () => {
		const user = userEvent.setup();
		const write = vi
			.spyOn( navigator.clipboard, 'writeText' )
			.mockRejectedValueOnce( new Error() )
			.mockResolvedValue( undefined );
		renderDetails();
		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		const dialog = within( screen.getByRole( 'dialog', { name: 'Build with AI' } ) );
		expect( dialog.getByRole( 'status' ) ).toHaveTextContent( 'Couldn’t copy the prompt' );
		expect( dialog.getAllByRole( 'link', { name: /Continue in/ } ) ).toHaveLength( 2 );
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_site_starters_prompt_copy',
			expect.anything()
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_prompt_copy_failed', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
			trigger: 'auto',
		} );
		await user.click( dialog.getByRole( 'button', { name: 'View prompt' } ) );
		const prompt = dialog.getByRole( 'textbox', { name: 'Starter prompt' } );
		expect( prompt ).toHaveValue( write.mock.calls[ 0 ][ 0 ] );
		expect( prompt ).toHaveFocus();
		expect( prompt ).toHaveProperty( 'selectionStart', 0 );
		expect( prompt ).toHaveProperty( 'selectionEnd', write.mock.calls[ 0 ][ 0 ].length );
		await user.click( dialog.getByRole( 'button', { name: 'Copy prompt' } ) );
		expect( dialog.getByText( 'Prompt copied to your clipboard' ) ).toBeVisible();
		write.mockRestore();
	} );

	it( 'records which copy the clipboard refused', async () => {
		const user = userEvent.setup();
		const write = vi.spyOn( navigator.clipboard, 'writeText' ).mockRejectedValue( new Error() );
		renderDetails();
		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		const dialog = within( screen.getByRole( 'dialog', { name: 'Build with AI' } ) );
		await user.click( dialog.getByRole( 'button', { name: 'Copy prompt' } ) );

		const failures = vi
			.mocked( recordTracksEvent )
			.mock.calls.filter( ( [ name ] ) => name === 'calypso_site_starters_prompt_copy_failed' )
			.map( ( [ , properties ] ) => properties?.trigger );
		expect( failures ).toEqual( [ 'auto', 'button' ] );
		write.mockRestore();
	} );

	it( 'ignores an earlier copy result after closing and reopening', async () => {
		const user = userEvent.setup();
		let finishCopy: () => void;
		const pending = new Promise< void >( ( resolve ) => {
			finishCopy = resolve;
		} );
		const write = vi
			.spyOn( navigator.clipboard, 'writeText' )
			.mockReturnValueOnce( pending )
			.mockRejectedValueOnce( new Error() );
		renderDetails();
		const build = screen.getByRole( 'button', { name: 'Build with AI' } );
		await user.click( build );
		expect( screen.getByText( 'Copying prompt…' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Close' } ) );
		await user.click( build );
		expect( screen.getByText( 'Couldn’t copy the prompt' ) ).toBeVisible();
		await act( async () => {
			finishCopy();
			await pending;
		} );
		expect( screen.getByText( 'Couldn’t copy the prompt' ) ).toBeVisible();
		expect( write ).toHaveBeenCalledTimes( 2 );
		write.mockRestore();
	} );

	it.each( [
		[ 'ChatGPT', 'https://chatgpt.com/' ],
		[ 'Claude', 'https://claude.ai/new' ],
	] )( 'opens a new %s chat with the starter prompt', async ( name, chatUrl ) => {
		const user = userEvent.setup();
		const unknown = {
			...nameQuestion,
			id: 'style',
			type: 'select',
			label: 'Pick a style',
		} as unknown as SiteStarterQuestion;
		const blank = { ...nameQuestion, id: 'blank', label: '' };
		const town = { ...nameQuestion, id: 'town', label: 'Town & opening hours' };
		renderDetails( { data: { ...starter, questions: [ nameQuestion, unknown, blank, town ] } } );

		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );

		const link = screen.getByRole( 'link', { name: new RegExp( `Continue in ${ name }` ) } );
		const href = link.getAttribute( 'href' ) ?? '';
		expect( href.startsWith( `${ chatUrl }?q=` ) ).toBe( true );
		expect( new URL( href ).searchParams.get( 'q' ) ).toBe(
			getStarterPrompt( { slug: 'neighbourhood-bakery' } )
		);
	} );

	it( 'uses the same app chooser and automatic copy in full preview', async () => {
		const user = userEvent.setup();
		const write = vi.spyOn( navigator.clipboard, 'writeText' ).mockResolvedValue( undefined );
		renderDetails();
		await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const preview = await screen.findByRole( 'dialog', {
			name: 'Full preview of Neighbourhood bakery',
		} );
		await user.click( within( preview ).getByRole( 'button', { name: 'Build with AI' } ) );
		const dialog = screen.getByRole( 'dialog', { name: 'Build with AI' } );
		expect( write ).toHaveBeenCalledExactlyOnceWith(
			expect.stringContaining( 'copy the neighbourhood-bakery starter site' )
		);
		expect(
			within( dialog ).getByRole( 'button', { name: 'View prompt', expanded: false } )
		).toBeVisible();
		expect( within( dialog ).getByRole( 'link', { name: /Connect any AI/ } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/support/mcp/'
		);
		await user.click( within( dialog ).getByRole( 'button', { name: 'Close' } ) );
		expect( preview ).toBeVisible();
		write.mockRestore();
	} );

	it( 'shows a single live site in the details and keeps it loaded after full preview', async () => {
		const user = userEvent.setup();
		renderDetails();
		const title = 'Preview of Neighbourhood bakery';
		const frame = screen.getByTitle( title );
		const url = new URL( frame.getAttribute( 'src' ) ?? '' );
		expect( url.origin ).toBe( new URL( starter.preview_url ).origin );
		expect( url.searchParams.get( 'iframe' ) ).toBe( 'true' );
		expect( url.searchParams.get( 'hide_claim' ) ).toBe( 'true' );
		expect( frame ).toHaveAttribute( 'tabindex', '-1' );
		expect( frame.getAttribute( 'sandbox' ) ).toContain( 'allow-scripts' );
		expect( frame.getAttribute( 'sandbox' ) ).not.toContain( 'allow-forms' );
		expect( screen.queryByRole( 'img', { name: 'Menu section' } ) ).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const dialog = within( await screen.findByRole( 'dialog' ) );
		url.searchParams.delete( 'calypso_token' );
		expect( dialog.getByTitle( title ) ).toHaveAttribute( 'src', url.href );
		expect( dialog.getByTitle( title ) ).toHaveAttribute(
			'sandbox',
			frame.getAttribute( 'sandbox' )
		);
		expect( dialog.queryByRole( 'link', { name: 'Open in a new tab' } ) ).not.toBeInTheDocument();
		await user.click( dialog.getByRole( 'button', { name: 'Back to Neighbourhood bakery' } ) );
		expect( screen.getByTitle( title ) ).toBe( frame );
	} );

	it( 'reveals more of the site without resizing the viewport or reloading it', async () => {
		const user = userEvent.setup();
		renderDetails();
		const frame = screen.getByTitle< HTMLIFrameElement >( 'Preview of Neighbourhood bakery' );
		const url = new URL( frame.src );
		const token = url.searchParams.get( 'calypso_token' );
		expect( token ).toBeTruthy();
		const send = vi.spyOn( frame.contentWindow!, 'postMessage' );
		const preview = screen.getByRole( 'button', { name: 'Full preview' } );
		const height = frame.style.height;

		await user.hover( preview );
		expect( send ).not.toHaveBeenCalled();
		fireEvent.load( frame );
		expect( send ).toHaveBeenLastCalledWith(
			{
				channel: `preview-${ token }`,
				type: 'inline-css',
				inline_css: expect.stringContaining( '-100vh' ),
			},
			url.origin
		);
		expect( frame.style.height ).toBe( height );
		expect( frame.src ).toBe( url.href );

		await user.unhover( preview );
		expect( send ).toHaveBeenLastCalledWith(
			expect.objectContaining( { inline_css: expect.not.stringContaining( '-100vh' ) } ),
			url.origin
		);
		await user.click( screen.getByRole( 'button', { name: 'Mobile preview' } ) );
		expect( send ).toHaveBeenLastCalledWith(
			expect.objectContaining( { inline_css: '' } ),
			url.origin
		);
	} );

	it( 'switches devices in place and keeps the selection across full preview', async () => {
		const user = userEvent.setup();
		renderDetails();
		const title = 'Preview of Neighbourhood bakery';
		const frame = screen.getByTitle( title );
		const controls = within( screen.getByRole( 'group', { name: 'Preview device' } ) );
		const desktop = controls.getByRole( 'button', { name: 'Desktop preview' } );
		const mobile = controls.getByRole( 'button', { name: 'Mobile preview' } );
		expect( controls.getAllByRole( 'button' ) ).toEqual( [ desktop, mobile ] );
		expect( desktop ).toHaveAttribute( 'aria-pressed', 'true' );
		await user.click( mobile );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( screen.getByTitle( title ) ).toBe( frame );
		expect( mobile ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( desktop ).toHaveAttribute( 'aria-pressed', 'false' );
		expect( frame.parentElement ).toHaveClass( 'is-phone' );

		await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const dialog = within( await screen.findByRole( 'dialog' ) );
		expect( dialog.getByRole( 'button', { name: 'Mobile preview', pressed: true } ) ).toBeVisible();
		await user.click( dialog.getByRole( 'button', { name: 'Desktop preview' } ) );
		await user.click( dialog.getByRole( 'button', { name: 'Back to Neighbourhood bakery' } ) );

		expect( desktop ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( mobile ).toHaveAttribute( 'aria-pressed', 'false' );
		expect( screen.getByTitle( title ) ).toBe( frame );
		expect( frame.parentElement ).not.toHaveClass( 'is-phone' );
	} );

	it( 'switches device views on the same full preview without replacing the site', async () => {
		const user = userEvent.setup();
		renderDetails();
		await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const dialog = within( await screen.findByRole( 'dialog' ) );
		const desktop = dialog.getByRole( 'button', { name: 'Desktop preview' } );
		const mobile = dialog.getByRole( 'button', { name: 'Mobile preview' } );
		const frame = dialog.getByTitle( 'Preview of Neighbourhood bakery' );
		expect(
			within( dialog.getByRole( 'group', { name: 'Preview device' } ) ).getAllByRole( 'button' )
		).toEqual( [ desktop, mobile ] );
		expect( desktop ).toHaveAttribute( 'aria-pressed', 'true' );
		await user.click( mobile );
		expect( mobile ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( desktop ).toHaveAttribute( 'aria-pressed', 'false' );
		expect( frame.parentElement ).toHaveAttribute( 'data-device', 'mobile' );
		await user.click( desktop );
		expect( frame.parentElement ).toHaveAttribute( 'data-device', 'desktop' );
		expect( dialog.getByTitle( 'Preview of Neighbourhood bakery' ) ).toBe( frame );
	} );

	it( 'starts in mobile view on a phone and scales the desktop layout to fit', async () => {
		vi.stubGlobal( 'innerWidth', 384 );
		vi.mocked( useMediaQuery ).mockReturnValue( true );
		try {
			const user = userEvent.setup();
			renderDetails();
			expect(
				screen.getByRole( 'button', { name: 'Mobile preview', pressed: true } )
			).toBeVisible();
			await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
			const dialog = within( await screen.findByRole( 'dialog' ) );
			expect(
				dialog.getByRole( 'button', { name: 'Mobile preview', pressed: true } )
			).toBeVisible();
			await user.click( dialog.getByRole( 'button', { name: 'Desktop preview' } ) );
			const frame = dialog.getByTitle( 'Preview of Neighbourhood bakery' );
			expect( frame ).toHaveStyle( { width: '1024px', transform: 'scale(0.375)' } );
		} finally {
			vi.unstubAllGlobals();
		}
	} );

	it( 'opens the full preview without the admin bar, banners or plan badge, and closes it', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: 'Full preview' } ) );

		const dialog = await screen.findByRole( 'dialog', {
			name: 'Full preview of Neighbourhood bakery',
		} );
		const src = new URL(
			within( dialog ).getByTitle( 'Preview of Neighbourhood bakery' ).getAttribute( 'src' ) ?? ''
		);
		expect( src.origin ).toBe( 'https://neighbourhood-bakery-preview.wordpress.com' );
		[ 'iframe', 'preview', 'hide_banners', 'theme_preview', 'hide_claim' ].forEach( ( flag ) =>
			expect( src.searchParams.get( flag ) ).toBe( 'true' )
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_preview_click', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
		} );

		await userEvent.click(
			within( dialog ).getByRole( 'button', { name: 'Back to Neighbourhood bakery' } )
		);

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	it( 'offers a store in a new tab once the visitor browses it in full preview', async () => {
		const user = userEvent.setup();
		const open = vi.spyOn( window, 'open' ).mockReturnValue( null );
		const store: SiteStarter = {
			...starter,
			slug: 'perfume-shop',
			title: 'Perfume shop',
			preview_url: 'https://perfume-shop-preview.wordpress.com/?share=abc',
			categories: [ { slug: 'store', name: 'Online store' } ],
		};
		renderDetails( { data: store, relatedData: null } );

		await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const dialog = within( await screen.findByRole( 'dialog' ) );
		const frame = dialog.getByTitle( 'Preview of Perfume shop' );
		fireEvent.load( frame );
		expect( dialog.queryByText( /The cart isn’t available/ ) ).not.toBeInTheDocument();

		fireEvent.load( frame );
		expect( dialog.getByText( /The cart isn’t available in this preview yet/ ) ).toBeVisible();
		await user.click( dialog.getByRole( 'button', { name: 'Open in a new tab' } ) );
		expect( open ).toHaveBeenCalledWith( store.preview_url, '_blank', 'noopener,noreferrer' );

		await user.click( dialog.getByRole( 'button', { name: 'Close' } ) );
		expect( dialog.queryByText( /The cart isn’t available/ ) ).not.toBeInTheDocument();
		fireEvent.load( frame );
		expect( dialog.queryByText( /The cart isn’t available/ ) ).not.toBeInTheDocument();
		open.mockRestore();
	} );

	it( 'keeps other starters in the full preview as they browse', async () => {
		const user = userEvent.setup();
		renderDetails();

		await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const dialog = within( await screen.findByRole( 'dialog' ) );
		const frame = dialog.getByTitle( 'Preview of Neighbourhood bakery' );
		fireEvent.load( frame );
		fireEvent.load( frame );
		expect( dialog.queryByText( /The cart isn’t available/ ) ).not.toBeInTheDocument();
		expect( dialog.queryByRole( 'button', { name: 'Open in a new tab' } ) ).not.toBeInTheDocument();
	} );

	it( 'closes the full preview with the browser’s Back button and stays on the starter', async () => {
		const routerListener = vi.fn();
		window.addEventListener( 'popstate', routerListener );
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		await screen.findByRole( 'dialog', { name: 'Full preview of Neighbourhood bakery' } );

		act( () => window.history.back() );

		await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
		expect( screen.getByRole( 'heading', { name: 'Neighbourhood bakery' } ) ).toBeVisible();
		expect( routerListener ).not.toHaveBeenCalled();
		window.removeEventListener( 'popstate', routerListener );
	} );

	it( 'leaves the full preview’s history entry when the dialog closes', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const dialog = await screen.findByRole( 'dialog' );
		const entry = window.history.state?.siteStarterFullPreview;
		expect( entry ).toEqual( expect.any( String ) );

		await userEvent.click(
			within( dialog ).getByRole( 'button', { name: 'Back to Neighbourhood bakery' } )
		);

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		await waitFor( () => expect( window.history.state?.siteStarterFullPreview ).not.toBe( entry ) );
	} );

	it( 'shows thumbs under the live preview that swap in each screenshot', async () => {
		renderDetails();
		const thumbs = screen.getByRole( 'group', { name: 'Screenshots' } );
		const live = within( thumbs ).getByRole( 'button', { name: 'Bakery homepage' } );
		expect( live ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( screen.queryByRole( 'img', { name: 'Menu section' } ) ).not.toBeInTheDocument();

		await userEvent.click( within( thumbs ).getByRole( 'button', { name: 'Menu section' } ) );
		expect( screen.getByRole( 'img', { name: 'Menu section' } ) ).toBeVisible();
		expect( new URL( window.location.href ).searchParams.get( 'screenshot' ) ).toBe( '2' );
		// The live preview stays loaded underneath.
		expect( screen.getByTitle( 'Preview of Neighbourhood bakery' ) ).toBeInTheDocument();

		await userEvent.click( live );
		expect( screen.queryByRole( 'img', { name: 'Menu section' } ) ).not.toBeInTheDocument();
		expect( new URL( window.location.href ).searchParams.has( 'screenshot' ) ).toBe( false );
	} );

	it( 'opens on the screenshot a card was showing', () => {
		renderDetails( { screenshot: 2 } );
		expect( screen.getByRole( 'img', { name: 'Menu section' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Menu section' } ) ).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	} );

	it( 'shows screenshots instead of a preview without a preview URL, cover first', async () => {
		renderDetails( { data: { ...starter, preview_url: '' } } );
		expect( screen.queryByTitle( 'Preview of Neighbourhood bakery' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'group', { name: 'Preview device' } ) ).not.toBeInTheDocument();

		expect( screen.queryByRole( 'button', { name: 'Full preview' } ) ).not.toBeInTheDocument();

		const frame = screen.getByRole( 'region', { name: 'Screenshot' } );
		expect( within( frame ).getByRole( 'img' ) ).toHaveAttribute( 'alt', 'Bakery homepage' );

		const menuThumbnail = screen.getByRole( 'button', { name: 'Menu section' } );
		await userEvent.click( menuThumbnail );

		expect( menuThumbnail ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( within( frame ).getByRole( 'img' ) ).toHaveAttribute(
			'src',
			'https://example.files.wordpress.com/2026/12/menu.png?w=1200'
		);
	} );

	it( 'asks for a name and description above both buttons on a phone, leaving the starter’s questions to the AI', () => {
		vi.mocked( useMediaQuery ).mockReturnValue( true );
		renderDetails( { data: { ...starter, questions: [ nameQuestion ] } } );

		const question = screen.getByRole( 'textbox', { name: 'Site name' } );
		expect( question ).toBeVisible();
		expect( question ).toAppearBefore(
			screen.getByRole( 'textbox', { name: 'Site description' } )
		);
		expect( screen.queryByRole( 'textbox', { name: nameQuestion.label } ) ).not.toBeInTheDocument();
		for ( const later of [
			screen.getByRole( 'button', { name: 'Build with AI' } ),
			screen.getByRole( 'link', { name: 'Start with this design' } ),
		] ) {
			expect( question ).toAppearBefore( later );
		}
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	it( 'keeps the answers through full preview when the window narrows', async () => {
		const user = userEvent.setup();
		renderDetails();
		await user.type( screen.getByRole( 'textbox', { name: 'Site name' } ), 'Crumbs' );
		await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
		const preview = within( await screen.findByRole( 'dialog' ) );

		vi.mocked( useMediaQuery ).mockReturnValue( true );
		await user.click( preview.getByRole( 'button', { name: 'Mobile preview' } ) );
		expect( screen.getByRole( 'dialog' ) ).toHaveAccessibleName(
			'Full preview of Neighbourhood bakery'
		);
		await user.click( preview.getByRole( 'button', { name: 'Back to Neighbourhood bakery' } ) );
		expect( screen.getByRole( 'textbox', { name: 'Site name' } ) ).toHaveValue( 'Crumbs' );
	} );

	describe( 'when starter builds are enabled', () => {
		beforeEach( () => {
			vi.mocked( isEnabled ).mockImplementation( ( flag ) => flag === 'site-spec/example-runs' );
		} );

		afterEach( () => {
			vi.mocked( isEnabled ).mockReset();
		} );

		const story: SiteStarterQuestion = {
			...nameQuestion,
			id: 'story',
			type: 'textarea',
			label: 'Your story',
			required: false,
		};

		it.each( [ 'desktop', 'mobile' ] )(
			'posts the starter with a name and description on %s, none of them required',
			async ( device ) => {
				const user = userEvent.setup();
				vi.mocked( useMediaQuery ).mockReturnValue( device === 'mobile' );
				renderDetails( { data: { ...starter, questions: [ nameQuestion, story ] } } );
				const start = screen.getByRole< HTMLButtonElement >( 'button', {
					name: 'Start with this design',
				} );
				const form = start.form!;
				const submit = vi.fn( ( event: Event ) => event.preventDefault() );
				form.addEventListener( 'submit', submit );

				const [ name, description, ...rest ] = screen.getAllByRole( 'textbox' );
				expect( rest ).toHaveLength( 0 );
				expect( name ).toHaveAccessibleName( 'Site name' );
				expect( name ).not.toBeRequired();
				expect( description ).toHaveAccessibleName( 'Site description' );
				expect( description.tagName ).toBe( 'TEXTAREA' );

				await user.type( name, 'Crumbs' );
				await user.type( description, 'A bakery{Enter}in town' );
				await user.click( start );

				expect( submit ).toHaveBeenCalledTimes( 1 );
				expect( form.method ).toBe( 'post' );
				expect( form ).toHaveAttribute(
					'action',
					'/setup/ai-site-builder-spec/site-spec?ref=starters'
				);
				expect( Object.fromEntries( new FormData( form ) ) ).toEqual( {
					starter: starter.slug,
					'answers[0][title]': 'Site name',
					'answers[0][answer]': 'Crumbs',
					'answers[1][title]': 'Site description',
					'answers[1][answer]': 'A bakery\nin town',
				} );
				expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_start_click', {
					slug: starter.slug,
					category: 'food-drink',
					locale: 'en',
					source: 'sidebar',
					question_count: 2,
					answered_count: 2,
				} );
			}
		);

		it( 'adds only the name and description to the AI prompt', async () => {
			renderDetails( { data: { ...starter, questions: [ nameQuestion, story ] } } );
			await userEvent.type( screen.getByRole( 'textbox', { name: 'Site name' } ), 'Crumbs' );
			await userEvent.type(
				screen.getByRole( 'textbox', { name: 'Site description' } ),
				'A bakery in town'
			);
			await userEvent.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
			const dialog = screen.getByRole( 'dialog', { name: 'Build with AI' } );
			const link = within( dialog ).getByRole( 'link', { name: /Continue in Claude/ } );
			const prompt = new URL( link.getAttribute( 'href' ) ?? '' ).searchParams.get( 'q' ) ?? '';
			expect( prompt ).toBe(
				getStarterPrompt( {
					slug: 'neighbourhood-bakery',
					name: 'Crumbs',
					description: 'A bakery in town',
				} )
			);
		} );

		it( 'asks for a name and description without starter questions and preserves the locale', () => {
			renderDetails( { locale: 'es' } );
			const name = screen.getByRole< HTMLInputElement >( 'textbox', { name: 'Site name' } );
			expect( name ).not.toBeRequired();
			const description = screen.getByRole( 'textbox', { name: 'Site description' } );
			expect( name ).toAppearBefore( description );
			expect( description ).not.toBeRequired();
			expect( name.form ).toHaveAttribute(
				'action',
				'/setup/ai-site-builder-spec/site-spec/es?ref=starters'
			);
		} );

		it( 'asks for the name and description only once from full preview', async () => {
			const user = userEvent.setup();
			const siteName = { ...nameQuestion, id: 'site_name', label: 'Name your site' };
			const siteDescription = {
				...nameQuestion,
				id: 'site_description',
				label: 'Site description',
				help: 'Tell us what you bake.',
			};
			renderDetails( {
				locale: 'es',
				isLoggedIn: true,
				data: { ...starter, questions: [ siteDescription, siteName ] },
			} );
			await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
			const preview = within( await screen.findByRole( 'dialog' ) );
			await user.click( preview.getByRole( 'button', { name: 'Start with this design' } ) );

			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			expect( screen.getAllByRole( 'textbox' ) ).toHaveLength( 2 );
			const name = screen.getByRole< HTMLInputElement >( 'textbox', { name: 'Name your site' } );
			const description = screen.getByRole( 'textbox', { name: 'Site description' } );
			expect( name ).toAppearBefore( description );
			expect( description ).toHaveAccessibleDescription( siteDescription.help );
			expect( description ).not.toBeRequired();
			expect( name.form ).toHaveAttribute(
				'action',
				'/setup/ai-site-builder-spec/site-spec?ref=starters'
			);
			expect( new FormData( name.form! ).get( 'answers[0][title]' ) ).toBe( 'Site name' );
		} );

		it( 'records a start from full preview once the visitor submits the fields it opened', async () => {
			const user = userEvent.setup();
			renderDetails();
			await user.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
			const preview = within( await screen.findByRole( 'dialog' ) );
			await user.click( preview.getByRole( 'button', { name: 'Start with this design' } ) );

			expect( recordTracksEvent ).not.toHaveBeenCalledWith(
				'calypso_site_starters_start_click',
				expect.anything()
			);
			const name = screen.getByRole< HTMLInputElement >( 'textbox', { name: 'Site name' } );
			name.form!.addEventListener( 'submit', ( event ) => event.preventDefault() );
			await user.type( name, 'Crumbs' );
			await user.click( screen.getByRole( 'button', { name: 'Start with this design' } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_site_starters_start_click',
				expect.objectContaining( {
					source: 'full_preview',
					question_count: 2,
					answered_count: 1,
				} )
			);
		} );
	} );

	describe( 'start clicks when starter builds are off', () => {
		const preventNavigation = ( event: MouseEvent ) => event.preventDefault();

		beforeEach( () => document.addEventListener( 'click', preventNavigation ) );
		afterEach( () => document.removeEventListener( 'click', preventNavigation ) );

		it( 'records a start from the sidebar with the answers so far', async () => {
			renderDetails();
			await userEvent.type( screen.getByRole( 'textbox', { name: 'Site name' } ), 'Crumbs' );
			await userEvent.click( screen.getByRole( 'link', { name: 'Start with this design' } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_start_click', {
				slug: 'neighbourhood-bakery',
				category: 'food-drink',
				locale: 'en',
				source: 'sidebar',
				question_count: 2,
				answered_count: 1,
			} );
		} );

		it( 'records a start from full preview', async () => {
			renderDetails();
			await userEvent.click( screen.getByRole( 'button', { name: 'Full preview' } ) );
			const preview = within( await screen.findByRole( 'dialog' ) );
			await userEvent.click( preview.getByRole( 'link', { name: 'Start with this design' } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_site_starters_start_click',
				expect.objectContaining( { source: 'full_preview', question_count: 2, answered_count: 0 } )
			);
		} );
	} );

	it( 'keeps answers out of the signup link but passes them to the AI prompt when starter builds are off', async () => {
		renderDetails( { data: { ...starter, questions: [ nameQuestion ] } } );

		expect( screen.getByRole( 'group', { name: 'Tell us about your site' } ) ).toBeVisible();
		await userEvent.type( screen.getByRole( 'textbox', { name: 'Site name' } ), 'Private' );

		const start = new URL(
			screen.getByRole( 'link', { name: 'Start with this design' } ).getAttribute( 'href' ) ?? ''
		);
		expect( start.searchParams.get( 'starter' ) ).toBe( 'neighbourhood-bakery' );
		expect( [ ...start.searchParams.keys() ] ).toEqual( [ 'starter' ] );
		await userEvent.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		const dialog = screen.getByRole( 'dialog', { name: 'Build with AI' } );
		const link = within( dialog ).getByRole( 'link', { name: /Continue in Claude/ } );
		expect( link.getAttribute( 'href' ) ).toMatch( /Private/ );
		await userEvent.click( within( dialog ).getByRole( 'button', { name: 'Close' } ) );
		expect( screen.getByRole( 'textbox', { name: 'Site name' } ) ).toHaveValue( 'Private' );
	} );

	it( 'asks for a name without a preview URL', () => {
		renderDetails( { data: { ...starter, preview_url: '' } } );

		expect( screen.getByRole( 'textbox', { name: 'Site name' } ) ).toBeVisible();
	} );

	it( 'clears the answers when another starter opens', async () => {
		const other: SiteStarter = {
			...starter,
			slug: 'coffee-shop',
			title: 'Coffee shop',
			questions: [ nameQuestion ],
		};
		const queryClient = new QueryClient( {
			defaultOptions: { queries: { retry: false, queryFn: () => Promise.reject( new Error() ) } },
		} );
		for ( const data of [ { ...starter, questions: [ nameQuestion ] }, other ] ) {
			queryClient.setQueryData( siteStarterQuery( 'en', data.slug ).queryKey, data );
			queryClient.setQueryData( siteStartersQuery( 'en', 'food-drink' ).queryKey, related );
		}

		function Switcher() {
			const [ slug, setSlug ] = useState( starter.slug );

			return (
				<LocaleProvider localeSlug="en">
					<button onClick={ () => setSlug( other.slug ) }>Switch</button>
					<SiteStartersContext.Provider value={ { locale: 'en', slug } }>
						<SiteStarterDetails />
					</SiteStartersContext.Provider>
				</LocaleProvider>
			);
		}

		renderWithProvider( <Switcher />, { queryClient } );

		await userEvent.type( screen.getByRole( 'textbox', { name: 'Site name' } ), 'Crumbs' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Switch' } ) );

		expect( screen.getByRole( 'heading', { level: 1, name: 'Coffee shop' } ) ).toBeVisible();
		expect( screen.getByRole( 'textbox', { name: 'Site name' } ) ).toHaveValue( '' );
	} );

	it( 'asks for a name and description when the starter has no questions', () => {
		renderDetails();

		const group = within( screen.getByRole( 'group', { name: 'Tell us about your site' } ) );
		expect( group.getAllByRole( 'textbox' ) ).toEqual( [
			group.getByRole( 'textbox', { name: 'Site name' } ),
			group.getByRole( 'textbox', { name: 'Site description' } ),
		] );
	} );

	it( 'goes straight to signup from Start with this design when there are no questions', () => {
		renderDetails( { data: { ...starter, questions: [] } } );

		expect( screen.getByRole( 'button', { name: 'Build with AI' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Start with this design' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/start/?starter=neighbourhood-bakery'
		);
	} );

	it( 'records a page view with the first category', () => {
		renderDetails();

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_page_view', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
		} );
	} );

	it( 'links each category to its page', () => {
		renderDetails();

		const categories = screen.getByRole( 'list', { name: 'Categories' } );
		expect( within( categories ).getByRole( 'link', { name: 'Local business' } ) ).toHaveAttribute(
			'href',
			'/starters/category/local-business'
		);
	} );

	it( 'links to the theme the starter is based on and records the click', async () => {
		renderDetails( { data: themed } );

		expect( screen.getByText( /Based on the/ ) ).toHaveTextContent(
			'Based on the Assembler theme'
		);
		const link = screen.getByRole( 'link', { name: 'Assembler' } );
		expect( link ).toHaveAttribute( 'href', 'https://wordpress.com/theme/assembler' );

		link.addEventListener( 'click', ( event ) => event.preventDefault() );
		await userEvent.click( link );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_theme_click', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
			theme: 'assembler',
		} );
	} );

	it( 'shows the theme above the calls to action and questions', () => {
		renderDetails( { data: { ...themed, questions: [ nameQuestion ] } } );

		const theme = screen.getByText( /Based on the/ );
		for ( const later of [
			screen.getByRole( 'link', { name: 'Start with this design' } ),
			screen.getByRole( 'group', { name: 'Tell us about your site' } ),
		] ) {
			expect( theme.compareDocumentPosition( later ) ).toBe( Node.DOCUMENT_POSITION_FOLLOWING );
		}
	} );

	it( 'adds the locale to the theme link', () => {
		renderDetails( { locale: 'es', data: themed } );

		expect( screen.getByRole( 'link', { name: 'Assembler' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/es/theme/assembler'
		);
	} );

	it( 'keeps the theme link unprefixed for logged-in users', () => {
		renderDetails( { locale: 'es', data: themed, isLoggedIn: true } );

		expect( screen.getByRole( 'link', { name: 'Assembler' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/theme/assembler'
		);
	} );

	it.each( [
		[ 'null', null ],
		[ 'missing', undefined ],
	] )( 'shows no theme when it is %s', ( _, theme ) => {
		renderDetails( { data: { ...starter, theme } } );

		expect( screen.queryByText( /Based on the/ ) ).not.toBeInTheDocument();
	} );

	it( 'shows the other starters in the first category', () => {
		renderDetails();

		const section = screen.getByRole( 'region', { name: 'More like this' } );
		expect( within( section ).getByRole( 'link', { name: /Coffee shop/ } ) ).toHaveAttribute(
			'href',
			'/starters/coffee-shop'
		);
		expect( within( section ).getByRole( 'link', { name: /Pizzeria/ } ) ).toBeVisible();
		expect(
			within( section ).queryByRole( 'link', { name: /Neighbourhood bakery/ } )
		).not.toBeInTheDocument();
	} );

	it( 'records a click on a related starter with its place in the list', async () => {
		renderDetails();
		const section = screen.getByRole( 'region', { name: 'More like this' } );
		const pizzeria = within( section ).getByRole( 'link', { name: /Pizzeria/ } );
		pizzeria.addEventListener( 'click', ( event ) => event.preventDefault() );

		await userEvent.click( pizzeria );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_starter_click', {
			slug: 'pizzeria',
			category: 'food-drink',
			locale: 'en',
			source: 'related',
			position: 2,
		} );
	} );

	it( 'hides the related starters when no other starter shares the category', () => {
		renderDetails( {
			relatedData: { ...related, starters: [ related.starters[ 0 ] ] },
		} );

		expect( screen.queryByRole( 'region', { name: /More/ } ) ).not.toBeInTheDocument();
	} );

	it( 'sets the title, the excerpt as description and the cover as Open Graph image', () => {
		renderDetails();

		expect( screen.getByTestId( 'document-head' ) ).toHaveAttribute(
			'data-title',
			'Neighbourhood bakery'
		);
		expect( getMeta() ).toEqual(
			expect.arrayContaining( [
				{
					name: 'description',
					content: 'A warm homepage with menu, opening hours and online orders.',
				},
				{
					property: 'og:image',
					content: 'https://example.files.wordpress.com/2026/12/cover.png?w=1200',
				},
			] )
		);
	} );

	it( 'adds the locale to its links', () => {
		renderDetails( { locale: 'es' } );

		expect( screen.getByRole( 'link', { name: 'Starters' } ) ).toHaveAttribute(
			'href',
			'/es/starters'
		);
	} );
} );
