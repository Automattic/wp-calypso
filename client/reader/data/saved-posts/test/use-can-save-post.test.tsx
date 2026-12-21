/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createStore } from 'redux';
import { vi } from 'vitest';
import { useCanSavePost } from '..';
import type { Post } from 'calypso/reader/data/post';
import type { ReactNode } from 'react';

let mockSavedPostsEnabled = true;
vi.mock( '@automattic/calypso-config', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		isEnabled: ( flag: string ) => flag === 'reader/saved-posts' && mockSavedPostsEnabled,
	} )
);

const WPCOM_POST = { ID: 1, site_ID: 100 } as Post;
const RSS_POST = { ID: 9000, feed_ID: 60, feed_item_ID: 9000, is_external: true } as Post;

function canSave( post: Post, { loggedIn = true } = {} ) {
	const store = createStore( () => ( { currentUser: { id: loggedIn ? 1 : null } } ) );
	const wrapper = ( { children }: { children: ReactNode } ) => (
		<Provider store={ store }>{ children }</Provider>
	);

	return renderHook( () => useCanSavePost( post ), { wrapper } ).result.current;
}

describe( 'useCanSavePost', () => {
	beforeEach( () => {
		mockSavedPostsEnabled = true;
	} );

	it( 'is true for a logged-in user', () => {
		expect( canSave( WPCOM_POST ) ).toBe( true );
	} );

	it( 'is true for an RSS post', () => {
		expect( canSave( RSS_POST ) ).toBe( true );
	} );

	it( 'is false when the saved posts feature is off', () => {
		mockSavedPostsEnabled = false;

		expect( canSave( WPCOM_POST ) ).toBe( false );
	} );

	it( 'is false for a logged-out user', () => {
		expect( canSave( WPCOM_POST, { loggedIn: false } ) ).toBe( false );
	} );

	it( 'is false for a post without the IDs the saved posts API needs', () => {
		expect( canSave( { ID: 1 } as Post ) ).toBe( false );
	} );
} );
