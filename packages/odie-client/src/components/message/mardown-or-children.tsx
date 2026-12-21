import { createMessageRenderer } from '@automattic/agenttic-ui';
import CustomALink from './custom-a-link';
import { removeNewlineAfterBreak } from './remove-newline-after-break';
import { replaceImagesWithLinks } from './replace-images-with-links';
import { uriTransformer } from './uri-transformer';
import type { Message } from '../../types';

const rendererOptions = {
	components: { a: CustomALink },
	urlTransform: uriTransformer,
};

const Markdown = createMessageRenderer( {
	...rendererOptions,
	rehypePlugins: [ replaceImagesWithLinks, removeNewlineAfterBreak ],
} );

const MarkdownWithImages = createMessageRenderer( {
	...rendererOptions,
	rehypePlugins: [ removeNewlineAfterBreak ],
} );

export const MarkdownOrChildren = ( {
	/**
	 * The message content to render. Messages can be React nodes or strings. When they're strings, they're Markdown.
	 */
	messageContent,
	allowImages = false,
}: {
	messageContent: Message[ 'content' ];
	/**
	 * Only for Markdown our own code built from an attachment. Never for text written by the
	 * user, the bot or a support agent: an image there becomes a link to the image.
	 */
	allowImages?: boolean;
} ) => {
	if ( typeof messageContent !== 'string' ) {
		return messageContent;
	}

	return allowImages ? (
		<MarkdownWithImages>{ messageContent }</MarkdownWithImages>
	) : (
		<Markdown>{ messageContent }</Markdown>
	);
};

export default MarkdownOrChildren;
