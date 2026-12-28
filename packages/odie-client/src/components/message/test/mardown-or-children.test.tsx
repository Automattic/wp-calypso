import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import { vi } from 'vitest';
import MarkdownOrChildren from '../mardown-or-children';
import { removeNewlineAfterBreak } from '../remove-newline-after-break';
import { replaceImagesWithLinks } from '../replace-images-with-links';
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
	'an image': '![x](https://example.org/a.png)',
	'an image in a link': '[![x](https://example.org/a.png)](https://example.org/page/)',
};

// The renderer the Help Center used before it moved to agenttic-ui's.
const renderWithReactMarkdown = ( markdown: string, allowImages: boolean ) =>
	renderToStaticMarkup(
		<ReactMarkdown
			urlTransform={ uriTransformer }
			rehypePlugins={ [
				...( allowImages ? [] : [ replaceImagesWithLinks ] ),
				removeNewlineAfterBreak,
			] }
			components={ { a: ( { href, children } ) => <a href={ href }>{ children }</a> } }
		>
			{ markdown }
		</ReactMarkdown>
	);

describe( 'MarkdownOrChildren', () => {
	it.each(
		[ false, true ].flatMap( ( allowImages ) =>
			Object.entries( CASES ).map(
				( [ name, markdown ] ) => [ name, allowImages, markdown ] as const
			)
		)
	)( 'renders %s as before, with images allowed: %s', ( _name, allowImages, markdown ) => {
		expect(
			renderToStaticMarkup(
				<MarkdownOrChildren messageContent={ markdown } allowImages={ allowImages } />
			)
		).toBe( renderWithReactMarkdown( markdown, allowImages ) );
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
} );
