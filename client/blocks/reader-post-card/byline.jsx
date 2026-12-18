import { TimeSince } from '@automattic/components';
import { debounce } from '@wordpress/compose';
import clsx from 'clsx';
import PropTypes from 'prop-types';
import { Component, createRef } from 'react';
import ReaderAuthorLink from 'calypso/blocks/reader-author-link';
import ReaderSiteStreamLink from 'calypso/blocks/reader-site-stream-link';
import { SiteIcon } from 'calypso/blocks/site-icon';
import { getBylineNames, getPostIcon, getSiteName } from 'calypso/reader/get-helpers';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import { getStreamUrl } from 'calypso/reader/route';
import { getPermalinkClickHandlers } from 'calypso/reader/stats';
import { BylineLayout } from './byline-layout';
import { StreamPostIcon } from './stream-post';
import UnreadIndicator from './unread-indicator';

class PostByline extends Component {
	static propTypes = {
		post: PropTypes.object.isRequired,
		site: PropTypes.object,
		feed: PropTypes.object,
		showSiteName: PropTypes.bool,
		showAvatar: PropTypes.bool,
		inline: PropTypes.bool,
		compact: PropTypes.bool,
		postOptions: PropTypes.node,
		showBylineSecondarySiteLink: PropTypes.bool,
		isUnread: PropTypes.bool,
	};

	static defaultProps = {
		showAvatar: true,
		showBylineSecondarySiteLink: true,
	};

	constructor( props ) {
		super( props );
		this.secondaryBylineRef = createRef();
		this.organizeBullets = this.organizeBullets.bind( this );
		this.debouncedOrganizeBullets = debounce( this.organizeBullets, 100 );
	}

	/**
	 * Goes through items in the secondary byline ref and compares their height to determine whether
	 * or not to hide the bullet separator.
	 */
	organizeBullets() {
		// Query all items in the secondary byline, as well as the bullets between them.
		const secondaryItems =
			this.secondaryBylineRef.current?.querySelectorAll(
				'.reader-post-card__byline-secondary-item'
			) || [];
		const bullets =
			this.secondaryBylineRef.current?.querySelectorAll(
				'.reader-post-card__byline-secondary-bullet'
			) || [];

		// Go through all the items to determine if the corresponding bullets should be shown.
		let lastItem;
		secondaryItems.forEach( ( item, index ) => {
			// We cant compare heights unless we have a lastItem set.
			if ( ! lastItem ) {
				lastItem = item;
				return;
			}
			// This should always exist given the elements below, but lets do a safe return if not.
			if ( ! bullets[ index - 1 ] ) {
				return;
			}

			// If the items arent at the same vertical position, hide the bullet.
			if ( item.offsetTop !== lastItem.offsetTop ) {
				bullets[ index - 1 ].style.visibility = 'hidden';
			} else {
				// Otherwise, reset the inline style.
				bullets[ index - 1 ].removeAttribute( 'style' );
			}
			// Prepare for next iteration.
			lastItem = item;
		} );
	}

	componentDidMount() {
		if ( this.props.inline ) {
			return;
		}
		this.organizeBullets();
		window.addEventListener( 'resize', this.debouncedOrganizeBullets );
	}

	componentWillUnmount() {
		window.removeEventListener( 'resize', this.debouncedOrganizeBullets );
	}

	componentDidUpdate() {
		if ( ! this.props.inline ) {
			this.organizeBullets();
		}
	}

	render() {
		const {
			post,
			site,
			feed,
			showSiteName,
			showAvatar,
			inline,
			compact,
			postOptions,
			showBylineSecondarySiteLink,
			isUnread,
		} = this.props;
		const feedId = feed ? feed.feed_ID : post?.feed_ID;
		const feedIcon = feed ? ( feed.site_icon ?? feed.image ) : null;
		const siteId = site?.ID;
		const siteSlug = site?.slug;
		const siteUrl = site?.URL;
		const siteName = getSiteName( { site, feed, post } );
		const { showAuthor, siteLabel } = inline
			? getBylineNames( { author: post.author, siteName, siteUrl: post.site_URL } )
			: { showAuthor: !! post.author?.name, siteLabel: siteName };
		const shouldDisplayAuthor = showAuthor && ! isAuthorNameBlocked( post.author.name );
		const streamUrl = getStreamUrl( feedId, siteId );
		const icon = feedIcon || site?.icon?.img || ( inline ? getPostIcon( post ) : undefined );

		// Use the siteName if not showing it elsewhere, otherwise use the slug.
		const bylineSiteName = ! showSiteName ? siteName : siteSlug;
		const showDate = !! ( post.date && post.URL );
		const showSecondarySiteLink = ! inline && showBylineSecondarySiteLink && !! bylineSiteName;

		const avatar =
			inline && ! icon ? (
				<StreamPostIcon author={ post.author } href={ streamUrl } size={ 40 } title={ siteName } />
			) : (
				<SiteIcon
					iconUrl={ icon }
					href={ streamUrl }
					size={ 40 }
					title={ inline ? siteName : undefined }
				/>
			);

		return (
			<BylineLayout
				icon={
					<>
						{ isUnread && <UnreadIndicator /> }
						{ showAvatar && avatar }
					</>
				}
				site={
					showSiteName &&
					! compact && (
						<ReaderSiteStreamLink
							className="reader-post-card__site reader-post-card__link"
							feedId={ feedId }
							siteId={ siteId }
							post={ post }
						>
							{ siteLabel }
						</ReaderSiteStreamLink>
					)
				}
				secondaryRef={ this.secondaryBylineRef }
				options={ ! compact && postOptions }
			>
				{ shouldDisplayAuthor && (
					<ReaderAuthorLink
						className={ clsx( 'reader-post-card__byline-secondary-item', {
							'is-named-like-site': siteLabel !== siteName,
						} ) }
						author={ post.author }
						siteUrl={ streamUrl }
						post={ post }
					>
						{ post.author.name }
					</ReaderAuthorLink>
				) }
				{ showSecondarySiteLink && (
					<a
						className="reader-post-card__byline-secondary-item"
						{ ...getPermalinkClickHandlers( 'stub_url_card', post ) }
						href={ siteUrl }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ bylineSiteName }
					</a>
				) }
				{ showDate && (
					<a
						className="reader-post-card__byline-secondary-item"
						{ ...getPermalinkClickHandlers( 'timestamp_card', post ) }
						href={ post.URL }
						target="_blank"
						rel="noopener noreferrer"
					>
						<TimeSince date={ post.date } />
					</a>
				) }
			</BylineLayout>
		);
	}
}

export default PostByline;
