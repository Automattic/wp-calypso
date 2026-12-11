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

const post = {
	ID: 10,
	title: 'Hello',
	URL: 'https://janedoe.blog/hello',
	site_name: 'Jane Doe',
	site_URL: 'https://janedoe.blog',
	feed_ID: 1,
	site_ID: 2,
	feed_item_ID: 3,
	author: { name: 'Jane Doe', wpcom_login: 'janedoe' },
};

describe( 'RelatedPostCard byline', () => {
	it( 'links the author to their profile and labels the site link with its domain when names match', () => {
		renderWithProvider( <RelatedPostCard post={ post } /> );

		expect( screen.getByRole( 'link', { name: 'Jane Doe' } ) ).toHaveAttribute(
			'href',
			'/reader/users/janedoe'
		);
		expect( screen.getByRole( 'link', { name: 'janedoe.blog' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/1'
		);
	} );
} );
