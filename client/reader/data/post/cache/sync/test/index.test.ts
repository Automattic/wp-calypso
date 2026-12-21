/*
 * @vitest-environment jsdom
 */
import { readerPostQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import nock from 'nock';
import { type Mock, vi } from 'vitest';
import waitForImagesToLoad from 'calypso/lib/post-normalizer/rule-wait-for-images-to-load';
import { getCachedPost, syncPostCache } from 'calypso/reader/data/post/cache';
import readerContentWidth from 'calypso/reader/lib/content-width';

vi.mock( 'calypso/lib/post-normalizer/rule-wait-for-images-to-load', () => ( {
	__esModule: true,
	default: vi.fn( ( post: Record< string, unknown > ) =>
		Promise.resolve( { ...post, slow_cache_test_marker: true } )
	),
} ) );

const makeQueryClient = () => new QueryClient();
const mockWaitForImagesToLoad = waitForImagesToLoad as Mock;

describe( 'syncPostCache', () => {
	beforeAll( () => {
		nock.disableNetConnect();
	} );

	beforeEach( () => {
		nock.cleanAll();
		mockWaitForImagesToLoad.mockClear();
	} );

	it( 'normalizes posts before writing them into the canonical post cache', () => {
		const queryClient = makeQueryClient();

		syncPostCache( queryClient, [
			{
				ID: 1,
				site_ID: 100,
				global_ID: 'global-1',
				content: '<p>Hello <strong>Reader</strong></p>',
			},
		] );

		expect( getCachedPost( queryClient, { blogId: 100, postId: 1 } ) ).toMatchObject( {
			ID: 1,
			site_ID: 100,
			content_no_html: 'Hello Reader',
			better_excerpt_no_html: 'Hello Reader',
			minutes_to_read: 0,
		} );
	} );

	it( 'applies slow normalization results after the fast cache write when an image lacks dimensions', async () => {
		const queryClient = makeQueryClient();

		syncPostCache( queryClient, [
			{
				ID: 1,
				site_ID: 100,
				global_ID: 'global-1',
				content: '<p>Hello slow normalization</p><img src="https://example.com/unknown.jpg" />',
			},
		] );

		expect( getCachedPost( queryClient, { blogId: 100, postId: 1 } ) ).toMatchObject( {
			content_no_html: 'Hello slow normalization',
		} );
		expect( getCachedPost( queryClient, { blogId: 100, postId: 1 } ) ).not.toMatchObject( {
			slow_cache_test_marker: true,
		} );

		await waitFor( () => {
			expect( getCachedPost( queryClient, { blogId: 100, postId: 1 } ) ).toMatchObject( {
				slow_cache_test_marker: true,
			} );
		} );
	} );

	it( 'coalesces duplicate slow normalization work in the same tick', async () => {
		const queryClient = makeQueryClient();
		const post = {
			ID: 1,
			site_ID: 100,
			global_ID: 'global-1',
			content:
				'<p>Hello duplicate slow normalization</p><img src="https://example.com/unknown.jpg" />',
		};

		syncPostCache( queryClient, [ post ] );
		syncPostCache( queryClient, [ post ] );

		await waitFor( () => {
			expect( getCachedPost( queryClient, { blogId: 100, postId: 1 } ) ).toMatchObject( {
				slow_cache_test_marker: true,
			} );
		} );
		expect( mockWaitForImagesToLoad ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'skips slow normalization for text-only posts and posts whose image dimensions are already known', async () => {
		const queryClient = makeQueryClient();

		syncPostCache( queryClient, [
			{
				ID: 1,
				site_ID: 100,
				global_ID: 'global-text',
				content: '<p>No images here</p>',
			},
			{
				ID: 2,
				site_ID: 100,
				global_ID: 'global-known',
				featured_image: 'https://example.files.wordpress.com/2026/01/hero.jpg',
				post_thumbnail: {
					URL: 'https://example.files.wordpress.com/2026/01/hero.jpg',
					width: 1200,
					height: 800,
				},
				content:
					'<p>Known image dimensions</p>' +
					'<img src="https://example.files.wordpress.com/2026/01/inline.jpg?w=800&h=600" />',
			},
			{
				ID: 3,
				site_ID: 100,
				global_ID: 'global-unknown',
				content: '<p>Unknown image</p><img src="https://example.com/unknown.jpg" />',
			},
		] );

		await waitFor( () => {
			expect( getCachedPost( queryClient, { blogId: 100, postId: 3 } ) ).toMatchObject( {
				slow_cache_test_marker: true,
			} );
		} );

		expect( mockWaitForImagesToLoad ).toHaveBeenCalledTimes( 1 );
		expect( mockWaitForImagesToLoad ).toHaveBeenCalledWith( expect.objectContaining( { ID: 3 } ) );
		expect( getCachedPost( queryClient, { blogId: 100, postId: 2 } )?.images ).toEqual( [
			{
				src: 'https://example.files.wordpress.com/2026/01/hero.jpg?quality=80&strip=info&w=600',
				width: 1200,
				height: 800,
			},
			{
				src: 'https://example.files.wordpress.com/2026/01/inline.jpg?quality=80&strip=info&w=600',
				width: 800,
				height: 600,
			},
		] );
	} );

	it( 'reloads posts marked as stale before writing them into the canonical post cache', async () => {
		const queryClient = makeQueryClient();

		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/read/sites/100/posts/1' )
			.query( true )
			.reply( 200, {
				ID: 1,
				site_ID: 100,
				global_ID: 'global-1',
				content: '<p>Reloaded post</p>',
			} );

		syncPostCache( queryClient, [
			{
				ID: 1,
				site_ID: 100,
				global_ID: 'global-1',
				_should_reload: true,
				content: '<p>Stale post</p>',
			},
		] );

		expect( getCachedPost( queryClient, { blogId: 100, postId: 1 } ) ).toBeNull();

		await waitFor( () => {
			expect( getCachedPost( queryClient, { blogId: 100, postId: 1 } ) ).toMatchObject( {
				content_no_html: 'Reloaded post',
				better_excerpt_no_html: 'Reloaded post',
			} );
		} );
		expect(
			queryClient.getQueryData(
				readerPostQuery( { blogId: 100, postId: 1 }, readerContentWidth() ).queryKey
			)
		).toMatchObject( {
			ID: 1,
			site_ID: 100,
			content: '<p>Reloaded post</p>',
		} );
	} );
} );
