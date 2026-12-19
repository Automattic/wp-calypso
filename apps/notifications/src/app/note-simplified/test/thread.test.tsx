/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { init as initStore } from '../../../panel/state';
import { AppProvider } from '../../context';
import SimplifiedNote from '../index';
import { getTemporaryNoteTitle } from '../labels';
import type { Note, NoteParentComment } from '../../types';

const comment = ( extra: Partial< NoteParentComment > = {} ): NoteParentComment => ( {
	text: 'A comment',
	author_name: 'Mia Chen',
	author_avatar: null,
	date: null,
	url: 'https://site.example/post/#comment-1',
	...extra,
} );

const reply = ( id: number, extra: Partial< Note > = {} ) =>
	( {
		id,
		type: 'comment',
		read: 1,
		noticon: '',
		timestamp: '2026-09-01T09:00:00+00:00',
		icon: '',
		url: 'https://site.example/post/',
		title: 'Note',
		note_hash: id,
		subject: [ { text: 'Someone replied' } ],
		body: [ { text: 'The reply' } ],
		meta: {
			ids: { site: 10, post: 20, comment: id, parent_comment: 1 },
			parent_comment: comment(),
			actor: { name: 'Ben', avatar: '' },
		},
		...extra,
	} ) as Note;

const panel = ( note: Note ) => (
	<Provider store={ initStore() }>
		<AppProvider client={ null } locale="en">
			<SimplifiedNote note={ note } />
		</AppProvider>
	</Provider>
);

describe( 'ThreadParent', () => {
	it( 'tells screen readers which comment the reply answers', () => {
		render( panel( reply( 2 ) ) );

		expect( screen.getByText( 'In reply to Mia Chen' ) ).toBeInTheDocument();
	} );

	it( 'quotes a liked comment', () => {
		const { container } = render(
			panel(
				reply( 4, {
					type: 'comment_like',
					body: [],
					meta: {
						ids: { site: 10, post: 20 },
						parent_comment: comment(),
						actor_count: 2,
					},
				} )
			)
		);

		expect( container.querySelector( '.wpnc-simplified__thread-parent.is-compact' ) ).toBeTruthy();
		expect( screen.queryByText( /In reply to/ ) ).not.toBeInTheDocument();
	} );

	it( 'previews the replied-to comment’s own words, without what it quotes', () => {
		const quote = 'Someone else said this.';
		const text = `${ quote }\nI think so too.`;
		const { container } = render(
			panel(
				reply( 5, {
					meta: {
						ids: { site: 10, post: 20, comment: 5, parent_comment: 1 },
						parent_comment: comment( {
							text,
							content: {
								text,
								ranges: [
									{ type: 'blockquote', id: 1, parent: null, indices: [ 0, quote.length ] },
									{
										type: 'strong',
										id: 2,
										parent: null,
										indices: [ text.length - 4, text.length - 1 ],
									},
								],
							},
						} ),
						actor: { name: 'Ben', avatar: '' },
					},
				} )
			)
		);
		const preview = container.querySelector( '.wpnc-simplified__parent-text' );

		expect( preview ).toHaveTextContent( /^I think so too\.$/ );
		expect( preview?.querySelector( 'blockquote' ) ).toBeNull();
		expect( preview?.querySelector( 'strong' ) ).toHaveTextContent( /^too$/ );
	} );

	it( 'previews a replied-to comment that only quotes', () => {
		const text = 'Someone else said this.';
		const { container } = render(
			panel(
				reply( 6, {
					meta: {
						ids: { site: 10, post: 20, comment: 6, parent_comment: 1 },
						parent_comment: comment( {
							text,
							content: {
								text,
								ranges: [
									{ type: 'blockquote', id: 1, parent: null, indices: [ 0, text.length ] },
								],
							},
						} ),
						actor: { name: 'Ben', avatar: '' },
					},
				} )
			)
		);

		expect(
			container.querySelector( '.wpnc-simplified__parent-text blockquote' )
		).toHaveTextContent( text );
	} );
} );

describe( 'ThreadReply', () => {
	it( 'opens the comment from anywhere on it, past the keyboard', () => {
		const { container } = render(
			panel( reply( 5, { url: 'https://site.example/post/#comment-5' } ) )
		);
		const item = container.querySelector( '.wpnc-simplified__thread-reply' );
		const link = item?.querySelector( '.wpnc-simplified__item-link' );

		expect( item ).toHaveClass( 'is-linked' );
		expect( link ).toHaveAttribute( 'href', 'https://site.example/post/#comment-5' );
		expect( link ).toHaveAttribute( 'tabindex', '-1' );
		expect( link ).toHaveAttribute( 'aria-hidden', 'true' );
	} );
} );

describe( 'People lists', () => {
	const person = ( name: string, site: string ) => ( {
		type: 'user',
		text: name,
		ranges: [ { type: 'user', indices: [ 0, name.length ], id: 1 } ],
		meta: {
			ids: { user: 1 },
			links: { home: `https://${ site.toLowerCase().replace( / /g, '' ) }.example` },
			titles: { home: site },
		},
	} );

	it( 'counts the people the server leaves out', () => {
		render(
			panel(
				reply( 7, {
					type: 'like',
					body: [
						person( 'Mia Chen', 'Octagonal' ),
						person( 'Ben Ito', 'Willow' ),
						{
							text: 'View likes on your post.',
							ranges: [ { type: 'post', indices: [ 14, 23 ], url: 'https://site.example/post/' } ],
						},
					] as Note[ 'body' ],
					meta: { ids: { site: 10, post: 20 }, actor_count: 9 },
				} )
			)
		);

		expect( screen.getByText( /liked your post/ ) ).toHaveTextContent(
			'And 7 others liked your post.'
		);
		expect( screen.getByRole( 'link', { name: '7 others' } ) ).toHaveAttribute(
			'href',
			'https://site.example/post/'
		);
		expect( screen.queryByText( /View likes/ ) ).not.toBeInTheDocument();
	} );

	it( 'shows the site’s address when its title repeats the person’s name', () => {
		render(
			panel(
				reply( 8, {
					type: 'like',
					body: [ person( 'Mia Chen', 'Mia Chen' ) ] as Note[ 'body' ],
					meta: { ids: { site: 10, post: 20 }, actor_count: 1 },
				} )
			)
		);

		expect( screen.getByText( 'miachen.example' ) ).toBeInTheDocument();
	} );
} );

describe( 'getTemporaryNoteTitle', () => {
	it( 'counts the likes on a comment or a post', () => {
		const meta = { actor_count: 5 } as Note[ 'meta' ];

		expect( getTemporaryNoteTitle( reply( 5, { type: 'comment_like', meta } ) ) ).toBe(
			'5 likes on your comment'
		);
		expect( getTemporaryNoteTitle( reply( 6, { type: 'like', meta } ) ) ).toBe(
			'5 likes on your post'
		);
	} );

	it( 'counts the people who subscribed', () => {
		expect(
			getTemporaryNoteTitle(
				reply( 9, { type: 'follow', meta: { actor_count: 17 } as Note[ 'meta' ] } )
			)
		).toBe( '17 people subscribed' );
		expect(
			getTemporaryNoteTitle(
				reply( 10, { type: 'follow', meta: { actor_count: 1 } as Note[ 'meta' ] } )
			)
		).toBe( '1 person subscribed' );
	} );
} );
