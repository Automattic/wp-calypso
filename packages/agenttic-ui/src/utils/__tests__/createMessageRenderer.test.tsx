import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMessageRenderer } from '../createMessageRenderer';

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
} );
