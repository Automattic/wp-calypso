import moment from 'moment';
import {
	sameDay,
	sameSite,
	injectRecommendations,
	injectCustomBlock,
	isOrderedByPublishDate,
	startsNewDay,
} from '../utils';

describe( 'reader stream', () => {
	const today = moment().toDate();
	const postKey1 = { feedId: 'feed1', postId: 'postId1', date: today };
	const postKey2 = { feedId: 'feed1', postId: 'postId2', date: today };

	describe( '#sameDay', () => {
		const datePostKey = ( date ) => ( { date } );
		const todayPostKey = datePostKey( today );
		const todayPostKey2 = datePostKey( new Date() );
		const oneYearAgoPostKey = datePostKey( moment( today ).subtract( 1, 'year' ).toDate() );
		const oneYearInTheFuturePostKey = datePostKey( moment( today ).add( 1, 'year' ).toDate() );
		const oneMonthAgoPostKey = datePostKey( moment( today ).subtract( 1, 'month' ).toDate() );

		test( 'should return true when two days are the same day', () => {
			expect( sameDay( todayPostKey, todayPostKey2 ) ).toBe( true );
		} );

		test( 'should return false when two days are not the same day', () => {
			expect( sameDay( todayPostKey, oneYearAgoPostKey ) ).toBe( false );
			expect( sameDay( todayPostKey, oneYearInTheFuturePostKey ) ).toBe( false );
			expect( sameDay( todayPostKey, oneMonthAgoPostKey ) ).toBe( false );
		} );
	} );

	describe( '#sameSite', () => {
		test( 'should return true when two postKeys represent the same site', () => {
			const postId = 'postId';
			const isSame = sameSite( { blogId: 'site1', postId }, { blogId: 'site1', postId } );
			expect( isSame ).toBe( true );
		} );

		test( 'should return true when two postKeys represent the same feed', () => {
			const isSame = sameSite( postKey1, postKey2 );
			expect( isSame ).toBe( true );
		} );

		test( 'recs should never be marked as sameSite', () => {
			const isSame = sameSite(
				{ ...postKey1, isRecommendationBlock: 'isRecommendationBlock' },
				postKey1
			);
			expect( isSame ).toBe( false );
		} );
	} );

	describe( '#injectRecommendations', () => {
		const rec = () => ( { type: 'rec' } );
		const post = () => ( { type: 'post' } );

		const createRecBlock = ( recs, index ) => ( {
			isRecommendationBlock: true,
			index,
			recommendations: recs,
		} );

		test( 'should not modify items if empty recs', () => {
			const items = [ {} ];
			const injectedItems = injectRecommendations( items, [], 1 );

			expect( injectedItems ).toEqual( items );
		} );

		test( 'should not modify items if cards per rec is greater than length of items', () => {
			const recs = [ postKey1, postKey1, postKey1, postKey1 ];
			const items = [ {} ];
			const injectedItems = injectRecommendations( items, recs, 1 );

			expect( injectedItems ).toEqual( items );
		} );

		test( 'should inject 2 recs for each regular post when cards per rec = 1', () => {
			const recs = [ rec(), rec(), rec(), rec(), rec(), rec(), rec(), rec() ];
			const items = [ post(), post(), post(), post(), post() ];
			const injectedItems = injectRecommendations( items, recs, 1 );

			expect( injectedItems ).toEqual( [
				post(),
				createRecBlock( [ rec(), rec() ], 0 ),
				post(),
				createRecBlock( [ rec(), rec() ], 2 ),
				post(),
				createRecBlock( [ rec(), rec() ], 4 ),
				post(),
				createRecBlock( [ rec(), rec() ], 6 ),
				post(),
			] );
		} );

		test( 'should gracefully run out of recs by inserting until it runs out', () => {
			const recs = [ rec(), rec() ];
			const items = [ post(), post(), post() ];
			const injectedItems = injectRecommendations( items, recs, 1 );

			expect( injectedItems ).toEqual( [
				post(),
				createRecBlock( [ rec(), rec() ], 0 ),
				post(),
				post(),
			] );
		} );

		test( 'should inject 2 recs for each 4 regular posts when cards per rec = 4', () => {
			const recs = [ rec(), rec() ];
			const items = [ post(), post(), post(), post(), post() ];
			const injectedItems = injectRecommendations( items, recs, 4 );

			expect( injectedItems ).toEqual( [
				post(),
				post(),
				post(),
				post(),
				createRecBlock( [ rec(), rec() ], 0 ),
				post(),
			] );
		} );
	} );
} );

describe( 'injectCustomBlock', () => {
	const posts = [ { postId: 1 }, { postId: 2 }, { postId: 3 } ];
	const isBlock = ( item ) => item.isCustomBlock === true;

	test( 'returns the input untouched when there are no posts', () => {
		expect( injectCustomBlock( [], 0 ) ).toEqual( [] );
		expect( injectCustomBlock( undefined, 0 ) ).toBeUndefined();
	} );

	test( 'inserts one block at the requested position', () => {
		const result = injectCustomBlock( posts, 2 );
		expect( result ).toHaveLength( 4 );
		expect( result.filter( isBlock ) ).toHaveLength( 1 );
		expect( result[ 2 ] ).toEqual( { isCustomBlock: true, index: 0 } );
		expect( result.filter( ( item ) => ! isBlock( item ) ) ).toEqual( posts );
	} );

	test( 'position 0 puts the block first', () => {
		expect( isBlock( injectCustomBlock( posts, 0 )[ 0 ] ) ).toBe( true );
	} );

	test( 'clamps a position past the end so the block is still shown', () => {
		const result = injectCustomBlock( posts, 10 );
		expect( result ).toHaveLength( 4 );
		expect( isBlock( result[ 3 ] ) ).toBe( true );
	} );

	test( 'does not mutate the input', () => {
		const copy = [ ...posts ];
		injectCustomBlock( posts, 1 );
		expect( posts ).toEqual( copy );
	} );
} );

describe( 'startsNewDay', () => {
	const items = [
		{ postId: 1, date: '2026-12-28T12:00:00' },
		{ isCustomBlock: true, index: 0 },
		{ postId: 2, date: '2026-12-28T08:00:00' },
		{ postId: 3, date: '2026-12-27T12:00:00' },
	];

	test( 'is true only for the first dated item of each day', () => {
		expect( items.map( ( _, index ) => startsNewDay( items, index ) ) ).toEqual( [
			true,
			false,
			false,
			true,
		] );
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
