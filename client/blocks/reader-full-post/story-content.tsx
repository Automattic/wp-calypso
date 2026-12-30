import { EmbedContainer } from '@automattic/components';
import { memo, useEffect, useRef } from 'react';
import WPiFrameResize from 'calypso/blocks/reader-full-post/wp-iframe-resize';
import AutoDirection from 'calypso/components/auto-direction';
import ContentProcessor from './content-processor';

import './style.scss';

/**
 * Renders a post's body with its embeds, galleries and links set up, for every place the Reader
 * shows a whole post. Memoized because every render scans the whole body for embeds.
 */
function StoryContent( { content }: { content?: string } ) {
	const containerRef = useRef< HTMLDivElement >( null );

	useEffect(
		() => ( containerRef.current ? WPiFrameResize( containerRef.current ) : undefined ),
		[]
	);

	return (
		<EmbedContainer>
			<AutoDirection>
				<div ref={ containerRef } className="reader-full-post__story-content-container">
					<ContentProcessor content={ content } />
				</div>
			</AutoDirection>
		</EmbedContainer>
	);
}

export default memo( StoryContent );
