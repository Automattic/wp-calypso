/**
 * @vitest-environment jsdom
 */
import { fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';
import preferences from 'calypso/state/preferences/reducer';
import route from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderPostCard from '../index';

const post = {
	ID: 1,
	site_ID: 2,
	URL: 'https://example.com/post',
	short_URL: 'https://example.com/?p=1',
	title: 'A post title',
	excerpt: 'An excerpt worth quoting',
	date: '2026-12-01T00:00:00Z',
};

describe( 'ReaderPostCard clicks', () => {
	let defaultPrevented;

	// jsdom cannot navigate, so record whether the card prevented the link's default, then prevent it.
	const recordAndPreventNavigation = ( event ) => {
		defaultPrevented = event.defaultPrevented;
		event.preventDefault();
	};

	beforeAll( () => {
		document.addEventListener( 'click', recordAndPreventNavigation );
	} );

	afterAll( () => {
		document.removeEventListener( 'click', recordAndPreventNavigation );
	} );

	afterEach( () => {
		defaultPrevented = undefined;
		window.getSelection().removeAllRanges();
	} );

	const renderCard = ( onClick ) =>
		renderWithProvider( <ReaderPostCard post={ post } onClick={ onClick } />, {
			reducers: { preferences, route },
			initialState: { route: { path: { current: '/reader' } } },
		} );

	// userEvent's pointer press moves the selection to the click point, so fireEvent keeps it.
	it( 'opens the post in Reader when its selected title is clicked', () => {
		const onClick = vi.fn();
		renderCard( onClick );

		const titleLink = screen.getByRole( 'link', { name: 'A post title' } );
		window.getSelection().selectAllChildren( titleLink );
		fireEvent.click( titleLink );

		expect( onClick ).toHaveBeenCalledWith( post );
		expect( defaultPrevented ).toBe( true );
	} );

	it( 'does not open the post when a click ends a selection of its excerpt', () => {
		const onClick = vi.fn();
		renderCard( onClick );

		const excerpt = screen.getByText( 'An excerpt worth quoting' );
		window.getSelection().selectAllChildren( excerpt );
		fireEvent.click( excerpt );

		expect( onClick ).not.toHaveBeenCalled();
	} );
} );
