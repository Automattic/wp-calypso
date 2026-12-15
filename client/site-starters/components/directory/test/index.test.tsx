/**
 * @vitest-environment jsdom
 */
import { siteStartersQuery } from '@automattic/api-queries';
import { LocaleProvider } from '@automattic/i18n-utils';
import { QueryClient } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { SiteStartersContext } from 'calypso/site-starters/context';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SiteStartersDirectory } from '../index';
import type { SiteStartersResponse } from '@automattic/api-core';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/page-view-tracker', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( {
	default: ( { title, meta }: { title: string; meta: { content: string }[] } ) => (
		<div data-testid="document-head" data-title={ title } data-meta={ JSON.stringify( meta ) } />
	),
} ) );

const response: SiteStartersResponse = {
	starters: [
		{
			id: 1,
			slug: 'neighbourhood-bakery',
			title: 'Neighbourhood bakery',
			excerpt: 'A warm homepage with menu, opening hours and online orders.',
			image: {
				url: 'https://example.files.wordpress.com/2026/12/bakery.png',
				alt: 'Bakery homepage',
				width: 1600,
				height: 1000,
			},
			categories: [ 'food-drink' ],
			modified: '2026-12-14T10:00:00+00:00',
		},
		{
			id: 2,
			slug: 'yoga-studio',
			title: 'Yoga studio',
			excerpt: 'Classes, teachers and bookings.',
			image: null,
			categories: [ 'local-business' ],
			modified: '2026-12-14T10:00:00+00:00',
		},
	],
	categories: [
		{ slug: 'local-business', name: 'Local business', parent: null, count: 2 },
		{ slug: 'food-drink', name: 'Food and drink', parent: 'local-business', count: 1 },
		{ slug: 'portfolio', name: 'Portfolio', parent: null, count: 0 },
	],
	total: 2,
	locale: 'en',
};

function renderDirectory( {
	locale = 'en',
	category,
	search,
	data = response,
}: {
	locale?: string;
	category?: string;
	search?: string;
	data?: SiteStartersResponse | null;
} = {} ) {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, queryFn: () => Promise.reject( new Error() ) } },
	} );
	if ( data ) {
		queryClient.setQueryData( siteStartersQuery( locale, category ).queryKey, data );
	}

	return renderWithProvider(
		<LocaleProvider localeSlug={ locale }>
			<SiteStartersContext.Provider value={ { locale, category, search } }>
				<SiteStartersDirectory />
			</SiteStartersContext.Provider>
		</LocaleProvider>,
		{ queryClient }
	);
}

function getMeta() {
	return JSON.parse( screen.getByTestId( 'document-head' ).dataset.meta ?? '[]' );
}

describe( 'SiteStartersDirectory', () => {
	beforeEach( () => {
		vi.mocked( recordTracksEvent ).mockClear();
	} );

	it( 'shows the heading, the count for screen readers and a card for each starter', () => {
		renderDirectory();

		expect( screen.getByRole( 'heading', { level: 1, name: 'Starter projects' } ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { level: 2, name: 'All starters' } ) ).toBeInTheDocument();
		expect( screen.getByText( '2 results' ) ).toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: /Neighbourhood bakery/ } ) ).toHaveAttribute(
			'href',
			'/starters/neighbourhood-bakery'
		);
		expect( screen.getByText( 'Classes, teachers and bookings.' ) ).toBeVisible();
	} );

	it( 'filters the starters by title and excerpt', async () => {
		renderDirectory();

		const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );

		await userEvent.type( searchField, 'BOOKINGS' );

		expect( screen.getByRole( 'link', { name: /Yoga studio/ } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: /Neighbourhood bakery/ } )
		).not.toBeInTheDocument();
		expect( screen.getByText( '1 result' ) ).toBeInTheDocument();

		await userEvent.clear( searchField );
		await userEvent.type( searchField, 'florist' );

		expect( screen.getByText( 'No starters match your search. Try other words.' ) ).toBeVisible();
		expect( screen.getByText( '0 results' ) ).toBeInTheDocument();
	} );

	it( 'starts with a search from the header, and keeps the address in step with the box', async () => {
		window.history.replaceState( null, '', '/starters?q=bookings' );
		renderDirectory( { search: 'bookings' } );

		const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );
		expect( searchField ).toHaveValue( 'bookings' );
		expect( screen.getByText( '1 result' ) ).toBeInTheDocument();

		await userEvent.clear( searchField );
		await userEvent.type( searchField, 'bakery' );

		expect( new URL( window.location.href ).searchParams.get( 'q' ) ).toBe( 'bakery' );

		await userEvent.clear( searchField );

		expect( window.location.search ).toBe( '' );
	} );

	it( 'shows resized covers', () => {
		renderDirectory();

		const image = screen
			.getByRole( 'link', { name: /Neighbourhood bakery/ } )
			.querySelector( 'img' ) as HTMLImageElement;

		expect( image ).toHaveAttribute( 'alt', '' );
		expect( image ).toHaveAttribute(
			'src',
			'https://example.files.wordpress.com/2026/12/bakery.png?w=800'
		);
		expect( image.getAttribute( 'srcset' ) ).toContain( 'bakery.png?w=400 400w' );
		expect( image.getAttribute( 'srcset' ) ).toContain( 'bakery.png?w=1200 1200w' );
	} );

	it( 'shows a chip for each top-level category, without counts or subcategories', () => {
		renderDirectory();

		const nav = screen.getByRole( 'navigation', { name: 'Starter categories' } );

		expect( within( nav ).getByRole( 'link', { name: 'All' } ) ).toHaveAttribute(
			'aria-current',
			'page'
		);
		expect( within( nav ).getByRole( 'link', { name: 'All' } ) ).toHaveAttribute(
			'href',
			'/starters'
		);
		expect( within( nav ).getByRole( 'link', { name: 'Local business' } ) ).toHaveAttribute(
			'href',
			'/starters/category/local-business'
		);
		expect( within( nav ).queryByRole( 'heading' ) ).not.toBeInTheDocument();
		expect(
			within( nav ).queryByRole( 'link', { name: 'Food and drink' } )
		).not.toBeInTheDocument();
	} );

	it( 'highlights the parent chip on a subcategory page', () => {
		renderDirectory( {
			category: 'food-drink',
			data: {
				...response,
				categories: [
					...response.categories,
					{ slug: 'photography', name: 'Photography', parent: 'portfolio', count: 0 },
				],
			},
		} );

		expect(
			screen.getByRole( 'heading', { level: 2, name: 'Food and drink' } )
		).toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Local business' } ) ).toHaveAttribute(
			'aria-current',
			'page'
		);
		expect( screen.getByRole( 'link', { name: 'All' } ) ).not.toHaveAttribute( 'aria-current' );
		expect( screen.queryByRole( 'link', { name: /Photography/ } ) ).not.toBeInTheDocument();
	} );

	it( 'highlights a category whose parent is missing', () => {
		renderDirectory( {
			category: 'orphan',
			data: {
				...response,
				categories: [
					...response.categories,
					{ slug: 'orphan', name: 'Orphan', parent: 'gone', count: 1 },
				],
			},
		} );

		expect( screen.getByRole( 'link', { name: 'Orphan' } ) ).toHaveAttribute(
			'aria-current',
			'page'
		);
		expect( screen.getByRole( 'link', { name: 'All' } ) ).not.toHaveAttribute( 'aria-current' );
	} );

	it( 'highlights the top-level chip of a nested category', () => {
		renderDirectory( {
			category: 'vegan',
			data: {
				...response,
				categories: [
					...response.categories,
					{ slug: 'vegan', name: 'Vegan', parent: 'food-drink', count: 1 },
				],
			},
		} );

		expect( screen.getByRole( 'link', { name: 'Local business' } ) ).toHaveAttribute(
			'aria-current',
			'page'
		);
		expect( screen.getByRole( 'link', { name: 'All' } ) ).not.toHaveAttribute( 'aria-current' );
	} );

	it( 'adds the locale to the links', () => {
		renderDirectory( { locale: 'es' } );

		expect( screen.getByRole( 'link', { name: /Neighbourhood bakery/ } ) ).toHaveAttribute(
			'href',
			'/es/starters/neighbourhood-bakery'
		);
		expect( screen.getByRole( 'link', { name: 'Local business' } ) ).toHaveAttribute(
			'href',
			'/es/starters/category/local-business'
		);
	} );

	it( 'shows no message while the list is unavailable', () => {
		renderDirectory( { data: null } );

		expect( screen.getByRole( 'heading', { level: 1 } ) ).toBeVisible();
		expect( screen.queryByText( /There are no starters/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'navigation' ) ).not.toBeInTheDocument();
	} );

	it( 'shows a message when there are no starters', () => {
		renderDirectory( { data: { ...response, starters: [], total: 0 } } );

		expect( screen.getByText( 'There are no starters here yet. Check back soon.' ) ).toBeVisible();
	} );

	it( 'sets the title, description and Open Graph image', () => {
		renderDirectory( { category: 'local-business' } );

		expect( screen.getByTestId( 'document-head' ) ).toHaveAttribute(
			'data-title',
			'Local business starters'
		);
		expect( getMeta() ).toEqual(
			expect.arrayContaining( [
				{
					name: 'description',
					content: expect.stringContaining( 'Browse Local business starters' ),
				},
				{
					property: 'og:image',
					content: 'https://example.files.wordpress.com/2026/12/bakery.png?w=1200',
				},
			] )
		);
	} );

	it( 'records a page view', () => {
		renderDirectory( { locale: 'es', category: 'food-drink' } );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_page_view', {
			slug: undefined,
			category: 'food-drink',
			locale: 'es',
		} );
	} );

	it( 'records category and starter clicks', async () => {
		renderDirectory( { category: 'local-business' } );
		const preventNavigation = ( event: MouseEvent ) => event.preventDefault();
		document.addEventListener( 'click', preventNavigation );

		await userEvent.click( screen.getByRole( 'link', { name: 'Portfolio' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_category_click', {
			slug: undefined,
			category: 'portfolio',
			locale: 'en',
		} );

		await userEvent.click( screen.getByRole( 'link', { name: /Yoga studio/ } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_starter_click', {
			slug: 'yoga-studio',
			category: 'local-business',
			locale: 'en',
		} );

		document.removeEventListener( 'click', preventNavigation );
	} );
} );
