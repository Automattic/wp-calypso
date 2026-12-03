import parseActivityLogEntryContent from '../api-core-parser';
import type { ActivityBlockContent } from '../types';

describe( 'parseActivityLogEntryContent', () => {
	test( 'returns an empty array when content is undefined', () => {
		expect( parseActivityLogEntryContent() ).toEqual( [] );
	} );
	test( 'wraps string content in an array', () => {
		expect( parseActivityLogEntryContent( 'text' ) ).toEqual( [ 'text' ] );
	} );

	test( 'parses ranges into block nodes and surrounding text', () => {
		const content = {
			text: 'View post',
			ranges: [
				{
					id: 'link',
					indices: [ 0, 4 ] as [ number, number ],
					type: 'link',
					url: 'https://wordpress.com/posts/slug',
				},
			],
		};

		const result = parseActivityLogEntryContent( content );

		expect( result ).toHaveLength( 2 );
		expect( result[ 0 ] ).toMatchObject( {
			type: 'link',
			text: 'View',
			url: 'https://wordpress.com/posts/slug',
			children: [ 'View' ],
		} );
		expect( result[ 1 ] ).toBe( ' post' );
	} );

	test( 'parses ranges with a URL and HTML type as links', () => {
		const content = {
			text: 'New Order: Order #339',
			ranges: [
				{
					id: 'order-339',
					url: 'https://examplesite/wp-admin/post.php?post=339&action=edit',
					indices: [ 11, 21 ] as [ number, number ],
					type: 'a',
					section: 'shop_order',
					intent: 'edit',
				},
			],
		};

		expect( parseActivityLogEntryContent( content ) ).toEqual( [
			'New Order: ',
			{
				type: 'link',
				url: 'https://examplesite/wp-admin/post.php?post=339&action=edit',
				intent: 'edit',
				section: 'shop_order',
				text: 'Order #339',
				children: [ 'Order #339' ],
			},
		] );
	} );

	test( 'parses links to media as media nodes', () => {
		const content = {
			text: 'photo.jpg',
			ranges: [
				{
					id: 42,
					site_id: 7,
					url: 'https://wordpress.com/media/7/42',
					indices: [ 0, 9 ] as [ number, number ],
					type: 'a',
					section: 'media',
					intent: 'edit',
				},
			],
		};

		expect( parseActivityLogEntryContent( content ) ).toEqual( [
			{
				type: 'media',
				mediaId: 42,
				siteId: 7,
				intent: 'edit',
				section: 'media',
				text: 'photo.jpg',
				children: [ 'photo.jpg' ],
			},
		] );
	} );

	test( 'parses links to people as person nodes', () => {
		const content = {
			text: 'Jane Doe logged in',
			ranges: [
				{
					id: 3,
					site_id: 7,
					url: 'https://wordpress.com/people/edit/7/jane',
					indices: [ 0, 8 ] as [ number, number ],
					type: 'a',
					section: 'user',
					intent: 'edit',
				},
			],
		};

		expect( parseActivityLogEntryContent( content ) ).toEqual( [
			{
				type: 'person',
				siteId: 7,
				userId: 3,
				intent: 'edit',
				section: 'user',
				text: 'Jane Doe',
				children: [ 'Jane Doe' ],
			},
			' logged in',
		] );
	} );

	test( 'parses links to posts as post nodes', () => {
		const content = {
			text: 'Hello world',
			ranges: [
				{
					id: 10,
					site_id: 7,
					url: 'https://wordpress.com/post/7/10',
					indices: [ 0, 11 ] as [ number, number ],
					type: 'a',
					section: 'post',
					intent: 'edit',
				},
			],
		};

		expect( parseActivityLogEntryContent( content ) ).toEqual( [
			{
				type: 'post',
				postId: 10,
				siteId: 7,
				text: 'Hello world',
				children: [ 'Hello world' ],
			},
		] );
	} );

	test( 'parses links to comments as comment nodes', () => {
		const content = {
			text: 'A comment',
			ranges: [
				{
					id: 5,
					post_id: 10,
					site_id: 7,
					url: 'https://wordpress.com/comment/7/5',
					indices: [ 0, 9 ] as [ number, number ],
					type: 'a',
					section: 'comment',
					intent: 'edit',
				},
			],
		};

		expect( parseActivityLogEntryContent( content ) ).toEqual( [
			{
				type: 'comment',
				commentId: 5,
				postId: 10,
				siteId: 7,
				text: 'A comment',
				children: [ 'A comment' ],
			},
		] );
	} );

	describe( 'entries without ranges', () => {
		test( 'links a post entry to the post from its object', () => {
			expect(
				parseActivityLogEntryContent( { text: 'Hello world' }, { type: 'Article', object_id: 10 } )
			).toEqual( [
				{ type: 'post', postId: 10, text: 'Hello world', children: [ 'Hello world' ] },
			] );
		} );

		test( 'links a person entry to the user from its object', () => {
			expect(
				parseActivityLogEntryContent(
					{ text: 'Jane Doe' },
					{ type: 'Person', external_user_id: 3 }
				)
			).toEqual( [ { type: 'person', userId: 3, text: 'Jane Doe', children: [ 'Jane Doe' ] } ] );
		} );

		test.each( [
			[ 'a deleted post', { type: 'Tombstone', object_id: 10 } ],
			[ 'a post without an ID', { type: 'Article' } ],
			[ 'a person without a site user ID', { type: 'Person', external_user_id: null } ],
			[ 'no object', undefined ],
		] )( 'keeps plain text for %s', ( _, object ) => {
			expect( parseActivityLogEntryContent( { text: 'Hello world' }, object ) ).toEqual( [
				'Hello world',
			] );
		} );
	} );

	test( 'ignores the object when the entry has ranges', () => {
		const content = {
			text: 'Hello world',
			ranges: [ { id: 'bold', indices: [ 0, 5 ] as [ number, number ], type: 'b' } ],
		};

		expect( parseActivityLogEntryContent( content, { type: 'Article', object_id: 10 } ) ).toEqual( [
			{ type: 'b', text: 'Hello', children: [ 'Hello' ] },
			' world',
		] );
	} );

	test( 'nests child ranges within parent ranges', () => {
		const content = {
			text: 'Hello world',
			ranges: [
				{
					id: 'link',
					indices: [ 0, 11 ] as [ number, number ],
					type: 'link',
					url: 'https://example.com',
				},
				{
					id: 'bold',
					indices: [ 6, 11 ] as [ number, number ],
					type: 'b',
				},
			],
		};

		const result = parseActivityLogEntryContent( content );
		const linkNode = result[ 0 ] as { children?: ActivityBlockContent[] };

		expect( Array.isArray( linkNode.children ) ).toBe( true );
		expect( linkNode ).toMatchObject( {
			type: 'link',
			text: 'Hello world',
			url: 'https://example.com',
		} );
		expect( linkNode.children?.[ 0 ] ).toBe( 'Hello ' );
		expect( linkNode.children?.[ 1 ] ).toMatchObject( {
			type: 'b',
			text: 'world',
			children: [ 'world' ],
		} );
	} );
} );
