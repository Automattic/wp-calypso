/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import SearchStream from '../index';

vi.mock( '@automattic/calypso-router', () =>
	( ( m ) => ( { ...m, default: m } ) )( { replace: vi.fn() } )
);
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/with-dimensions', () => ( {
	default: ( Component: React.ComponentType ) => Component,
} ) );
vi.mock( '../suggestion-provider', () => ( {
	default: ( Component: React.ComponentType ) => Component,
} ) );
vi.mock( 'calypso/reader/discover/components/header-and-navigation', () => ( {
	default: () => <nav aria-label="Discover navigation" />,
} ) );
vi.mock( '../recommended-blogs', () => ( {
	SearchRecommendedBlogs: () => <section aria-label="Blogs to follow" />,
} ) );
vi.mock( '../post-results', () => ( {
	default: ( { query }: { query?: string } ) => (
		<section aria-label="Post results">{ query }</section>
	),
} ) );

describe( 'SearchStream recommendations', () => {
	beforeEach( () => vi.spyOn( window, 'scrollTo' ).mockImplementation( () => {} ) );
	afterEach( () => vi.restoreAllMocks() );

	it( 'shows recommendations for an empty query and keeps results when a query is entered', () => {
		const { rerender } = renderWithProvider( <SearchStream query="" /> );
		expect( screen.getByRole( 'region', { name: 'Blogs to follow' } ) ).toBeVisible();
		expect( screen.getByRole( 'navigation', { name: 'Discover navigation' } ) ).toBeVisible();

		rerender( <SearchStream query="architecture" /> );
		expect( screen.queryByRole( 'region', { name: 'Blogs to follow' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'region', { name: 'Post results' } ) ).toHaveTextContent(
			'architecture'
		);
		expect( screen.getByRole( 'navigation', { name: 'Discover navigation' } ) ).toBeVisible();

		rerender( <SearchStream query="" /> );
		expect( screen.getByRole( 'region', { name: 'Blogs to follow' } ) ).toBeVisible();
	} );
} );
