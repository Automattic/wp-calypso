import Markdown from 'react-markdown';
import CustomALink from './custom-a-link';
import { removeNewlineAfterBreak } from './remove-newline-after-break';
import { replaceImagesWithLinks } from './replace-images-with-links';
import { uriTransformer } from './uri-transformer';
import type { Message } from '../../types';

export const MarkdownOrChildren = ( {
	/**
	 * The message content to render. Messages can be React nodes or strings. When they're strings, they're Markdown.
	 */
	messageContent,
	components = { a: CustomALink },
	allowImages = false,
}: {
	messageContent: Message[ 'content' ];
	components?: React.ComponentProps< typeof Markdown >[ 'components' ];
	/**
	 * Only for Markdown our own code built from an attachment. Never for text written by the
	 * user, the bot or a support agent: an image there becomes a link to the image.
	 */
	allowImages?: boolean;
} ) => {
	return typeof messageContent === 'string' ? (
		<Markdown
			urlTransform={ uriTransformer }
			components={ components }
			rehypePlugins={ [
				...( allowImages ? [] : [ replaceImagesWithLinks ] ),
				removeNewlineAfterBreak,
			] }
		>
			{ messageContent }
		</Markdown>
	) : (
		messageContent
	);
};

export default MarkdownOrChildren;
