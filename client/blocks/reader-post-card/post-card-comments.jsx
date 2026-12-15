import config from '@automattic/calypso-config';
import { InView } from 'react-intersection-observer';
import PostComments from 'calypso/blocks/comments';
import { COMMENTS_FILTER_ALL } from 'calypso/blocks/comments/comments-filters';
import { isCommentsOpen } from 'calypso/reader/post/capabilities';
import { recordAction, recordGaEvent, recordTrackForPost } from 'calypso/reader/stats';

const PostCardComments = ( {
	post,
	handleClick,
	fixedHeaderHeight,
	streamKey,
	preview,
	commentsApiDisabled,
} ) => {
	const count = post.discussion?.comment_count;
	const shouldHideComments = preview
		? ! count || commentsApiDisabled || post.is_external
		: ! isCommentsOpen( post ) && count === 0;

	if ( shouldHideComments ) {
		return null;
	}

	const onOpenPostPageAtCommentsClick = () => {
		recordAction( 'click_inline_comments_view_on_post' );
		recordGaEvent( 'Clicked Inline Comments View On Post' );
		recordTrackForPost( 'calypso_reader_inline_comments_view_on_post_clicked', post );

		handleClick &&
			handleClick( {
				post,
				comments: true,
			} );
	};

	const comments = (
		<PostComments
			commentCount={ count }
			expandableView
			preview={ preview }
			commentsFilterDisplay={ COMMENTS_FILTER_ALL }
			post={ post }
			shouldPollForNewComments={ ! preview && config.isEnabled( 'reader/comment-polling' ) }
			shouldHighlightNew
			showCommentCount={ false }
			showConversationFollowButton={ false }
			showNestingReplyArrow
			initialSize={ 5 }
			maxDepth={ 1 }
			openPostPageAtComments={ onOpenPostPageAtCommentsClick }
			fixedHeaderHeight={ fixedHeaderHeight }
			streamKey={ streamKey }
		/>
	);

	if ( ! preview ) {
		return comments;
	}

	return (
		<InView triggerOnce fallbackInView rootMargin="400px 0px">
			{ ( { ref, inView } ) => <div ref={ ref }>{ inView && comments }</div> }
		</InView>
	);
};

export default PostCardComments;
