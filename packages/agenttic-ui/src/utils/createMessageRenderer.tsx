/**
 * Creates a configured message renderer component
 *
 * This factory creates a React component that renders markdown content
 * with the specified extensions and custom components.
 */

import React from 'react';
import ReactMarkdown from 'react-markdown';
import { mergeMarkdownComponents, processMarkdownExtensions } from '../markdown-extensions';
import type { MarkdownExtensions } from '../markdown-extensions/types';
import type { Components, UrlTransform } from 'react-markdown';
import type { default as Remend } from 'remend';
import type { PluggableList } from 'unified';

// Re-export types for consumers
export type MarkdownComponents = Components;
export type { MarkdownExtensions } from '../markdown-extensions/types';

type StreamingUtils = {
	remend: typeof Remend;
	parseMarkdownIntoBlocks: ( markdown: string ) => Promise< string[] >;
	endsInCode: ( markdown: string ) => Promise< boolean >;
};

// The renderer can't tell when a reply has ended, so options that often change finished text are off.
// A lone `*` or `_` is usually literal, as in `*.png` or `$_POST`, and closing a link that is missing
// its `)` drops the text after it.
const REMEND_OPTIONS = {
	htmlTags: false,
	comparisonOperators: false,
	singleTilde: false,
	italic: false,
	links: false,
	images: false,
	katex: false,
};

let streamingUtils: StreamingUtils | null = null;
let streamingPromise: Promise< StreamingUtils > | null = null;

async function loadStreamingUtils(): Promise< StreamingUtils > {
	if ( streamingUtils ) {
		return streamingUtils;
	}
	if ( streamingPromise ) {
		return streamingPromise;
	}

	streamingPromise = Promise.all( [
		import( 'remend' ),
		import( './streaming/parseBlocks' ),
	] ).then( ( [ { default: remend }, blocks ] ) => {
		streamingUtils = {
			remend,
			parseMarkdownIntoBlocks: blocks.parseMarkdownIntoBlocks,
			endsInCode: blocks.endsInCode,
		};
		return streamingUtils;
	} );

	return streamingPromise;
}

interface CreateMessageRendererOptions {
	components?: Components;
	extensions?: MarkdownExtensions;
	remarkPlugins?: PluggableList;
	rehypePlugins?: PluggableList;
	/**
	 * Replaces react-markdown's URL filter, which drops unsafe protocols such as `javascript:`. The
	 * replacement must drop them too.
	 */
	urlTransform?: UrlTransform;
	enableStreaming?: boolean;
}

/**
 * Creates a message renderer component with pre-configured markdown settings
 * @param options - Configuration options for markdown rendering
 * @returns A React component that renders markdown with the specified configuration
 */
export function createMessageRenderer(
	options: CreateMessageRendererOptions = {}
): React.ComponentType< { children: string } > {
	const {
		components = {},
		extensions = {},
		remarkPlugins = [],
		rehypePlugins,
		urlTransform,
		enableStreaming = false,
	} = options;

	// Process extensions once when creating the renderer
	const processed = processMarkdownExtensions( extensions );

	// Merge extension components with user components (user takes precedence)
	const finalComponents = mergeMarkdownComponents( processed.components, components );

	// Merge extension plugins with user plugins
	const finalPlugins = [ ...processed.remarkPlugins, ...remarkPlugins ];

	// Return a component that renders markdown with all the configuration
	return function MessageRenderer( { children }: { children: string } ) {
		const [ processedText, setProcessedText ] = React.useState( children );

		React.useEffect( () => {
			if ( enableStreaming ) {
				loadStreamingUtils()
					.then( async ( utils ) => {
						const text = children.trimEnd();
						const blocks = await utils.parseMarkdownIntoBlocks( text );
						// Only the last block can be unfinished. The others keep their exact text.
						const lastBlock = blocks.pop() ?? '';
						// remend misses indented code, where closing marks would show up.
						const isCode = await utils.endsInCode( text );
						const processedContent =
							blocks.join( '' ) +
							( isCode ? lastBlock : utils.remend( lastBlock, REMEND_OPTIONS ) ) +
							children.slice( text.length );
						setProcessedText( processedContent );
					} )
					.catch( () => {
						setProcessedText( children );
					} );
			} else {
				setProcessedText( children );
			}
		}, [ children ] );

		return (
			<ReactMarkdown
				components={ finalComponents }
				remarkPlugins={ finalPlugins }
				rehypePlugins={ rehypePlugins }
				urlTransform={ urlTransform }
			>
				{ processedText }
			</ReactMarkdown>
		);
	};
}
