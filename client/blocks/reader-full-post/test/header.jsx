/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderFullPostHeader from '../header';

vi.mock( '@automattic/components', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	TimeSince: () => null,
} ) );

vi.mock( 'calypso/reader/stats', () => ( {
	recordAction: () => {},
	recordGaEvent: () => {},
	recordTrackForPost: () => {},
	recordPermalinkClick: () => {},
	getPermalinkClickHandlers: () => ( {} ),
} ) );

const post = {
	title: 'Hello',
	URL: 'https://example.com/p',
	date: '2026-12-01T00:00:00Z',
	feed_ID: 1,
	blog_ID: 2,
	site_URL: 'https://ma.tt',
};

const renderRecentHeader = ( { author, siteName, postOverrides } ) =>
	renderWithProvider(
		<ReaderFullPostHeader
			layout="recent"
			post={ { ...post, ...postOverrides } }
			author={ author }
			siteName={ siteName }
			feedId={ 1 }
			siteId={ 2 }
		/>
	);

describe( 'ReaderFullPostHeader recent layout', () => {
	it( 'links the author to their Reader profile in the recent layout', () => {
		renderRecentHeader( {
			author: { name: 'Matt', wpcom_login: 'matt' },
			siteName: 'Matt Mullenweg',
		} );

		expect( screen.getByRole( 'link', { name: 'Matt Mullenweg' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Matt' } ) ).toHaveAttribute(
			'href',
			'/reader/users/matt'
		);
	} );

	it( 'links the author to their profile and labels the site link with its domain when names match', () => {
		renderRecentHeader( {
			author: { name: 'matt mullenweg', wpcom_login: 'matt' },
			siteName: 'Matt Mullenweg',
		} );

		expect( screen.getByRole( 'link', { name: 'matt mullenweg' } ) ).toHaveAttribute(
			'href',
			'/reader/users/matt'
		);
		const siteLink = screen.getByRole( 'link', { name: 'ma.tt' } );
		expect( siteLink ).toHaveAttribute( 'href', '/reader/feeds/1' );
		expect( siteLink ).toHaveClass( 'reader-full-post__header-site-name-link' );
		expect( screen.queryByRole( 'link', { name: 'Matt Mullenweg' } ) ).not.toBeInTheDocument();
	} );

	it( 'hides the author when names match and the author has no Reader profile', () => {
		renderRecentHeader( {
			author: { name: 'matt mullenweg', URL: 'https://ma.tt' },
			siteName: 'Matt Mullenweg',
		} );

		expect( screen.getByRole( 'link', { name: 'Matt Mullenweg' } ) ).toHaveClass(
			'reader-full-post__header-site-name-link'
		);
		expect( screen.queryByRole( 'link', { name: 'matt mullenweg' } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'ma.tt' ) ).not.toBeInTheDocument();
	} );

	it( 'hides the author when names match and the site has no URL', () => {
		renderRecentHeader( {
			author: { name: 'matt mullenweg', wpcom_login: 'matt' },
			siteName: 'Matt Mullenweg',
			postOverrides: { site_URL: undefined },
		} );

		expect( screen.getByRole( 'link', { name: 'Matt Mullenweg' } ) ).toHaveClass(
			'reader-full-post__header-site-name-link'
		);
		const hrefs = screen.getAllByRole( 'link' ).map( ( link ) => link.getAttribute( 'href' ) );
		expect( hrefs ).not.toContain( '/reader/users/matt' );
	} );
} );
