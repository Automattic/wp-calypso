/**
 * @vitest-environment jsdom
 */
import { getPastedTextWithLinks, getReplyAfterPaste } from '../paste-links';
import type { ClipboardEvent } from 'react';

const clipboard = ( data: Record< string, string > ) =>
	( { getData: ( type: string ) => data[ type ] ?? '' } ) as DataTransfer;

describe( 'getPastedTextWithLinks', () => {
	it( 'writes the links from the HTML into the plain text', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'We are discussing it in this Slack thread. cc @themeshaper',
					'text/html':
						'<meta charset="utf-8"><span>We are discussing it in <a href="https://example.com/archives/C1/p1" target="_blank" rel="noopener noreferrer">this Slack thread</a>. cc @themeshaper</span>',
				} )
			)
		).toBe(
			'We are discussing it in <a href="https://example.com/archives/C1/p1">this Slack thread</a>. cc @themeshaper'
		);
	} );

	it( 'keeps the plain text line breaks, including inside a link', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'First with a\nlong link.\n\n• Second with another link.',
					'text/html':
						'<b id="docs-internal-guid-1"><p>First with <a href="https://a.example/">a<br>long link</a>.</p><ul><li>• Second with <a href="mailto:jane@example.com">another link</a>.</li></ul></b>',
				} )
			)
		).toBe(
			'First with <a href="https://a.example/">a\nlong link</a>.\n\n• Second with <a href="mailto:jane@example.com">another link</a>.'
		);
	} );

	it( 'links the words the HTML links, not the first words that match', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'here and here',
					'text/html': 'here and <a href="https://two.example/">here</a>',
				} )
			)
		).toBe( 'here and <a href="https://two.example/">here</a>' );
	} );

	it( 'skips styles and scripts in the HTML', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'see docs',
					'text/html':
						'<html><head><style>p { color: red }</style></head><body><script>x()</script><p>see <a href="https://docs.example/">docs</a></p></body></html>',
				} )
			)
		).toBe( 'see <a href="https://docs.example/">docs</a>' );
	} );

	it( 'keeps characters outside the basic plane in line', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': '🎉 shipped in this PR 🚀',
					'text/html': '🎉 shipped in <a href="https://pr.example/1">this PR</a> 🚀',
				} )
			)
		).toBe( '🎉 shipped in <a href="https://pr.example/1">this PR</a> 🚀' );
	} );

	it( 'escapes markup in the pasted text so it stays text', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'Use <b> & &lt; in </a> this',
					'text/html':
						'Use &lt;b&gt; &amp; &amp;lt; in <a href="https://x.example/">&lt;/a&gt;</a> this',
				} )
			)
		).toBe( 'Use &lt;b&gt; & &amp;lt; in <a href="https://x.example/">&lt;/a&gt;</a> this' );
	} );

	it( 'escapes character references with or without a semicolon, and a final ampersand', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'Q&A: &copy &#60 see it AT&',
					'text/html':
						'Q&amp;A: &amp;copy &amp;#60 see <a href="https://x.example/">it</a> AT&amp;',
				} )
			)
		).toBe( 'Q&amp;A: &amp;copy &amp;#60 see <a href="https://x.example/">it</a> AT&amp;' );
	} );

	it( 'keeps text whose style only sets a custom property', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'shown docs',
					'text/html':
						'<span style="--display:none">shown</span> <a href="https://docs.example/">docs</a>',
				} )
			)
		).toBe( 'shown <a href="https://docs.example/">docs</a>' );
	} );

	it( 'leaves out hidden text and links inside SVG', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'see docs',
					'text/html':
						'<span hidden>secret</span><span style="display: none">x</span>see <a href="https://docs.example/">docs<svg><a href="https://svg.example/"><text>!</text></a></svg></a>',
				} )
			)
		).toBe( 'see <a href="https://docs.example/">docs</a>' );
	} );

	it( 'uses textarea line breaks for Windows line endings', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'one\r\ntwo',
					'text/html': '<p>one</p><p><a href="https://two.example/">two</a></p>',
				} )
			)
		).toBe( 'one\n<a href="https://two.example/">two</a>' );
	} );

	it.each( [
		[
			'the words break differently',
			{ 'text/plain': 'a bc', 'text/html': '<a href="https://e.example/">ab</a> c' },
		],
		[
			'the HTML has no break where the plain text has one',
			{ 'text/plain': 'see\ndocs', 'text/html': 'see<a href="https://e.example/">docs</a>' },
		],
		[
			'joiners differ',
			{ 'text/plain': 'a\u200db', 'text/html': '<a href="https://e.example/">ab</a>' },
		],
	] )( 'leaves the paste to the browser when %s', ( _case, data ) => {
		expect( getPastedTextWithLinks( clipboard( data ) ) ).toBeNull();
	} );

	it( 'escapes the link address', () => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'search',
					'text/html': '<a href="https://example.com/?q=&quot;x&quot;&amp;a=<b>">search</a>',
				} )
			)
		).toBe( '<a href="https://example.com/?q=%22x%22&amp;a=%3Cb%3E">search</a>' );
	} );

	it.each( [
		[ 'javascript', 'javascript:alert(1)' ],
		[ 'data', 'data:text/html,<script>alert(1)</script>' ],
		[ 'relative', '/wp-admin/' ],
		[ 'empty', '' ],
	] )( 'drops %s links', ( _type, href ) => {
		expect(
			getPastedTextWithLinks(
				clipboard( {
					'text/plain': 'click me',
					'text/html': `<a href="${ href }">click me</a>`,
				} )
			)
		).toBeNull();
	} );

	it.each( [
		[ 'no HTML', { 'text/plain': 'just text' } ],
		[ 'HTML without links', { 'text/plain': 'bold', 'text/html': '<b>bold</b>' } ],
		[
			'a bare address',
			{
				'text/plain': 'https://example.com/',
				'text/html': '<a href="https://example.com/">https://example.com/</a>',
			},
		],
		[
			'an image link',
			{ 'text/plain': 'x', 'text/html': 'x<a href="https://example.com/"><img src="x"></a>' },
		],
		[
			'plain text that differs from the HTML',
			{
				'text/plain': 'something else',
				'text/html': 'something <a href="https://e.example/">other</a>',
			},
		],
	] )( 'leaves the paste to the browser for %s', ( _case, data ) => {
		expect( getPastedTextWithLinks( clipboard( data ) ) ).toBeNull();
	} );

	it( 'leaves the paste to the browser without clipboard data', () => {
		expect( getPastedTextWithLinks( null ) ).toBeNull();
	} );
} );

describe( 'getReplyAfterPaste', () => {
	const linkedPaste = clipboard( {
		'text/plain': 'this thread',
		'text/html': '<a href="https://t.example/">this thread</a>',
	} );

	const paste = ( value: string, start: number, end = start ) =>
		getReplyAfterPaste( {
			currentTarget: { value, selectionStart: start, selectionEnd: end },
			clipboardData: linkedPaste,
		} as unknown as ClipboardEvent< HTMLTextAreaElement > );

	it( 'replaces the selection and puts the caret after the paste', () => {
		const linked = '<a href="https://t.example/">this thread</a>';

		expect( paste( 'See X please', 4, 5 ) ).toEqual( {
			pasted: linked,
			value: `See ${ linked } please`,
			caret: 4 + linked.length,
		} );
	} );

	it.each( [
		[ 'inside a typed tag', '<b class=', 9, 9 ],
		[ 'inside a quoted attribute', '<span title="> x < y">z</span>', 15, 15 ],
		[ 'inside a comment', '<!-- note --> x', 7, 7 ],
		[ 'inside an open link', '<a href="https://x.example/">see ', 33, 33 ],
		[ 'inside a typed link', '<a href="https://x.example/">see</a>', 31, 31 ],
		[ 'inside a typed iframe', '<iframe>before  after</iframe>', 15, 15 ],
		[ 'inside a typed select', '<select>before  after</select>', 15, 15 ],
		[ 'inside typed SVG', '<svg><text>before  after</text></svg>', 18, 18 ],
		[
			'between typed table rows',
			'<table><tr><td>first</td></tr><tr><td>second</td></tr></table>',
			30,
			30,
		],
		[ 'inside a typed table cell', '<table><tr><td>first </td></tr></table>', 21, 21 ],
		[ 'right after a bare <', 'a <', 3, 3 ],
		[ 'right after an ampersand', 'Q&', 2, 2 ],
	] )( 'leaves the paste to the browser %s', ( _case, value, start, end ) => {
		expect( paste( value, start, end ) ).toBeNull();
	} );

	it( 'pastes inside typed bold text', () => {
		expect( paste( '<b>x </b>', 5 )?.value ).toBe(
			'<b>x <a href="https://t.example/">this thread</a></b>'
		);
	} );

	it( 'pastes after a closed link', () => {
		expect( paste( '<a href="https://x.example/">x</a> ', 35 )?.value ).toBe(
			'<a href="https://x.example/">x</a> <a href="https://t.example/">this thread</a>'
		);
	} );
} );
