// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createMessageRenderer } from '../createMessageRenderer';

( globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean } ).IS_REACT_ACT_ENVIRONMENT = true;

const PROMPT_LINK = '[ask](prompt:hello)';

describe( 'createMessageRenderer', () => {
	it( 'drops unsafe and unknown protocols by default', () => {
		const MessageRenderer = createMessageRenderer();

		expect(
			renderToStaticMarkup( <MessageRenderer>[unsafe](javascript:alert)</MessageRenderer> )
		).toContain( '<a href="">unsafe</a>' );
		expect( renderToStaticMarkup( <MessageRenderer>{ PROMPT_LINK }</MessageRenderer> ) ).toContain(
			'<a href="">ask</a>'
		);
		expect(
			renderToStaticMarkup( <MessageRenderer>[safe](https://example.com)</MessageRenderer> )
		).toContain( '<a href="https://example.com">safe</a>' );
	} );

	it( 'uses the given URL filter', () => {
		const MessageRenderer = createMessageRenderer( {
			urlTransform: ( url ) => ( url.startsWith( 'prompt:' ) ? url : '' ),
		} );

		expect( renderToStaticMarkup( <MessageRenderer>{ PROMPT_LINK }</MessageRenderer> ) ).toContain(
			'<a href="prompt:hello">ask</a>'
		);
	} );

	it( 'runs the given rehype plugins', () => {
		const addTitle =
			() => ( tree: { children: Array< { properties: Record< string, string > } > } ) => {
				tree.children[ 0 ].properties.title = 'From the plugin';
			};
		const MessageRenderer = createMessageRenderer( { rehypePlugins: [ addTitle ] } );

		expect( renderToStaticMarkup( <MessageRenderer>Hello</MessageRenderer> ) ).toBe(
			'<p title="From the plugin">Hello</p>'
		);
	} );

	it( 'closes only unfinished formatting while streaming', async () => {
		const MessageRenderer = createMessageRenderer( { enableStreaming: true } );
		const container = document.createElement( 'div' );
		const root = createRoot( container );
		const render = ( text: string ) =>
			act( async () => root.render( <MessageRenderer>{ text }</MessageRenderer> ) );

		await render(
			'Do:\n  - a\n  - b\n\n[docs]: https://example.com\n    [Read][docs]\n\nRun:\n\n    cp *.js dist\n\n**Done'
		);
		// The first render shows the raw text; the closed bold marks the streamed one.
		await vi.waitFor( async () => {
			await act( async () => {} );
			expect( container.querySelector( 'strong' )?.textContent ).toBe( 'Done' );
		} );

		expect( container.querySelectorAll( 'ul' ) ).toHaveLength( 1 );
		expect( container.querySelector( 'a' )?.textContent ).toBe( 'Read' );
		expect( container.querySelector( 'pre' )?.textContent ).toBe( 'cp *.js dist\n' );

		await render( '- Run:\n\n      ls **/a' );
		await vi.waitFor( async () => {
			await act( async () => {} );
			expect( container.querySelector( 'pre' )?.textContent ).toBe( 'ls **/a\n' );
		} );

		await render( '[docs]: https://example.com\n    **Read' );
		await vi.waitFor( async () => {
			await act( async () => {} );
			expect( container.querySelector( 'strong' )?.textContent ).toBe( 'Read' );
		} );

		await render( '- Upload `*.csv` files\n- Skip *.jpg\n- Allow *.png' );
		await vi.waitFor( async () => {
			await act( async () => {} );
			expect( container.querySelector( 'li:last-child' )?.textContent ).toBe( 'Allow *.png' );
		} );

		await render( '- Undo:\n\n      git reset HEAD~1\n\n- > 90: [a](b c <div $$' );
		await vi.waitFor( async () => {
			await act( async () => {} );
			expect( container.querySelector( 'pre' )?.textContent ).toBe( 'git reset HEAD~1\n' );
			expect( container.querySelector( 'blockquote' )?.textContent?.trim() ).toBe(
				'90: [a](b c <div $$'
			);
		} );

		await act( async () => root.unmount() );
	} );
} );
