/**
 * @vitest-environment jsdom
 */
import { siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { LocaleProvider } from '@automattic/i18n-utils';
import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReducedMotion } from '@wordpress/compose';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { SiteStartersContext } from 'calypso/site-starters/context';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { SiteStartersDirectory } from '../index';
import type { SiteStartersResponse } from '@automattic/api-core';

vi.mock( '@wordpress/compose', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/compose' ) >() ),
	useReducedMotion: vi.fn( () => false ),
} ) );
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

	return {
		queryClient,
		...renderWithProvider(
			<LocaleProvider localeSlug={ locale }>
				<SiteStartersContext.Provider value={ { locale, category, search } }>
					<SiteStartersDirectory />
				</SiteStartersContext.Provider>
			</LocaleProvider>,
			{ queryClient }
		),
	};
}

function getMeta() {
	return JSON.parse( screen.getByTestId( 'document-head' ).dataset.meta ?? '[]' );
}

describe( 'SiteStartersDirectory', () => {
	beforeEach( () => {
		vi.mocked( useReducedMotion ).mockReturnValue( false );
		vi.mocked( recordTracksEvent ).mockClear();
	} );

	it( 'shows the heading, the count for screen readers and a card for each starter', () => {
		renderDirectory();

		expect( screen.getByRole( 'heading', { level: 1, name: 'Starter projects' } ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { level: 2, name: 'All starters' } ) ).toBeInTheDocument();
		expect( screen.getByText( '2 results' ) ).toBeVisible();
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
		expect( screen.getByText( '1 result' ) ).toBeVisible();

		await userEvent.clear( searchField );
		await userEvent.type( searchField, 'florist' );

		expect( screen.getByText( 'No starters match your search. Try other words.' ) ).toBeVisible();
		expect( screen.getByText( '0 results' ) ).toBeVisible();
	} );

	it( 'shows descriptions on cards', () => {
		renderDirectory();
		expect( screen.getByText( response.starters[ 1 ].excerpt ) ).toBeVisible();
		expect( screen.getByText( response.starters[ 0 ].excerpt ) ).toBeVisible();
	} );

	function renderWithScreenshots( shots = [ 'Home', 'Menu', 'Visit' ] ) {
		const { queryClient } = renderDirectory();
		const item = response.starters[ 0 ];
		const query = siteStarterQuery( 'en', item.slug );
		expect( queryClient.getQueryState( query.queryKey )?.fetchStatus ).toBe( 'idle' );
		queryClient.setQueryData( query.queryKey, {
			...item,
			categories: [],
			content: '',
			preview_url: '',
			questions: [],
			link: '',
			locale: 'en',
			images: shots.map( ( alt, id ) => ( {
				id,
				alt,
				width: 800,
				height: 500,
				url: 'https://example.com/' + alt + '.jpg',
			} ) ),
		} );
		const card = screen.getByRole( 'link', { name: /Neighbourhood bakery/ } );
		const image = card.querySelector( 'img' )!;
		return { card, image };
	}

	it( 'opens the deck after decoding, ignores pointer position and restores the cover on exit', async () => {
		const { card, image } = renderWithScreenshots();
		const frame = image.parentElement!;
		const user = userEvent.setup();
		await user.hover( image );
		await waitFor( () => expect( card.querySelectorAll( 'img' ) ).toHaveLength( 2 ) );
		const menu = card.querySelectorAll( 'img' )[ 1 ];
		expect( menu.src ).toContain( '/Menu.jpg' );
		expect( frame ).not.toHaveClass( 'is-deck' );
		fireEvent.load( menu );
		await waitFor( () => expect( frame ).toHaveClass( 'is-deck' ) );
		await user.pointer( { target: image, coords: { clientX: 342, clientY: 30 } } );
		await user.pointer( { target: image, coords: { clientX: 10, clientY: 30 } } );
		// Crossing into the caption is still inside the same link.
		const caption = within( card ).getByRole( 'heading' );
		fireEvent.pointerOut( image, { pointerType: 'mouse', relatedTarget: caption } );
		fireEvent.pointerOver( caption, { pointerType: 'mouse', relatedTarget: image } );
		expect( frame ).toHaveClass( 'is-deck' );
		expect( frame ).toHaveAttribute( 'data-deck-size', '2' );
		expect( card.querySelectorAll( 'img:not([aria-hidden])' ) ).toHaveLength( 3 );
		expect( card.querySelectorAll( 'img' )[ 1 ] ).toBe( menu );
		expect( screen.queryByText( /Screenshot .* of/ ) ).not.toBeInTheDocument();
		await user.unhover( image );
		expect( frame ).not.toHaveClass( 'is-deck' );
		expect( image ).toBeVisible();
	} );

	it( 'skips a quick pass over the card and ignores a decode after leaving', async () => {
		const { card, image } = renderWithScreenshots();
		const user = userEvent.setup();
		await user.hover( card );
		await user.unhover( card );
		expect( card.querySelectorAll( 'img' ) ).toHaveLength( 1 );
		await user.hover( card );
		await waitFor( () => expect( card.querySelectorAll( 'img' ) ).toHaveLength( 2 ) );
		const menu = card.querySelectorAll( 'img' )[ 1 ];
		let finishDecode: () => void;
		const decoding = new Promise< void >( ( resolve ) => {
			finishDecode = resolve;
		} );
		menu.decode = () => decoding;
		fireEvent.load( menu );
		await user.unhover( card );
		await act( async () => {
			finishDecode();
			await decoding;
		} );
		expect( image.parentElement ).not.toHaveClass( 'is-deck' );
	} );

	it( 'keeps every dealt screenshot on the card and adds the phone last', async () => {
		const { card, image } = renderWithScreenshots( [
			'Home',
			'Menu',
			'Visit',
			'Order',
			'05-phone-home',
		] );
		const frame = image.parentElement!;
		const user = userEvent.setup();
		await user.hover( image );
		await waitFor( () => expect( card.querySelectorAll( 'img' ) ).toHaveLength( 2 ) );
		vi.useFakeTimers();
		try {
			for ( let size = 2; size <= 5; size++ ) {
				const next = card.querySelectorAll( 'img' )[ size - 1 ];
				expect( next ).not.toHaveAttribute( 'data-slot' );
				// Until the new page decodes, the previous layout stays still.
				expect( frame.dataset.deckSize ).toBe( size === 2 ? undefined : String( size - 1 ) );
				await act( async () => {
					fireEvent.load( next );
				} );
				expect( frame ).toHaveAttribute( 'data-deck-size', String( size ) );
				expect( next.closest( '[data-slot]' ) ).toHaveAttribute( 'data-slot', String( size ) );
				expect( card.querySelectorAll( 'img' )[ 0 ] ).toBe( image );
				expect(
					Array.from( frame.querySelectorAll( '[data-slot]' ), ( page ) =>
						page.getAttribute( 'data-slot' )
					)
				).toEqual( [ '2', '3', '4', '5' ].slice( 0, size - 1 ) );
				act( () => vi.advanceTimersByTime( 600 ) );
			}
			const phone = card.querySelectorAll( 'img' )[ 4 ];
			expect( phone.parentElement ).toHaveClass( 'site-starter-deck__phone' );
			expect( phone.src ).toContain( 'w=1440' );
			act( () => vi.advanceTimersByTime( 8000 ) );
			expect( frame ).toHaveAttribute( 'data-deck-size', '5' );
		} finally {
			vi.useRealTimers();
		}
		await user.unhover( image );
		expect( frame ).not.toHaveAttribute( 'data-deck-size' );
		expect( card.querySelectorAll( '[data-slot]' ) ).toHaveLength( 0 );
	} );

	it( 'loads the remaining pages together and reveals each after 600ms, skipping failed preloads', async () => {
		const { card, image } = renderWithScreenshots( [
			'Home',
			'Menu',
			'Visit',
			'Order',
			'05-phone-home',
		] );
		const frame = image.parentElement!;
		await userEvent.hover( image );
		await waitFor( () => expect( card.querySelectorAll( 'img' ) ).toHaveLength( 2 ) );
		vi.useFakeTimers();
		try {
			await act( async () => {
				fireEvent.load( card.querySelectorAll( 'img' )[ 1 ] );
			} );
			const [ , , visit, order, phone ] = card.querySelectorAll( 'img' );
			await act( async () => {
				fireEvent.load( phone );
				fireEvent.error( order );
				fireEvent.load( visit );
			} );

			act( () => vi.advanceTimersByTime( 599 ) );
			expect( frame.dataset.deckSize ).toBe( '2' );
			act( () => vi.advanceTimersByTime( 1 ) );
			expect( visit ).toHaveAttribute( 'data-slot', '3' );
			act( () => vi.advanceTimersByTime( 600 ) );
			expect( phone.parentElement ).toHaveAttribute( 'data-slot', '4' );
			expect( frame.dataset.deckSize ).toBe( '4' );
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'deals the next available page into a failed screenshot’s slot', async () => {
		const { card, image } = renderWithScreenshots();
		await userEvent.hover( image );
		await waitFor( () => expect( card.querySelectorAll( 'img' ) ).toHaveLength( 2 ) );
		fireEvent.error( card.querySelectorAll( 'img' )[ 1 ] );
		const visit = card.querySelectorAll( 'img' )[ 1 ];
		expect( visit.src ).toContain( '/Visit.jpg' );
		fireEvent.load( visit );
		await waitFor( () => expect( visit ).toHaveAttribute( 'data-slot', '2' ) );
		expect( image.parentElement ).toHaveAttribute( 'data-deck-size', '2' );
	} );

	it( 'keeps the initial pair still for reduced motion', async () => {
		vi.mocked( useReducedMotion ).mockReturnValue( true );
		const { card, image } = renderWithScreenshots();
		await userEvent.hover( image );
		await waitFor( () => expect( card.querySelectorAll( 'img' ) ).toHaveLength( 2 ) );
		vi.useFakeTimers();
		try {
			await act( async () => {
				fireEvent.load( card.querySelectorAll( 'img' )[ 1 ] );
			} );
			act( () => vi.advanceTimersByTime( 5000 ) );
			expect( image.parentElement ).toHaveClass( 'is-deck' );
			expect( card.querySelectorAll( 'img:not([aria-hidden])' ) ).toHaveLength( 2 );
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'ignores late decodes until the visitor returns to that screenshot', async () => {
		const { card } = renderWithScreenshots();
		fireEvent.keyDown( card, { key: 'ArrowRight' } );
		const [ , menu, visit ] = card.querySelectorAll( 'img' );
		let finishDecode: () => void;
		const decoding = new Promise< void >( ( resolve ) => {
			finishDecode = resolve;
		} );
		menu.decode = () => decoding;
		fireEvent.load( menu );
		expect( menu ).not.toBeVisible();
		fireEvent.keyDown( card, { key: 'ArrowRight' } );
		fireEvent.load( visit );
		expect( await screen.findByText( 'Screenshot 3 of 3. Visit' ) ).toBeVisible();
		await act( async () => {
			finishDecode();
			await decoding;
		} );
		expect( visit ).toBeVisible();
		expect( menu ).not.toBeVisible();
		fireEvent.keyDown( card, { key: 'ArrowLeft' } );
		expect( menu ).toBeVisible();
	} );

	it( 'keeps the last good screenshot when another image fails', async () => {
		const { card } = renderWithScreenshots();
		fireEvent.keyDown( card, { key: 'ArrowRight' } );
		const [ , menu, visit ] = card.querySelectorAll( 'img' );
		fireEvent.load( menu );
		expect( await screen.findByText( 'Screenshot 2 of 3. Menu' ) ).toBeVisible();
		fireEvent.keyDown( card, { key: 'ArrowRight' } );
		fireEvent.error( visit );
		expect( menu ).toBeVisible();
		expect( visit ).not.toBeVisible();
	} );

	it( 'browses screenshots with the keyboard and swipes without opening the card', async () => {
		const { card, image } = renderWithScreenshots();
		fireEvent.keyDown( card, { key: 'ArrowRight' } );
		const menu = card.querySelectorAll( 'img' )[ 1 ];
		fireEvent.load( menu );
		expect( await screen.findByText( 'Screenshot 2 of 3. Menu' ) ).toBeVisible();
		expect( menu ).toBeVisible();
		fireEvent.keyDown( card, { key: 'ArrowLeft' } );
		expect( menu ).not.toBeVisible();
		fireEvent.touchStart( image, { touches: [ { clientX: 220, clientY: 80 } ] } );
		fireEvent.touchEnd( image, { changedTouches: [ { clientX: 120, clientY: 86 } ] } );
		expect( menu ).toBeVisible();
		expect( fireEvent.click( image, { detail: 1 } ) ).toBe( false );
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_site_starters_starter_click',
			expect.anything()
		);
	} );

	it( 'clears the search with its own button', async () => {
		renderDirectory();

		const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );
		expect( screen.queryByRole( 'button', { name: 'Clear search' } ) ).not.toBeInTheDocument();

		await userEvent.type( searchField, 'bookings' );
		expect( screen.getByText( '1 result' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Clear search' } ) );

		expect( searchField ).toHaveValue( '' );
		expect( searchField ).toHaveFocus();
		expect( screen.getByText( '2 results' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Clear search' } ) ).not.toBeInTheDocument();
	} );

	it( 'starts with a search from the header, and keeps the address in step with the box', async () => {
		window.history.replaceState( null, '', '/starters?q=bookings' );
		renderDirectory( { search: 'bookings' } );

		const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );
		expect( searchField ).toHaveValue( 'bookings' );
		expect( screen.getByText( '1 result' ) ).toBeVisible();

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

	it( 'shows a chip for every category, subcategories included, the biggest first', () => {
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
		expect( within( nav ).getByRole( 'link', { name: 'Food and drink' } ) ).toHaveAttribute(
			'href',
			'/starters/category/food-drink'
		);
		expect(
			within( nav )
				.getAllByRole( 'link' )
				.map( ( link ) => link.textContent )
		).toEqual( [ 'All', 'Local business', 'Food and drink', 'Portfolio' ] );
		expect( within( nav ).queryByRole( 'heading' ) ).not.toBeInTheDocument();
	} );

	it( 'highlights the chip of the current subcategory', () => {
		renderDirectory( { category: 'food-drink' } );

		expect(
			screen.getByRole( 'heading', { level: 2, name: 'Food and drink' } )
		).toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Food and drink' } ) ).toHaveAttribute(
			'aria-current',
			'page'
		);
		expect( screen.getByRole( 'link', { name: 'Local business' } ) ).not.toHaveAttribute(
			'aria-current'
		);
		expect( screen.getByRole( 'link', { name: 'All' } ) ).not.toHaveAttribute( 'aria-current' );
	} );

	function renderCategoryWithEveryStarter() {
		const bakery = response.starters[ 0 ];
		const { queryClient } = renderDirectory( {
			category: 'food-drink',
			data: { ...response, starters: [ bakery ], total: 1 },
		} );
		queryClient.setQueryData( siteStartersQuery( 'en' ).queryKey, response );
	}

	it( 'searches every category from a category page, its own starters first', async () => {
		renderCategoryWithEveryStarter();

		const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );
		await userEvent.type( searchField, 'o' );

		const links = screen.getAllByRole( 'link', { name: /Neighbourhood bakery|Yoga studio/ } );
		expect( links.map( ( link ) => link.getAttribute( 'href' ) ) ).toEqual( [
			'/starters/neighbourhood-bakery',
			'/starters/yoga-studio',
		] );
		expect(
			screen.getByRole( 'heading', { level: 2, name: 'More from other categories' } )
		).toBeVisible();
		expect( screen.getByText( '2 results' ) ).toBeVisible();
	} );

	it( 'shows starters from other categories when none in the category match', async () => {
		renderCategoryWithEveryStarter();

		await userEvent.type(
			screen.getByRole( 'searchbox', { name: 'Search starter projects' } ),
			'bookings'
		);

		expect( screen.getByRole( 'link', { name: /Yoga studio/ } ) ).toBeVisible();
		const notice = screen.getByText( 'Food and drink', { selector: 'strong' } );
		expect( notice ).toBeVisible();
		expect( notice.parentElement ).toHaveTextContent(
			'No starters match in Food and drink. Showing results from all categories.'
		);
		expect(
			screen.queryByRole( 'heading', { name: 'More from other categories' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByText( 'No starters match your search. Try other words.' )
		).not.toBeInTheDocument();
		expect( screen.getByText( '1 result' ) ).toBeVisible();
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
			source: 'category',
			position: 2,
		} );

		document.removeEventListener( 'click', preventNavigation );
	} );

	describe( 'starter click sources', () => {
		const preventNavigation = ( event: MouseEvent ) => event.preventDefault();

		beforeEach( () => document.addEventListener( 'click', preventNavigation ) );
		afterEach( () => document.removeEventListener( 'click', preventNavigation ) );

		it( 'records a click in the full directory', async () => {
			renderDirectory();

			await userEvent.click( screen.getByRole( 'link', { name: /Neighbourhood bakery/ } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_site_starters_starter_click',
				expect.objectContaining( {
					slug: 'neighbourhood-bakery',
					source: 'directory',
					position: 1,
				} )
			);
		} );

		it( 'records a click in search results, counting from the first match', async () => {
			renderDirectory();

			await userEvent.type(
				screen.getByRole( 'searchbox', { name: 'Search starter projects' } ),
				'bookings'
			);
			await userEvent.click( screen.getByRole( 'link', { name: /Yoga studio/ } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_site_starters_starter_click',
				expect.objectContaining( { slug: 'yoga-studio', source: 'search', position: 1 } )
			);
		} );

		it( 'records a click on a starter from another category', async () => {
			renderCategoryWithEveryStarter();

			await userEvent.type(
				screen.getByRole( 'searchbox', { name: 'Search starter projects' } ),
				'o'
			);
			await userEvent.click( screen.getByRole( 'link', { name: /Yoga studio/ } ) );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_site_starters_starter_click',
				expect.objectContaining( { slug: 'yoga-studio', source: 'other_categories', position: 1 } )
			);
		} );
	} );

	describe( 'search event', () => {
		beforeEach( () => {
			vi.useFakeTimers( { shouldAdvanceTime: true } );
		} );

		afterEach( () => {
			vi.useRealTimers();
		} );

		const getSearchCalls = () =>
			vi
				.mocked( recordTracksEvent )
				.mock.calls.filter( ( [ name ] ) => name === 'calypso_site_starters_search' );

		const setup = () => userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		it( 'records a search once typing pauses, once per term, and never for an empty box', async () => {
			const user = setup();
			renderDirectory();
			const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );

			await user.type( searchField, ' Bookings ' );
			act( () => vi.advanceTimersByTime( 999 ) );
			expect( getSearchCalls() ).toHaveLength( 0 );

			act( () => vi.advanceTimersByTime( 1 ) );
			expect( getSearchCalls() ).toEqual( [
				[
					'calypso_site_starters_search',
					{
						slug: undefined,
						category: undefined,
						locale: 'en',
						search_term: 'bookings',
						result_count: 1,
						scope: 'all',
					},
				],
			] );

			await user.type( searchField, ' ' );
			act( () => vi.advanceTimersByTime( 1000 ) );
			expect( getSearchCalls() ).toHaveLength( 1 );

			await user.clear( searchField );
			act( () => vi.advanceTimersByTime( 1000 ) );
			expect( getSearchCalls() ).toHaveLength( 1 );

			await user.type( searchField, 'bookings' );
			act( () => vi.advanceTimersByTime( 1000 ) );
			expect( getSearchCalls() ).toHaveLength( 2 );
		} );

		it( 'records only the term the visitor stopped at', async () => {
			const user = setup();
			renderDirectory();
			const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );

			await user.type( searchField, 'yo' );
			act( () => vi.advanceTimersByTime( 500 ) );
			await user.type( searchField, 'ga' );
			act( () => vi.advanceTimersByTime( 1000 ) );

			expect( getSearchCalls() ).toEqual( [
				[
					'calypso_site_starters_search',
					expect.objectContaining( { search_term: 'yoga', result_count: 1 } ),
				],
			] );
		} );

		it( 'counts the results from every category on a category page', async () => {
			const user = setup();
			renderCategoryWithEveryStarter();

			await user.type( screen.getByRole( 'searchbox', { name: 'Search starter projects' } ), 'o' );
			act( () => vi.advanceTimersByTime( 1000 ) );

			expect( getSearchCalls() ).toEqual( [
				[
					'calypso_site_starters_search',
					expect.objectContaining( {
						category: 'food-drink',
						search_term: 'o',
						result_count: 2,
						scope: 'category',
					} ),
				],
			] );
		} );

		it( 'waits for the results from every category before recording', async () => {
			const user = setup();
			const { queryClient } = renderDirectory( {
				category: 'food-drink',
				data: { ...response, starters: [ response.starters[ 0 ] ], total: 1 },
			} );

			await user.type( screen.getByRole( 'searchbox', { name: 'Search starter projects' } ), 'o' );
			act( () => vi.advanceTimersByTime( 1000 ) );
			expect( getSearchCalls() ).toHaveLength( 0 );

			act( () => queryClient.setQueryData( siteStartersQuery( 'en' ).queryKey, response ) );

			await waitFor( () =>
				expect( getSearchCalls() ).toEqual( [
					[
						'calypso_site_starters_search',
						expect.objectContaining( { search_term: 'o', result_count: 2, scope: 'category' } ),
					],
				] )
			);
		} );

		it( 'counts a search from the address only once the visitor changes it', async () => {
			const user = setup();
			renderDirectory( { search: 'Bookings' } );
			act( () => vi.advanceTimersByTime( 2000 ) );
			expect( getSearchCalls() ).toHaveLength( 0 );

			const searchField = screen.getByRole( 'searchbox', { name: 'Search starter projects' } );
			await user.clear( searchField );
			await user.type( searchField, 'yoga' );
			act( () => vi.advanceTimersByTime( 1000 ) );

			expect( getSearchCalls() ).toEqual( [
				[ 'calypso_site_starters_search', expect.objectContaining( { search_term: 'yoga' } ) ],
			] );
		} );
	} );
} );
