/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { RelatedPostCard } from '../index';

vi.mock( 'calypso/reader/data/site', () => ( {
	useSite: () => ( { site: undefined } ),
} ) );

vi.mock( 'calypso/blocks/reader-post-options-menu', () => ( { default: () => null } ) );

vi.mock( 'calypso/blocks/reader-suggested-follows/dialog', () => ( { default: () => null } ) );

const basePost = {
	ID: 10,
	title: 'Hello',
	URL: 'https://janedoe.blog/hello',
	site_name: 'Jane Doe',
	site_URL: 'https://janedoe.blog',
	feed_ID: 1,
	site_ID: 2,
	feed_item_ID: 3,
};

const renderCard = ( author, postOverrides ) =>
	renderWithProvider( <RelatedPostCard post={ { ...basePost, ...postOverrides, author } } /> );

describe( 'RelatedPostCard byline', () => {
	it( 'links the author to their profile and labels the site link with its domain when names match', () => {
		renderCard( { name: 'Jane Doe', wpcom_login: 'janedoe' } );

		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/users/janedoe'
		);
		const siteLink = screen.getByRole( 'link', { name: 'janedoe.blog' } );
		expect( siteLink ).toHaveAttribute( 'href', '/reader/feeds/1' );
		expect( siteLink ).toHaveClass( 'reader-related-card__link' );
	} );

	it( 'shows only the site name when names match and the author has no Reader profile', () => {
		renderCard( { name: 'Jane Doe', URL: 'https://janedoe.blog' } );

		const siteLinks = screen.getAllByRole( 'link', { name: 'Jane Doe' } );
		expect( siteLinks ).toHaveLength( 1 );
		expect( siteLinks[ 0 ] ).toHaveAttribute( 'href', '/reader/feeds/1' );
		expect( screen.queryByText( 'janedoe.blog' ) ).not.toBeInTheDocument();
		expect(
			screen
				.getAllByRole( 'link' )
				.map( ( link ) => link.getAttribute( 'href' ) )
				.filter( ( href ) => href?.startsWith( '/reader/users/' ) )
		).toEqual( [] );
	} );

	it( 'shows only the site name when names match and the site has no URL', () => {
		renderCard( { name: 'Jane Doe', wpcom_login: 'janedoe' }, { site_URL: undefined } );

		expect( screen.getAllByRole( 'link', { name: 'Jane Doe' } ) ).toHaveLength( 1 );
		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/1'
		);
	} );

	it( 'shows only the site name when names match and the author name is blocklisted', () => {
		const { container } = renderCard(
			{ name: 'admin', wpcom_login: 'someuser' },
			{ site_name: 'Admin' }
		);

		expect( screen.getByRole( 'link', { name: 'Admin' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/1'
		);
		expect( screen.queryByText( 'janedoe.blog' ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.reader-related-card__byline-author' ) ).toBeNull();
	} );

	it( 'keeps the site name when names differ', () => {
		renderCard( { name: 'Jane', wpcom_login: 'janedoe' } );

		expect( screen.getByRole( 'link', { name: 'Jane' } ) ).toHaveAttribute(
			'href',
			'/reader/users/janedoe'
		);
		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/1'
		);
		expect( screen.queryByText( 'janedoe.blog' ) ).not.toBeInTheDocument();
	} );
} );
