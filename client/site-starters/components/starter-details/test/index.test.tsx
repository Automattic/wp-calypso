/**
 * @vitest-environment jsdom
 */
import { siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { LocaleProvider } from '@automattic/i18n-utils';
import { QueryClient } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { SiteStartersContext } from 'calypso/site-starters/context';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SiteStarterDetails } from '../index';
import type { SiteStarter, SiteStartersResponse } from '@automattic/api-core';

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
	link: 'https://wordpress.com/starters/neighbourhood-bakery',
	modified: '2026-12-14T10:00:00+00:00',
	locale: 'en',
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
}: {
	locale?: string;
	data?: SiteStarter;
	relatedData?: SiteStartersResponse | null;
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
		{ queryClient }
	);
}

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

	it( 'opens Build with your agent from Ask your AI, with the prompt in each agent link', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: 'Ask your AI' } ) );

		const dialog = screen.getByRole( 'dialog', { name: 'Build with your agent' } );
		expect( within( dialog ).getByRole( 'link', { name: 'Open in ChatGPT' } ) ).toHaveAttribute(
			'href',
			'https://chatgpt.com/?q=Ask%20the%20owner%20for%20the%20bakery%20name.'
		);
		const claude = within( dialog ).getByRole( 'link', { name: 'Open in Claude' } );
		expect( claude ).toHaveAttribute(
			'href',
			'https://claude.ai/new?q=Ask%20the%20owner%20for%20the%20bakery%20name.'
		);
		expect( within( dialog ).getByRole( 'link', { name: 'setup guide' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/support/mcp/'
		);

		await userEvent.click( within( dialog ).getByRole( 'button', { name: 'View prompt' } ) );
		const prompt = within( dialog ).getByText( 'Ask the owner for the bakery name.' );
		expect( prompt ).toBeVisible();
		expect( prompt ).toHaveAttribute( 'tabindex', '0' );
		await userEvent.click( within( dialog ).getByRole( 'button', { name: 'Hide prompt' } ) );
		expect( prompt ).toHaveAttribute( 'tabindex', '-1' );
		expect( prompt.closest( '[inert]' ) ).toHaveAttribute( 'aria-hidden', 'true' );
		expect( within( dialog ).getByRole( 'button', { name: 'View prompt' } ) ).toHaveAttribute(
			'aria-expanded',
			'false'
		);

		claude.addEventListener( 'click', ( event ) => event.preventDefault() );
		await userEvent.click( claude );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_prompt_open', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
			tool: 'claude',
		} );
	} );

	it( 'hides the Ask your AI button when the starter has no prompt', () => {
		renderDetails( { data: { ...starter, user_prompt: '' } } );

		expect( screen.queryByRole( 'button', { name: 'Ask your AI' } ) ).not.toBeInTheDocument();
	} );

	it( 'opens the full preview without the admin bar, banners or plan badge, and closes it', async () => {
		renderDetails();

		await userEvent.click( screen.getByRole( 'button', { name: 'Full preview' } ) );

		const dialog = screen.getByRole( 'dialog', { name: 'Full preview of Neighbourhood bakery' } );
		const src = new URL(
			within( dialog ).getByTitle( 'Preview of Neighbourhood bakery' ).getAttribute( 'src' ) ?? ''
		);
		expect( src.origin ).toBe( 'https://neighbourhood-bakery-preview.wordpress.com' );
		[ 'iframe', 'preview', 'hide_banners', 'theme_preview', 'hide_claim' ].forEach( ( flag ) =>
			expect( src.searchParams.get( flag ) ).toBe( 'true' )
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_full_preview_open', {
			slug: 'neighbourhood-bakery',
			category: 'food-drink',
			locale: 'en',
		} );

		await userEvent.click(
			within( dialog ).getByRole( 'button', { name: 'Back to Neighbourhood bakery' } )
		);

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );

	it( 'shows screenshots instead of a preview without a preview URL, cover first', async () => {
		renderDetails( { data: { ...starter, preview_url: '' } } );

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

	it( 'starts with the site title and heading, but leaves the details out of the address', async () => {
		renderDetails();

		await userEvent.type( screen.getByRole( 'textbox', { name: 'Site title' } ), 'Crumb' );
		await userEvent.type( screen.getByRole( 'textbox', { name: 'Heading' } ), 'Fresh daily' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Add more details' } ) );
		await userEvent.type( screen.getByRole( 'textbox', { name: 'More details' } ), 'Gluten free' );

		const start = new URL(
			screen.getByRole( 'link', { name: 'Start with this design' } ).getAttribute( 'href' ) ?? ''
		);
		expect( start.searchParams.get( 'starter' ) ).toBe( 'neighbourhood-bakery' );
		expect( start.searchParams.get( 'starter_site_title' ) ).toBe( 'Crumb' );
		expect( start.searchParams.get( 'starter_heading' ) ).toBe( 'Fresh daily' );
		expect( start.toString() ).not.toContain( 'Gluten' );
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
