/**
 * @vitest-environment node
 */
import {
	SAVED_OLDEST_PUBLISHED_STREAM_KEY,
	SAVED_OLDEST_STREAM_KEY,
	SAVED_PUBLISHED_STREAM_KEY,
	buildStreamQueryParams,
	isOrderedByPublishDate,
} from '../build-query-params';

const baseArgs = {
	streamKey: 'saved',
	feedId: null,
	isPoll: false,
	gap: null,
	localeSlug: 'en',
	page: undefined,
	perPage: undefined,
};

describe( 'buildStreamQueryParams — saved stream', () => {
	it( 'leaves the order to the API, newest save first', () => {
		const params = buildStreamQueryParams( { ...baseArgs, pageHandle: null } );

		expect( params ).not.toHaveProperty( 'order' );
		expect( params.orderBy ).toBe( 'date' );
	} );

	it( 'asks for the oldest save first', () => {
		const params = buildStreamQueryParams( {
			...baseArgs,
			streamKey: SAVED_OLDEST_STREAM_KEY,
			pageHandle: { page_handle: 'NEXT' },
		} );

		expect( params ).toMatchObject( { order: 'ASC', page_handle: 'NEXT' } );
	} );

	it( 'asks for the most recently published post first', () => {
		const params = buildStreamQueryParams( {
			...baseArgs,
			streamKey: SAVED_PUBLISHED_STREAM_KEY,
			pageHandle: { page_handle: 'NEXT' },
		} );

		expect( params ).toMatchObject( { orderBy: 'date_published', page_handle: 'NEXT' } );
		expect( params ).not.toHaveProperty( 'order' );
	} );

	it( 'asks for the oldest published post first', () => {
		const params = buildStreamQueryParams( {
			...baseArgs,
			streamKey: SAVED_OLDEST_PUBLISHED_STREAM_KEY,
			pageHandle: { page_handle: 'NEXT' },
		} );

		expect( params ).toMatchObject( {
			orderBy: 'date_published',
			order: 'ASC',
			page_handle: 'NEXT',
		} );
	} );
} );

describe( 'isOrderedByPublishDate', () => {
	test.each( [
		'following',
		'feed:1',
		'tag:recipes',
		'discover:latest--art',
		'discover:dailyprompt',
		'search:{"sort":"date","q":"cats"}',
	] )( 'is true for %s', ( streamKey ) => {
		expect( isOrderedByPublishDate( streamKey ) ).toBe( true );
	} );

	test.each( [
		'likes',
		'saved',
		'saved:published',
		'tag_popular:recipes',
		'custom_recs_sites_with_images',
		'discover:recommended--art',
		'discover:freshly-pressed',
		'search:{"sort":"relevance","q":"cats"}',
	] )( 'is false for %s', ( streamKey ) => {
		expect( isOrderedByPublishDate( streamKey ) ).toBe( false );
	} );
} );
