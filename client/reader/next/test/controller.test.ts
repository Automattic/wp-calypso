/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { trackPageLoad } from 'calypso/reader/controller-helper';
import { readerNext } from '../controller';
import type { Context } from '@automattic/calypso-router';

vi.mock( 'calypso/reader/controller-helper', () => ( {
	setPageTitle: vi.fn(),
	trackPageLoad: vi.fn(),
} ) );

describe( 'readerNext', () => {
	const open = ( params: object, previousPath: string | null = null ) => {
		const context = { params, previousPath } as unknown as Context;
		readerNext( context, vi.fn() );
		return ( context.primary as React.ReactElement< { postKey?: object } > ).props.postKey;
	};

	afterEach( () => {
		vi.clearAllMocks();
	} );

	test( 'opens the post in the address', () => {
		expect( open( {} ) ).toBeUndefined();
		expect( open( { feed: '20', post: '1' } ) ).toEqual( { feedId: 20, postId: 1 } );
		expect( open( { blog: '10', post: '1' } ) ).toEqual( { blogId: 10, postId: 1 } );
	} );

	test( 'records one page view per visit, not one per post', () => {
		open( { feed: '20', post: '1' }, '/reader' );
		open( { feed: '20', post: '2' }, '/reader/next/feeds/20/posts/1' );

		expect( trackPageLoad ).toHaveBeenCalledTimes( 1 );
		expect( trackPageLoad ).toHaveBeenCalledWith(
			'/reader/next/feeds/:feed/posts/:post',
			'Reader > Next',
			'next'
		);
	} );
} );
