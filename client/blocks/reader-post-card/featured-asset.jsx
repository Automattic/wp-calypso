import ReaderFeaturedVideo from 'calypso/blocks/reader-featured-video';
import ReaderFeaturedImages from 'calypso/blocks/reader-post-card/featured-images';

const FeaturedAsset = ( {
	post,
	canonicalMedia,
	postUrl,
	allowVideoPlaying = true,
	onVideoThumbnailClick,
	isVideoExpanded,
	isCompactPost,
	hasExcerpt,
} ) => {
	if ( ! canonicalMedia ) {
		return null;
	}

	if ( canonicalMedia.mediaType === 'video' ) {
		return (
			<ReaderFeaturedVideo
				{ ...canonicalMedia }
				videoEmbed={ canonicalMedia }
				allowPlaying={ allowVideoPlaying }
				onThumbnailClick={ onVideoThumbnailClick }
				isExpanded={ isVideoExpanded }
				isCompactPost={ isCompactPost }
				hasExcerpt={ hasExcerpt }
			/>
		);
	}

	return (
		<ReaderFeaturedImages
			post={ post }
			postUrl={ postUrl }
			canonicalMedia={ canonicalMedia }
			isCompactPost={ isCompactPost }
			hasExcerpt={ hasExcerpt }
		/>
	);
};

export default FeaturedAsset;
