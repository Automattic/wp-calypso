import { render, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import { vi } from 'vitest';
import MarkdownOrChildren from '../mardown-or-children';
import { removeNewlineAfterBreak } from '../remove-newline-after-break';
import { uriTransformer } from '../uri-transformer';

vi.mock( '../custom-a-link', () => ( {
	default: ( { href, children }: React.ComponentProps< 'a' > ) => <a href={ href }>{ children }</a>,
} ) );

const CASES = {
	'a prompt link': '[ask](prompt:hello)',
	'a blob link': '[file.txt](blob:https://wordpress.com/1)',
	'a WordPress.com link': '[plans](https://wordpress.com/plans)',
	'an unsafe link': '[unsafe](javascript:alert)',
	'a hard break': 'one  \ntwo',
	'a plain URL': 'See https://wordpress.com/plans and www.example.com',
	'a table': '| a | b |\n| - | - |\n| 1 | 2 |',
	strikethrough: '~~old~~',
	'raw HTML': 'a <img src=x onerror=alert> b',
	'lists, code and headings':
		'# Title\n\n1. one\n   - nested\n\n```js\nconst a = 1;\n```\n\n> quote',
	'a reference link': '[plans][1]\n\n[1]: https://wordpress.com/plans',
};

describe( 'MarkdownOrChildren', () => {
	it.each( Object.entries( CASES ) )( 'renders %s as react-markdown does', ( _name, markdown ) => {
		expect( renderToStaticMarkup( <MarkdownOrChildren messageContent={ markdown } /> ) ).toBe(
			renderToStaticMarkup(
				<ReactMarkdown
					urlTransform={ uriTransformer }
					rehypePlugins={ [ removeNewlineAfterBreak ] }
					components={ { a: ( { href, children } ) => <a href={ href }>{ children }</a> } }
				>
					{ markdown }
				</ReactMarkdown>
			)
		);
	} );

	it( 'keeps the link types only the Help Center supports, and drops unsafe ones', () => {
		const html = ( markdown: string ) =>
			renderToStaticMarkup( <MarkdownOrChildren messageContent={ markdown } /> );

		expect( html( CASES[ 'a prompt link' ] ) ).toContain( 'href="prompt:hello"' );
		expect( html( CASES[ 'a WordPress.com link' ] ) ).toContain( '?ref=odie"' );
		expect( html( CASES[ 'an unsafe link' ] ) ).not.toContain( 'alert' );
	} );

	it( 'returns React content as is', () => {
		expect( renderToStaticMarkup( <MarkdownOrChildren messageContent={ <b>Hello</b> } /> ) ).toBe(
			'<b>Hello</b>'
		);
	} );

	it( 'hides Markdown that is still arriving', async () => {
		const { container, rerender } = render(
			<MarkdownOrChildren messageContent="This is **bo" isStreaming />
		);

		await waitFor( () =>
			expect( container.innerHTML ).toBe( '<p>This is <strong>bo</strong></p>' )
		);

		rerender( <MarkdownOrChildren messageContent="This is **bold**." isStreaming /> );

		await waitFor( () =>
			expect( container.innerHTML ).toBe( '<p>This is <strong>bold</strong>.</p>' )
		);
	} );

	it( 'shows a link as text while its text is still arriving', async () => {
		const { container } = render(
			<MarkdownOrChildren messageContent="See [the plans" isStreaming />
		);

		await waitFor( () => expect( container.innerHTML ).toBe( '<p>See the plans</p>' ) );
	} );

	it( 'shows a link once it has arrived', async () => {
		const { container } = render(
			<MarkdownOrChildren
				messageContent="See [the plans](https://wordpress.com/plans)."
				isStreaming
			/>
		);

		await waitFor( () =>
			expect( container.innerHTML ).toBe(
				'<p>See <a href="https://wordpress.com/plans?ref=odie">the plans</a>.</p>'
			)
		);
	} );
} );
