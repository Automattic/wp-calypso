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
};

const renderRecentHeader = ( { author, siteName } ) =>
	renderWithProvider(
		<ReaderFullPostHeader
			layout="recent"
			post={ post }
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

	it( 'hides the author when the author name matches the site name', () => {
		renderRecentHeader( {
			author: { name: 'matt mullenweg', wpcom_login: 'matt' },
			siteName: 'Matt Mullenweg',
		} );

		expect( screen.getByRole( 'link', { name: 'Matt Mullenweg' } ) ).toBeVisible();
		const hrefs = screen.getAllByRole( 'link' ).map( ( link ) => link.getAttribute( 'href' ) );
		expect( hrefs ).not.toContain( '/reader/users/matt' );
	} );
} );
