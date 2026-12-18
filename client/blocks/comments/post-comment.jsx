import './post-comment.scss';
import config from '@automattic/calypso-config';
import { getUrlParts } from '@automattic/calypso-url';
import { Gridicon, TimeSince } from '@automattic/components';
import { formatNumber } from '@automattic/number-formatters';
import { Button } from '@wordpress/components';
import { Icon, chevronDown, chevronUp, external } from '@wordpress/icons';
import { isURL, getAuthority, getProtocol } from '@wordpress/url';
import clsx from 'clsx';
import { translate } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { PureComponent } from 'react';
import { connect } from 'react-redux';
import UserAvatar from 'calypso/blocks/user-avatar';
import { decodeEntities } from 'calypso/lib/formatting';
import { navigate } from 'calypso/lib/navigate';
import { createAccountUrl } from 'calypso/lib/paths';
import { PLACEHOLDER_STATE } from 'calypso/reader/comments/constants';
import { isCommentsOpen } from 'calypso/reader/post/capabilities';
import { getStreamUrl } from 'calypso/reader/route';
import { recordAction, recordGaEvent, recordPermalinkClick } from 'calypso/reader/stats';
import { getUserProfileUrl } from 'calypso/reader/user-profile/user-profile.utils';
import { getCurrentUser, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { registerLastActionRequiresLogin } from 'calypso/state/reader-ui/actions';
import CommentActions from './comment-actions';
import { CommentLabelsContext } from './comment-labels-context';
import { CommentPreview } from './comment-preview';
import PostCommentForm from './form';
import PostCommentContent from './post-comment-content';
import PostCommentWithError from './post-comment-with-error';
import PostTrackback from './post-trackback';

const noop = () => {};

class PostComment extends PureComponent {
	static contextType = CommentLabelsContext;

	static propTypes = {
		commentsTree: PropTypes.object.isRequired,
		commentId: PropTypes.oneOfType( [
			PropTypes.string, // can be 'placeholder-123'
			PropTypes.number,
		] ).isRequired,
		onReplyClick: PropTypes.func,
		onPreviewClick: PropTypes.func,
		depth: PropTypes.number,
		post: PropTypes.object,
		maxChildrenToShow: PropTypes.number,
		onCommentSubmit: PropTypes.func,
		maxDepth: PropTypes.number,
		disableRepliesAtMaxDepth: PropTypes.bool,
		showNestingReplyArrow: PropTypes.bool,
		hidePingbacksAndTrackbacks: PropTypes.bool,
		isInlineComment: PropTypes.bool,
		// connect()ed props:
		currentUser: PropTypes.object,
		shouldHighlightNew: PropTypes.bool,
		highlightedCommentIds: PropTypes.arrayOf( PropTypes.number ),
		collapsibleThreads: PropTypes.bool,
	};

	static defaultProps = {
		onReplyClick: noop,
		errors: [],
		depth: 1,
		maxDepth: Infinity,
		maxChildrenToShow: 5,
		onCommentSubmit: noop,
		showNestingReplyArrow: false,
		hidePingbacksAndTrackbacks: false,
		shouldHighlightNew: false,
		highlightedCommentIds: [],
		collapsibleThreads: false,
	};

	state = {
		showReplies: false,
		isCollapsed: false,
	};

	handleToggleRepliesClick = () => {
		this.setState( { showReplies: ! this.state.showReplies } );
	};

	handleToggleCollapsedClick = () => {
		this.setState( { isCollapsed: ! this.state.isCollapsed } );
	};

	canCollapse = () =>
		this.props.collapsibleThreads &&
		this.props.depth === 0 &&
		this.getAllChildrenIds( this.props.commentId ).length > 0;

	hasPendingReply = () =>
		this.getAllChildrenIds( this.props.commentId ).some(
			( id ) => this.props.commentsTree?.[ id ]?.data?.isPlaceholder
		);

	onLikeToggle = () => {
		if ( ! this.props.isLoggedIn ) {
			// Redirect to create account page when not logged in and the login window component is not enabled
			const { pathname } = getUrlParts( window.location.href );
			// Do not redirect to create account page when not logged in and the login window component is enabled
			if ( ! config.isEnabled( 'reader/login-window' ) ) {
				return navigate( createAccountUrl( { redirectTo: pathname, ref: 'reader-lp' } ) );
			}
		}
	};

	handleReply = () => {
		if ( ! this.props.isLoggedIn ) {
			return this.props.registerLastActionRequiresLogin( {
				type: 'reply',
				siteId: this.props.post.site_ID,
				postId: this.props.post.ID,
				commentId: this.props.commentId,
			} );
		}
		this.props.onReplyClick( this.props.commentId );
		this.setState( { showReplies: true, isCollapsed: false } ); // show the comments when replying
	};

	handleAuthorClick = ( event ) => {
		recordAction( 'comment_author_click' );
		recordGaEvent( 'Clicked Author Name' );
		this.props.recordReaderTracksEvent(
			'calypso_reader_comment_author_click',
			{
				comment_id: this.props.commentId,
				author_url: event.target.href,
			},
			{ post: this.props.post }
		);
	};

	handleCommentPermalinkClick = ( event ) => {
		recordPermalinkClick(
			'timestamp_comment',
			{},
			{
				blog_id: this.props.post.site_ID,
				post_id: this.props.post.ID,
				comment_id: this.props.commentId,
				author_url: event.target.href,
			}
		);
	};

	getAllChildrenIds = ( id ) => {
		const { commentsTree } = this.props;

		if ( ! id ) {
			return [];
		}

		const immediateChildren = commentsTree?.[ id ]?.children ?? [];
		return immediateChildren.concat(
			immediateChildren.flatMap( ( childId ) => this.getAllChildrenIds( childId ) )
		);
	};

	renderRepliesList() {
		const { depth, commentId, commentsTree, maxChildrenToShow, post, maxDepth } = this.props;

		const commentChildrenIds = commentsTree?.[ commentId ]?.children;
		// Hide children if more than maxChildrenToShow, but not if replying
		const exceedsMaxChildrenToShow =
			commentChildrenIds && commentChildrenIds.length < maxChildrenToShow;
		const canCollapse = this.canCollapse();
		const showReplies = this.state.showReplies || exceedsMaxChildrenToShow || canCollapse;

		// No children to show
		if ( ! commentChildrenIds || commentChildrenIds.length < 1 ) {
			return null;
		}

		if ( canCollapse && this.state.isCollapsed ) {
			return null;
		}

		const showRepliesText = translate(
			'show %(numOfReplies)d reply',
			'show %(numOfReplies)d replies',
			{
				count: commentChildrenIds.length,
				args: { numOfReplies: commentChildrenIds.length },
			}
		);

		const hideRepliesText = translate(
			'hide %(numOfReplies)d reply',
			'hide %(numOfReplies)d replies',
			{
				count: commentChildrenIds.length,
				args: { numOfReplies: commentChildrenIds.length },
			}
		);

		let replyVisibilityText = null;
		if ( ! exceedsMaxChildrenToShow && ! canCollapse ) {
			replyVisibilityText = this.state.showReplies ? hideRepliesText : showRepliesText;
		}

		return (
			<div>
				{ !! replyVisibilityText && (
					<button className="comments__view-replies-btn" onClick={ this.handleToggleRepliesClick }>
						<Gridicon icon="reply" size={ 18 } /> { replyVisibilityText }
					</button>
				) }
				{ showReplies && (
					<ol className="comments__list">
						{ commentChildrenIds.map( ( childId ) => (
							// eslint-disable-next-line no-use-before-define
							<ConnectedPostComment
								showNestingReplyArrow={ this.props.showNestingReplyArrow }
								depth={ depth + 1 }
								maxDepth={ maxDepth }
								disableRepliesAtMaxDepth={ this.props.disableRepliesAtMaxDepth }
								key={ childId }
								commentId={ childId }
								commentsTree={ commentsTree }
								post={ post }
								onReplyClick={ this.props.onReplyClick }
								onReplyCancel={ this.props.onReplyCancel }
								activeReplyCommentId={ this.props.activeReplyCommentId }
								commentText={ this.props.commentText }
								onUpdateCommentText={ this.props.onUpdateCommentText }
								onCommentSubmit={ this.props.onCommentSubmit }
								shouldHighlightNew={ this.props.shouldHighlightNew }
								highlightedCommentIds={ this.props.highlightedCommentIds }
								collapsibleThreads={ this.props.collapsibleThreads }
								isInlineComment={ this.props.isInlineComment }
							/>
						) ) }
					</ol>
				) }
			</div>
		);
	}

	renderCommentForm() {
		if ( this.props.activeReplyCommentId !== this.props.commentId ) {
			return null;
		}

		// If a comment save is pending, don't show the form
		const placeholderState =
			this.props.commentsTree?.[ this.props.commentId ]?.data?.placeholderState;
		if ( placeholderState === PLACEHOLDER_STATE.PENDING ) {
			return null;
		}

		return (
			<PostCommentForm
				post={ this.props.post }
				parentCommentId={ this.props.commentId }
				commentText={ this.props.commentText }
				onUpdateCommentText={ this.props.onUpdateCommentText }
				onCommentSubmit={ this.props.onCommentSubmit }
				onReplyCancel={ this.props.onReplyCancel }
				isInlineComment={ this.props.isInlineComment }
			/>
		);
	}

	getAuthorDetails = ( commentId ) => {
		const comment = this.props.commentsTree?.[ commentId ]?.data ?? {};
		const commentAuthor = comment?.author ?? {};
		const commentAuthorName = decodeEntities( commentAuthor.name );

		let commentAuthorUrl;
		if ( commentAuthor.wpcom_login ) {
			commentAuthorUrl = getUserProfileUrl( commentAuthor.wpcom_login );
		} else if ( commentAuthor.site_ID ) {
			commentAuthorUrl = getStreamUrl( null, commentAuthor.site_ID );
		} else {
			const isSafeHttpsUrl = ( url ) =>
				url &&
				isURL( url ) &&
				getProtocol( url ) === 'https:' &&
				! getAuthority( url ).includes( '%' );

			commentAuthorUrl = [ commentAuthor?.URL, commentAuthor?.profile_URL ].find( isSafeHttpsUrl );
		}

		return { comment, commentAuthor, commentAuthorUrl, commentAuthorName };
	};

	renderAuthorTag = ( { authorName, authorUrl, commentId, className } ) => {
		const isExternalUrl = authorUrl?.startsWith( '/reader/users/' ) === false;

		return authorUrl && ! isExternalUrl ? (
			<a
				href={ authorUrl }
				className={ className }
				onClick={ this.handleAuthorClick }
				id={ `comment-${ commentId }` }
			>
				{ authorName }
			</a>
		) : (
			<strong className={ className } id={ `comment-${ commentId }` }>
				{ authorName }

				{ isExternalUrl && ! this.context && (
					<a
						className="comments__external-link"
						href={ authorUrl }
						target="_blank"
						rel="noopener noreferrer"
						aria-label={ translate( "Visit %(name)s's site", { args: { name: authorName } } ) }
					>
						<Icon icon={ external } size={ 18 } />
					</a>
				) }
			</strong>
		);
	};

	render() {
		const {
			commentsTree,
			commentId,
			depth,
			maxDepth,
			hidePingbacksAndTrackbacks,
			shouldHighlightNew,
			highlightedCommentIds,
			currentUser,
		} = this.props;

		const comment = commentsTree?.[ commentId ]?.data;
		const isPingbackOrTrackback = comment.type === 'trackback' || comment.type === 'pingback';

		if ( ! comment || ( hidePingbacksAndTrackbacks && isPingbackOrTrackback ) ) {
			return null;
		}

		// todo: connect this constants to the state (new selector)
		const haveReplyWithError = ( commentsTree?.[ this.props.commentId ]?.children ?? [] ).some(
			( childId ) => commentsTree?.[ childId ]?.data?.placeholderState === PLACEHOLDER_STATE.ERROR
		);

		if ( this.props.onPreviewClick ) {
			return (
				<li>
					<CommentPreview
						comment={ comment }
						onOpen={ this.props.onPreviewClick }
						onReply={ isCommentsOpen( this.props.post ) ? this.handleReply : undefined }
						onCancel={ this.props.onReplyCancel }
						isReplying={ this.props.activeReplyCommentId === commentId }
					/>
					{ ! haveReplyWithError && this.renderCommentForm() }
					{ this.renderRepliesList() }
				</li>
			);
		}

		// If it's a pending comment, use the current user as the author
		if ( comment.isPlaceholder ) {
			comment.author = this.props.currentUser;
			comment.author.name = this.props.currentUser?.display_name;
		} else {
			comment.author.name = decodeEntities( comment.author.name );
		}

		// If we have an error, render the error component instead
		if ( comment.isPlaceholder && comment.placeholderState === PLACEHOLDER_STATE.ERROR ) {
			return <PostCommentWithError { ...this.props } repliesList={ this.renderRepliesList() } />;
		}

		// Trackback / Pingback
		if ( isPingbackOrTrackback ) {
			return <PostTrackback { ...this.props } />;
		}

		// Author Details
		const parentCommentId = comment?.parent?.ID;
		const { commentAuthorUrl, commentAuthorName } = this.getAuthorDetails( commentId );
		const { commentAuthorUrl: parentAuthorUrl, commentAuthorName: parentAuthorName } =
			this.getAuthorDetails( parentCommentId );
		const respondee =
			parentAuthorName &&
			this.renderAuthorTag( {
				className: 'comments__comment-respondee-link',
				authorName: parentAuthorName,
				authorUrl: parentAuthorUrl,
				commentId: parentCommentId,
			} );

		const isNew = highlightedCommentIds.includes( commentId );
		// The animation runs once when the class is added, so unread comments flash as they mount.
		// The reader's own comment isn't new to them, and it mounts twice: as a placeholder, then
		// under its saved ID.
		const isHighlighted =
			isNew ||
			( shouldHighlightNew &&
				comment.author?.ID !== currentUser?.ID &&
				new Date().getTime() - new Date( comment.date ).getTime() < 10000 );
		const canCollapse = this.canCollapse();
		const { isCollapsed } = this.state;
		const collapsedCount =
			canCollapse && isCollapsed ? this.getAllChildrenIds( commentId ).length : 0;

		const postCommentClassnames = clsx( 'comments__comment', {
			[ 'depth-' + depth ]: depth <= maxDepth && depth <= 3, // only indent up to 3
			'is-highlighted': isHighlighted,
		} );

		/* eslint-disable wpcalypso/jsx-gridicon-size */
		return (
			<li className={ postCommentClassnames }>
				<div className="comments__comment-author">
					<UserAvatar user={ comment.author } />

					{ this.renderAuthorTag( {
						authorUrl: commentAuthorUrl,
						authorName: commentAuthorName,
						commentId,
						className: 'comments__comment-username',
					} ) }
					{ this.props.showNestingReplyArrow && parentAuthorName && (
						<span className="comments__comment-respondee">
							{ this.context ? (
								translate( 'to {{author/}}', {
									components: { author: respondee },
									comment: 'Names the commenter a reply answers, as in "Petra to Bram".',
								} )
							) : (
								<>
									<Gridicon icon="chevron-right" size={ 16 } />
									{ respondee }
								</>
							) }
						</span>
					) }
					<div className="comments__comment-timestamp">
						<a
							href={ comment.URL }
							target="_blank"
							rel="noopener noreferrer"
							onClick={ this.handleCommentPermalinkClick }
						>
							<TimeSince date={ comment.date } />
						</a>
					</div>
					{ isNew && (
						<span className="comments__comment-new-label">
							{ translate( 'New', { context: 'label on a comment the reader has not seen yet' } ) }
						</span>
					) }
					{ canCollapse && (
						<Button
							__next40pxDefaultSize
							size="small"
							className="comments__comment-collapse-toggle"
							icon={ isCollapsed ? chevronDown : chevronUp }
							label={
								isCollapsed
									? translate( 'Show %(count)s reply', 'Show %(count)s replies', {
											count: collapsedCount,
											args: { count: formatNumber( collapsedCount ) },
										} )
									: translate( 'Hide replies' )
							}
							showTooltip
							aria-expanded={ ! isCollapsed }
							disabled={ this.hasPendingReply() }
							accessibleWhenDisabled
							onClick={ this.handleToggleCollapsedClick }
						>
							{ isCollapsed && (
								<span className="comments__collapsed-replies">
									{ translate( '%(count)s reply', '%(count)s replies', {
										count: collapsedCount,
										args: { count: formatNumber( collapsedCount ) },
									} ) }
								</span>
							) }
						</Button>
					) }
				</div>

				{ comment.status && comment.status === 'unapproved' ? (
					<p className="comments__comment-moderation">
						{ translate( 'Your comment is awaiting moderation.' ) }
					</p>
				) : null }

				<PostCommentContent content={ comment.content } isPlaceholder={ comment.isPlaceholder } />

				<CommentActions
					post={ this.props.post || {} }
					comment={ comment }
					activeReplyCommentId={ this.props.activeReplyCommentId }
					handleReply={ this.handleReply }
					hideReply={ this.props.disableRepliesAtMaxDepth && depth >= maxDepth }
					onLikeToggle={ this.onLikeToggle }
					onReplyCancel={ this.props.onReplyCancel }
				/>

				{ haveReplyWithError ? null : this.renderCommentForm() }
				{ this.renderRepliesList() }
			</li>
		);
	}
}

const ConnectedPostComment = connect(
	( state ) => ( {
		currentUser: getCurrentUser( state ),
		isLoggedIn: isUserLoggedIn( state ),
	} ),
	{ recordReaderTracksEvent, registerLastActionRequiresLogin }
)( PostComment );

export default ConnectedPostComment;
