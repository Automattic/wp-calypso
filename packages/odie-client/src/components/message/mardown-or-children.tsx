import { __, sprintf } from '@wordpress/i18n';
import Markdown from 'react-markdown';
import CustomALink from './custom-a-link';
import { removeNewlineAfterBreak } from './remove-newline-after-break';
import { uriTransformer } from './uri-transformer';
import type { Message } from '../../types';

// An image written in the text of a message is shown as a label with its alt text.
const BlockedImage = ( { alt }: { alt?: string } ) => (
	<span>
		{ alt
			? sprintf(
					/* translators: %s is the description of an image that the chat doesn't show. */
					__( '[Image: %s]', __i18n_text_domain__ ),
					alt
				)
			: __( '[Image]', __i18n_text_domain__ ) }
	</span>
);

export const MarkdownOrChildren = ( {
	/**
	 * The message content to render. Messages can be React nodes or strings. When they're strings, they're Markdown.
	 */
	messageContent,
	components,
	allowImages = false,
}: {
	messageContent: Message[ 'content' ];
	components?: React.ComponentProps< typeof Markdown >[ 'components' ];
	/**
	 * Only for Markdown our own code built from an attachment. Never for text written by the
	 * user, the bot or a support agent.
	 */
	allowImages?: boolean;
} ) => {
	return typeof messageContent === 'string' ? (
		<Markdown
			urlTransform={ uriTransformer }
			components={ {
				a: CustomALink,
				...components,
				// Last, so that a caller's `components` can't bring images back.
				...( ! allowImages && { img: BlockedImage } ),
			} }
			rehypePlugins={ [ removeNewlineAfterBreak ] }
		>
			{ messageContent }
		</Markdown>
	) : (
		messageContent
	);
};

export default MarkdownOrChildren;
