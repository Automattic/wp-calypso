import { createMessageRenderer } from '@automattic/agenttic-ui';
import CustomALink from './custom-a-link';
import { removeNewlineAfterBreak } from './remove-newline-after-break';
import { uriTransformer } from './uri-transformer';
import type { Message } from '../../types';

const rendererOptions = {
	components: { a: CustomALink },
	rehypePlugins: [ removeNewlineAfterBreak ],
	urlTransform: uriTransformer,
};

const Markdown = createMessageRenderer( rendererOptions );

// The URL agenttic-ui gives a link whose text is still arriving.
const INCOMPLETE_LINK_URL = 'agenttic:incomplete-link';

// Closes formatting that the rest of the reply will close, such as bold text. A link whose text is
// still arriving has nowhere to go yet, so it shows as text.
const StreamingMarkdown = createMessageRenderer( {
	...rendererOptions,
	components: {
		a: ( { href, children } ) =>
			href ? <CustomALink href={ href }>{ children }</CustomALink> : <>{ children }</>,
	},
	urlTransform: ( url ) => ( url === INCOMPLETE_LINK_URL ? '' : uriTransformer( url ) ),
	enableStreaming: true,
} );

export const MarkdownOrChildren = ( {
	/**
	 * The message content to render. Messages can be React nodes or strings. When they're strings, they're Markdown.
	 */
	messageContent,
	isStreaming = false,
}: {
	messageContent: Message[ 'content' ];
	isStreaming?: boolean;
} ) => {
	if ( typeof messageContent !== 'string' ) {
		return messageContent;
	}

	return isStreaming ? (
		<StreamingMarkdown>{ messageContent }</StreamingMarkdown>
	) : (
		<Markdown>{ messageContent }</Markdown>
	);
};

export default MarkdownOrChildren;
