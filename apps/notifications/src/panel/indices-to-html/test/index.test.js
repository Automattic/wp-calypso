/**
 * @vitest-environment jsdom
 */
import { html } from '../index';

describe( 'indices-to-html rich content parsing', () => {
	// Notification bodies from non-Gutenberg P2s lean on these range types for
	// code. The redesigned panel must keep parsing them into real <code>/<pre>
	// elements (with their wpnc__ classes) so the restored styling has something
	// to target. See DOTMSD-1325.
	it( 'wraps an inline `code` range in <code class="wpnc__code">', () => {
		const output = html( {
			text: 'run yarn start',
			ranges: [ { type: 'code', indices: [ 4, 14 ] } ],
		} );

		expect( output ).toContain( '<code class="wpnc__code">yarn start</code>' );
	} );

	it( 'wraps a `pre` range in <pre class="wpnc__pre">', () => {
		const output = html( {
			text: 'const a = 1;',
			ranges: [ { type: 'pre', indices: [ 0, 12 ] } ],
		} );

		expect( output ).toContain( '<pre class="wpnc__pre">' );
		expect( output ).toContain( 'const a = 1;' );
	} );

	it( 'keeps a `code` range nested inside a `pre` block', () => {
		const output = html( {
			text: 'const a = 1;',
			ranges: [
				{ id: 0, type: 'pre', indices: [ 0, 12 ] },
				{ id: 1, parent: 0, type: 'code', indices: [ 0, 12 ] },
			],
		} );

		expect( output ).toContain( '<pre class="wpnc__pre">' );
		expect( output ).toContain( '<code class="wpnc__code">' );
	} );
} );

describe( 'indices-to-html user range links', () => {
	it( 'links WordPress.com user ranges to their Reader profile instead of their primary site', () => {
		const output = html( {
			text: 'Alice on My Post',
			ranges: [
				{
					type: 'user',
					id: 12345,
					site_id: 67890,
					url: 'https://alice.wordpress.com',
					indices: [ 0, 5 ],
					parent: null,
				},
				{
					type: 'post',
					id: 99,
					site_id: 67890,
					url: 'https://example.wordpress.com/my-post/',
					indices: [ 9, 16 ],
					parent: null,
				},
			],
		} );

		expect( output ).toContain( 'href="https://wordpress.com/reader/users/id/12345"' );
		expect( output ).not.toContain( 'href="https://alice.wordpress.com"' );
		expect( output ).toContain( 'href="https://example.wordpress.com/my-post/"' );
	} );

	it( 'links a WordPress.com user range to their Reader profile even when range.url is omitted', () => {
		const output = html( {
			text: "You accepted Alice's invite",
			ranges: [
				{
					type: 'h4',
					id: '1',
					parent: null,
					indices: [ 0, 27 ],
				},
				{
					type: 'user',
					id: 12345,
					parent: '1',
					indices: [ 13, 18 ],
				},
			],
		} );

		expect( output ).toContain(
			'<a href="https://wordpress.com/reader/users/id/12345" target="_blank" rel="noopener noreferrer" class="wpnc__user">Alice</a>'
		);
	} );

	it.each( [
		[
			'site-as-user header where id equals site_id',
			{ type: 'user', id: 67890, site_id: 67890, url: 'https://myblog.wordpress.com' },
			'https://myblog.wordpress.com',
		],
		[
			'guest commenter with wp_unique_id string id',
			{ type: 'user', id: '2', url: 'https://guest.example.com' },
			'https://guest.example.com',
		],
		[
			'guest commenter with zero id',
			{ type: 'user', id: 0, url: 'https://guest.example.com' },
			'https://guest.example.com',
		],
	] )( 'keeps range.url for %s', ( _label, range, expectedUrl ) => {
		const output = html( {
			text: 'Example',
			ranges: [ { ...range, indices: [ 0, 7 ], parent: null } ],
		} );

		expect( output ).toContain( `href="${ expectedUrl }"` );
		expect( output ).not.toContain( 'reader/users/id/' );
	} );

	it( 'renders a span without a link for guest user ranges with no url', () => {
		const output = html( {
			text: 'Guest',
			ranges: [ { type: 'user', id: '2', indices: [ 0, 5 ], parent: null } ],
		} );

		expect( output ).toBe( '<span class="wpnc__user">Guest</span>' );
	} );

	it( 'does not render links for user ranges when options.links is false', () => {
		const output = html(
			{
				text: 'Alice commented',
				ranges: [
					{
						type: 'user',
						id: 12345,
						site_id: 67890,
						url: 'https://alice.wordpress.com',
						indices: [ 0, 5 ],
						parent: null,
					},
				],
			},
			{ links: false }
		);

		expect( output ).toBe( '<span class="wpnc__user">Alice</span> commented' );
	} );
} );
