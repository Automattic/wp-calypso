import { useBreakpoint } from '@automattic/viewport-react';
import clsx from 'clsx';
import PropTypes from 'prop-types';
import { useState } from 'react';
import ReaderExcerpt from 'calypso/blocks/reader-excerpt';
import AutoDirection from 'calypso/components/auto-direction';
import FeaturedAsset from './featured-asset';
import { FreshlyPressedBadge } from './freshly-pressed-badge';
import UnreadIndicator from './unread-indicator';

const CompactPost = ( props ) => {
	const {
		children,
		post,
		expandCard,
		postKey,
		isExpanded,
		site,
		postByline,
		options,
		freshlyPressedOn,
		isUnread,
	} = props;

	const isSmallScreen = useBreakpoint( '<660px' );
	const [ hasExcerpt, setHasExcerpt ] = useState( true );
	const [ showExcerpt, setShowExcerpt ] = useState( ! isExpanded );
	const imagePostWithoutExcerpt = ( post.canonical_media && ! hasExcerpt ) || ! showExcerpt;
	const onVideoThumbnailClick =
		post.canonical_media?.mediaType === 'video'
			? () => {
					expandCard( { postKey, post, site } );
					setHasExcerpt( false ); // Render compact post without excerpt
					setShowExcerpt( false ); // Set showExcerpt to false to prevent excerpt from reappearing
				}
			: null;

	const postOptions = <div className="reader-post-card__post-options">{ options }</div>;

	return (
		<div className="reader-post-card__post">
			<div
				className={ clsx( 'reader-post-card__post-content', {
					'reader-post-card__no-excerpt': ! hasExcerpt,
				} ) }
			>
				<div className="reader-post-card__post-details">
					<div className="reader-post-card__post-heading">
						<div className="reader-post-card__post-title-meta">
							{ freshlyPressedOn && <FreshlyPressedBadge displayedOn={ freshlyPressedOn } /> }
							<AutoDirection>
								<h2 className="reader-post-card__title">
									{ /* Untitled posts get the dot on the byline; without this check they'd show two dots. */ }
									{ isUnread && post.title && <UnreadIndicator /> }
									<a className="reader-post-card__title-link" href={ post.URL }>
										{ post.title }
									</a>
								</h2>
							</AutoDirection>
							{ postByline }
						</div>
						{ ( imagePostWithoutExcerpt || ! post.canonical_media || isSmallScreen ) &&
							postOptions }
					</div>
					<ReaderExcerpt
						post={ post }
						hasExcerpt={ hasExcerpt }
						showExcerpt={ showExcerpt }
						setHasExcerpt={ setHasExcerpt }
					/>
				</div>
				{ post.canonical_media && (
					<div className="reader-post-card__post-media">
						{ ! isSmallScreen && hasExcerpt && postOptions }
						<FeaturedAsset
							post={ post }
							canonicalMedia={ post.canonical_media }
							postUrl={ post.URL }
							onVideoThumbnailClick={ onVideoThumbnailClick }
							isVideoExpanded={ isExpanded }
							isCompactPost
							hasExcerpt={ hasExcerpt }
						/>
					</div>
				) }
			</div>
			{ children }
		</div>
	);
};

CompactPost.propTypes = {
	post: PropTypes.object.isRequired,
	postByline: PropTypes.object,
	options: PropTypes.node,
	freshlyPressedOn: PropTypes.string,
	isUnread: PropTypes.bool,
};

export default CompactPost;
