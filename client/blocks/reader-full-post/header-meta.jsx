import { TimeSince } from '@automattic/components';
import PropTypes from 'prop-types';
import ReaderAuthorLink from 'calypso/blocks/reader-author-link';
import ReaderSiteStreamLink from 'calypso/blocks/reader-site-stream-link';
import UserAvatar from 'calypso/blocks/user-avatar';
import { AuthorAchievementBadges } from 'calypso/reader/components/achievements/author-achievement-badges';
import { useFeedQuery } from 'calypso/reader/data/feed';
import { useAuthorAvatar } from 'calypso/reader/data/user-profile/use-author-avatar';
import { getBylineNames, getPostIcon } from 'calypso/reader/get-helpers';
import { getStreamUrl } from 'calypso/reader/route';

const ReaderFullPostHeaderMeta = ( { post, author, siteName, feedId, siteId } ) => {
	const streamUrl = getStreamUrl( feedId, siteId );
	const { data: feed } = useFeedQuery( feedId );
	const { showAuthor, siteLabel } = getBylineNames( {
		author,
		siteName,
		siteUrl: post.site_URL,
	} );
	const avatarUrl =
		useAuthorAvatar( author ) || getPostIcon( post ) || feed?.site_icon || feed?.image;
	return (
		<div className="reader-full-post__header-meta-wrapper">
			<UserAvatar user={ { ...author, avatar_URL: avatarUrl } } size={ 40 } />
			<div className="reader-full-post__header-meta-info">
				<div className="reader-full-post__header-meta-line-1">
					{ showAuthor && (
						<ReaderAuthorLink
							className="reader-full-post__header-meta-author"
							author={ author }
							siteUrl={ streamUrl }
							post={ post }
						>
							{ author.name }
						</ReaderAuthorLink>
					) }
					{ showAuthor && (
						<AuthorAchievementBadges authorLogin={ author?.wpcom_login } size="small" />
					) }
					{ showAuthor && post.date && (
						<span className="reader-full-post__header-meta-separator"> • </span>
					) }
					{ post.date && (
						<span className="reader-full-post__header-meta-date">
							<span className="reader-full-post__header-meta-date-text">
								<TimeSince date={ post.date } />
							</span>
						</span>
					) }
				</div>
				<div className="reader-full-post__header-meta-line-2">
					{ siteName && (
						<ReaderSiteStreamLink
							className="reader-full-post__header-meta-site-link"
							feedId={ feedId }
							siteId={ siteId }
							post={ post }
						>
							{ siteLabel }
						</ReaderSiteStreamLink>
					) }
				</div>
			</div>
		</div>
	);
};

ReaderFullPostHeaderMeta.propTypes = {
	post: PropTypes.object.isRequired,
	author: PropTypes.object,
	siteName: PropTypes.string,
	feedId: PropTypes.number,
	siteId: PropTypes.number,
};

export default ReaderFullPostHeaderMeta;
