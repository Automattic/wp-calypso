/**
 * @vitest-environment jsdom
 */

import { Reader } from '@automattic/data-stores';
import { screen, within } from '@testing-library/react';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { PendingPostList, PendingSiteList } from '../';

const pendingSite: Reader.PendingSiteSubscription = {
	id: '1',
	activation_key: 'key-1',
	site_title: 'Example Site',
	site_icon: '',
	site_url: 'https://example.com',
	date_subscribed: new Date( '2026-01-01' ),
	organization_id: 0,
};

const pendingPost: Reader.PendingPostSubscription = {
	id: '1',
	blog_id: '1',
	date_subscribed: new Date( '2026-01-01' ),
	site_id: '1',
	site_title: 'Example Site',
	site_icon: '',
	site_url: 'https://example.com',
	domain: 'example.com',
	organization_id: 0,
	post_id: 1,
	post_title: 'Example Post',
	post_excerpt: '',
	post_url: 'https://example.com/post',
};

describe( 'PendingSiteList', () => {
	// The API sends no URL or title for a site that was deleted.
	it( 'keeps a deleted site in the list, so its subscription can be deleted', () => {
		const deletedSite = {
			...pendingSite,
			id: '2',
			site_title: '',
			site_url: null,
		} as unknown as Reader.PendingSiteSubscription;

		renderWithProvider( <PendingSiteList pendingSites={ [ deletedSite, pendingSite ] } /> );

		const [ , deletedRow, validRow ] = screen.getAllByRole( 'row' );
		expect( within( deletedRow ).getByText( 'Untitled' ) ).toBeVisible();
		expect( within( deletedRow ).queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( within( deletedRow ).getByRole( 'button' ) ).toBeVisible();
		expect( within( validRow ).getByRole( 'link' ) ).toHaveAttribute(
			'href',
			'https://example.com'
		);
		expect( within( validRow ).getByText( 'example.com' ) ).toBeVisible();
	} );
} );

describe( 'PendingPostList', () => {
	it( 'shows a post without a valid URL next to the other posts', () => {
		renderWithProvider(
			<PendingPostList
				pendingPosts={ [
					{ ...pendingPost, id: '2', post_title: 'Broken Post', post_url: '' },
					pendingPost,
				] }
			/>
		);

		expect( screen.getByText( 'Broken Post' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: 'Broken Post' } ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Example Post' ) ).toBeVisible();
		expect( screen.getByText( 'example.com' ) ).toBeVisible();
	} );
} );
