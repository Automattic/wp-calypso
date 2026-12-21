/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import waitForImagesToLoad from '../rule-wait-for-images-to-load';

describe( 'waitForImagesToLoad', () => {
	const OriginalImage = global.Image;
	let loadedUrls: string[];

	beforeEach( () => {
		loadedUrls = [];
		global.Image = class MockImage {
			src = '';
			naturalWidth = 640;
			naturalHeight = 480;
			complete = false;
			onload: ( () => void ) | null = null;
			onerror: ( () => void ) | null = null;

			constructor() {
				let currentSrc = '';
				Object.defineProperty( this, 'src', {
					get: () => currentSrc,
					set: ( value: string ) => {
						currentSrc = value;
						loadedUrls.push( value );
						queueMicrotask( () => {
							this.complete = true;
							this.onload?.();
						} );
					},
				} );
			}
		} as unknown as typeof Image;
	} );

	afterEach( () => {
		global.Image = OriginalImage;
		vi.restoreAllMocks();
	} );

	test( 'matches each content image against its own attachment URL without fetching', async () => {
		const post = {
			featured_image: '',
			attachments: {
				1: { URL: 'https://i0.wp.com/example.com/one.jpg', width: 800, height: 600 },
				2: { URL: 'https://i0.wp.com/example.com/two.jpg', width: 900, height: 500 },
			},
			content_images: [
				{ src: 'https://i0.wp.com/example.com/one.jpg', width: 0, height: 0 },
				{ src: 'https://i0.wp.com/example.com/two.jpg', width: 0, height: 0 },
			],
			content_media: [
				{ src: 'https://i0.wp.com/example.com/one.jpg', width: 0, height: 0, mediaType: 'image' },
				{ src: 'https://i0.wp.com/example.com/two.jpg', width: 0, height: 0, mediaType: 'image' },
			],
		};

		const result = await waitForImagesToLoad( post );

		expect( loadedUrls ).toEqual( [] );
		expect( result.images ).toEqual( [
			{ src: 'https://i0.wp.com/example.com/one.jpg', width: 800, height: 600 },
			{ src: 'https://i0.wp.com/example.com/two.jpg', width: 900, height: 500 },
		] );
	} );

	test( 'does not copy featured_image attachment dimensions onto unrelated content images', async () => {
		const post = {
			featured_image: 'https://i0.wp.com/example.com/hero.jpg',
			post_thumbnail: {
				URL: 'https://i0.wp.com/example.com/hero.jpg',
				width: 1200,
				height: 800,
			},
			attachments: {
				1: { URL: 'https://i0.wp.com/example.com/hero.jpg', width: 1200, height: 800 },
			},
			content_images: [ { src: 'https://i0.wp.com/example.com/inline.jpg', width: 0, height: 0 } ],
			content_media: [
				{
					src: 'https://i0.wp.com/example.com/inline.jpg',
					width: 0,
					height: 0,
					mediaType: 'image',
				},
			],
		};

		const result = await waitForImagesToLoad( post );

		expect( loadedUrls ).toEqual( [ 'https://i0.wp.com/example.com/inline.jpg' ] );
		expect( result.content_images[ 0 ] ).toMatchObject( {
			src: 'https://i0.wp.com/example.com/inline.jpg',
			width: 640,
			height: 480,
		} );
	} );

	test( 'reuses post.featured_media dimensions without constructing Image', async () => {
		const post = {
			featured_image: '',
			featured_media: {
				type: 'image',
				uri: 'https://i0.wp.com/example.com/rss-hero.jpg',
				width: 1024,
				height: 768,
			},
			content_images: [
				{ src: 'https://i0.wp.com/example.com/rss-hero.jpg', width: 0, height: 0 },
			],
			content_media: [
				{
					src: 'https://i0.wp.com/example.com/rss-hero.jpg',
					width: 0,
					height: 0,
					mediaType: 'image',
				},
			],
		};

		const result = await waitForImagesToLoad( post );

		expect( loadedUrls ).toEqual( [] );
		expect( result.content_images[ 0 ] ).toEqual( {
			src: 'https://i0.wp.com/example.com/rss-hero.jpg',
			width: 1024,
			height: 768,
		} );
	} );

	test( 'deduplicates Image fetches for duplicate unknown URLs while preserving post.images order', async () => {
		const post = {
			featured_image: 'https://i0.wp.com/example.com/same.jpg',
			content_images: [ { src: 'https://i0.wp.com/example.com/same.jpg', width: 0, height: 0 } ],
			content_media: [
				{ src: 'https://i0.wp.com/example.com/same.jpg', width: 0, height: 0, mediaType: 'image' },
			],
		};

		const result = await waitForImagesToLoad( post );

		expect( loadedUrls ).toEqual( [ 'https://i0.wp.com/example.com/same.jpg' ] );
		expect( result.images ).toHaveLength( 2 );
		expect( result.images[ 0 ].src ).toBe( 'https://i0.wp.com/example.com/same.jpg' );
		expect( result.images[ 1 ].src ).toBe( 'https://i0.wp.com/example.com/same.jpg' );
	} );
} );
