/**
 * @vitest-environment jsdom
 */
import { siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { LocaleProvider } from '@automattic/i18n-utils';
import { QueryClient } from '@tanstack/react-query';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { SiteStartersContext } from 'calypso/site-starters/context';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SiteStarterDetails } from '../index';
import type { SiteStarter, SiteStarterQuestion, SiteStartersResponse } from '@automattic/api-core';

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
	user_prompt: 'Ask the owner for the bakery name.',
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
}: {
	locale?: string;
	data?: SiteStarter;
	relatedData?: SiteStartersResponse | null;
	isLoggedIn?: boolean;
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
			<SiteStartersContext.Provider value={ { locale, slug: data.slug } }>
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

	it( 'never shows the user prompt', () => {
		const { container } = renderDetails();

		expect( container ).not.toHaveTextContent( 'Ask the owner for the bakery name.' );
	} );

	it( 'opens the live preview in a dialog and records the click', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: /Live preview/ } ) );

		const dialog = await screen.findByRole( 'dialog', { name: 'Neighbourhood bakery' } );
		expect( within( dialog ).getByTitle( 'Preview of Neighbourhood bakery' ) ).toHaveAttribute(
			'src',
			'https://neighbourhood-bakery-preview.wordpress.com'
		);
		expect( within( dialog ).getByRole( 'link', { name: 'Open in a new tab' } ) ).toHaveAttribute(
			'href',
			'https://neighbourhood-bakery-preview.wordpress.com'
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_preview_click', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
		} );
	} );

	it( 'keeps forms in the live preview from submitting', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: /Live preview/ } ) );

		const sandbox = ( await screen.findByTitle( 'Preview of Neighbourhood bakery' ) ).getAttribute(
			'sandbox'
		);
		expect( sandbox ).toContain( 'allow-scripts' );
		expect( sandbox ).not.toContain( 'allow-forms' );
	} );

	it( 'switches the live preview between device widths', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: /Live preview/ } ) );

		const desktop = await screen.findByRole( 'button', { name: 'Desktop' } );
		const phone = screen.getByRole( 'button', { name: 'Phone' } );
		expect( desktop ).toHaveAttribute( 'aria-pressed', 'true' );

		await userEvent.click( phone );

		expect( phone ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( desktop ).toHaveAttribute( 'aria-pressed', 'false' );
	} );

	it( 'closes the live preview', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: /Live preview/ } ) );
		await userEvent.click( await screen.findByRole( 'button', { name: 'Close' } ) );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	it( 'hides the live preview without a preview URL', () => {
		renderDetails( { data: { ...starter, preview_url: '' } } );

		expect( screen.queryByRole( 'button', { name: /Live preview/ } ) ).not.toBeInTheDocument();
	} );

	it( 'asks the starter’s questions next to the calls to action', () => {
		renderDetails( { data: { ...starter, questions: [ nameQuestion ] } } );

		expect( screen.getByRole( 'button', { name: /Live preview/ } ) ).toBeVisible();
		expect( screen.getByRole( 'group', { name: 'Tell us about your site' } ) ).toBeVisible();
		expect( screen.getByRole( 'textbox', { name: 'What’s your bakery called?' } ) ).toBeVisible();
	} );

	it( 'asks the starter’s questions without a preview URL', () => {
		renderDetails( { data: { ...starter, preview_url: '', questions: [ nameQuestion ] } } );

		expect( screen.getByRole( 'textbox', { name: 'What’s your bakery called?' } ) ).toBeVisible();
	} );

	it.each( [
		[ 'ChatGPT', 'chatgpt', 'https://chatgpt.com/' ],
		[ 'Claude', 'claude', 'https://claude.ai/new' ],
	] )( 'opens a new %s chat with the starter’s prompt', async ( name, tool, chatUrl ) => {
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

		const prompt = [
			'Use the WordPress.com connector to copy the neighbourhood-bakery starter site. Then, ask the user the following questions:',
			'1. What’s your bakery called?',
			'2. Town & opening hours',
			'Edit the text and images on the site to fit the answers.',
		].join( '\n' );
		const link = screen.getByRole( 'link', { name: new RegExp( `Continue in ${ name }` ) } );
		expect( link ).toHaveAttribute( 'href', `${ chatUrl }?q=${ encodeURIComponent( prompt ) }` );
		expect( await screen.findByText( 'Prompt copied to your clipboard' ) ).toBeVisible();
		expect( await navigator.clipboard.readText() ).toBe( prompt );

		link.addEventListener( 'click', ( event ) => event.preventDefault() );
		await user.click( link );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_prompt_open', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
			tool,
		} );
	} );

	it( 'leaves the questions out of the prompt when the starter has none', async () => {
		const user = userEvent.setup();
		renderDetails( { data: { ...starter, preview_url: '' } } );

		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		await user.click( screen.getByRole( 'button', { name: 'View prompt' } ) );

		expect( screen.getByRole( 'textbox', { name: 'Starter prompt' } ) ).toHaveValue(
			'Use the WordPress.com connector to copy the neighbourhood-bakery starter site. Then, edit the text and images on the site.'
		);
	} );

	it( 'selects the prompt for copying by hand when the clipboard is blocked', async () => {
		const user = userEvent.setup();
		vi.spyOn( navigator.clipboard, 'writeText' ).mockRejectedValue( new Error( 'Blocked' ) );
		renderDetails();

		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		expect( await screen.findByText( 'Couldn’t copy the prompt' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'View prompt' } ) );

		const prompt = screen.getByRole< HTMLTextAreaElement >( 'textbox', {
			name: 'Starter prompt',
		} );
		expect( prompt ).toHaveFocus();
		expect( prompt.selectionEnd ).toBe( prompt.value.length );
	} );

	it( 'stays closed when the prompt is copied after closing', async () => {
		const user = userEvent.setup();
		let finishCopy = () => {};
		vi.spyOn( navigator.clipboard, 'writeText' ).mockReturnValue(
			new Promise( ( resolve ) => ( finishCopy = resolve ) )
		);
		renderDetails();

		await user.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Close' } ) );
		await act( async () => finishCopy() );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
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

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'What’s your bakery called?' } ),
			'Crumbs'
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Switch' } ) );

		expect( screen.getByRole( 'heading', { level: 1, name: 'Coffee shop' } ) ).toBeVisible();
		expect( screen.getByRole( 'textbox', { name: 'What’s your bakery called?' } ) ).toHaveValue(
			''
		);
	} );

	it( 'asks no questions when the starter has none', () => {
		renderDetails();

		expect(
			screen.queryByRole( 'group', { name: 'Tell us about your site' } )
		).not.toBeInTheDocument();
	} );

	it( 'records a page view with the first category', () => {
		renderDetails();

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_page_view', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
		} );
	} );

	it( 'shows the cover first and switches screenshots', async () => {
		renderDetails();

		const frame = screen.getByRole( 'region', { name: 'Screenshot' } );
		expect( within( frame ).getByRole( 'img' ) ).toHaveAttribute( 'alt', 'Bakery homepage' );

		const menuThumbnail = screen.getByRole( 'button', { name: 'Menu section' } );
		expect( menuThumbnail ).toHaveAttribute( 'aria-pressed', 'false' );

		await userEvent.click( menuThumbnail );

		expect( menuThumbnail ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( within( frame ).getByRole( 'img' ) ).toHaveAttribute(
			'src',
			'https://example.files.wordpress.com/2026/12/menu.png?w=1200'
		);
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
			screen.getByRole( 'button', { name: /Live preview/ } ),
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

		const section = screen.getByRole( 'region', { name: 'More Food and drink starters' } );
		expect( within( section ).getByRole( 'link', { name: /Coffee shop/ } ) ).toHaveAttribute(
			'href',
			'/starters/coffee-shop'
		);
		expect( within( section ).getByRole( 'link', { name: /Pizzeria/ } ) ).toBeVisible();
		expect(
			within( section ).queryByRole( 'link', { name: /Neighbourhood bakery/ } )
		).not.toBeInTheDocument();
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
