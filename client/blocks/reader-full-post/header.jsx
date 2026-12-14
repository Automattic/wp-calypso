import { Gridicon, ExternalLink, TimeSince } from '@automattic/components';
import { formatNumberCompact } from '@automattic/number-formatters';
import clsx from 'clsx';
import { translate } from 'i18n-calypso';
import PropTypes from 'prop-types';
import ReaderAuthorLink from 'calypso/blocks/reader-author-link';
import ReaderSiteStreamLink from 'calypso/blocks/reader-site-stream-link';
import AutoDirection from 'calypso/components/auto-direction';
import { areEqualIgnoringWhitespaceAndCase } from 'calypso/lib/string';
import { getPostIcon, getSiteDomain } from 'calypso/reader/get-helpers';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import { getStreamUrl } from 'calypso/reader/route';
import { getPermalinkClickHandlers } from 'calypso/reader/stats';
import ReaderFullPostHeaderMeta from './header-meta';
import ReaderFullPostHeaderPlaceholder from './placeholders/header';

const ReaderFullPostHeader = ( {
	post,
	layout = 'default',
	author,
	siteName,
	followCount,
	feedId,
	siteId,
	tags,
} ) => {
	const classes = {
		'reader-full-post__header': true,
		'reader-full-post__header--recent': layout === 'recent',
	};
	if ( ! post.title || post.title.trim().length < 1 ) {
		classes[ 'is-missing-title' ] = true;
	}

	if ( ! post || post._state === 'pending' ) {
		return <ReaderFullPostHeaderPlaceholder />;
	}

	const isDefaultLayout = layout === 'default';
	const iconSrc = getPostIcon( post );
	const displaySiteName = siteName;
	const namesMatch =
		!! author?.name &&
		areEqualIgnoringWhitespaceAndCase( String( siteName ), String( author.name ) );
	const siteDomain =
		namesMatch && author.wpcom_login && ! isAuthorNameBlocked( author.name )
			? getSiteDomain( { site: { URL: post.site_URL } } )
			: undefined;
	const showSiteDomain =
		!! siteDomain && siteDomain.toLowerCase() !== author.name.trim().toLowerCase();
	const showAuthorLink = !! author?.name && ( ! namesMatch || showSiteDomain );
	const siteLinkLabel = showSiteDomain ? siteDomain : siteName;

	/* eslint-disable react/jsx-no-target-blank */
	return (
		<div className={ clsx( classes ) }>
			{ layout === 'recent' && (
				<div className="reader-full-post__header-site-icon">
					<ReaderSiteStreamLink
						className="reader-full-post__header-site-icon-link"
						feedId={ post.feed_ID }
						siteId={ post.blog_ID }
						post={ post }
					>
						{ iconSrc ? (
							<img
								src={ iconSrc }
								alt={ displaySiteName }
								className="reader-full-post__site-icon"
							/>
						) : (
							<Gridicon
								icon="globe"
								size={ 24 }
								className="reader-full-post__site-icon is-missing-icon"
							/>
						) }
					</ReaderSiteStreamLink>
				</div>
			) }
			{ post.title ? (
				<AutoDirection>
					<h1 className="reader-full-post__header-title">
						<ExternalLink
							className="reader-full-post__header-title-link"
							href={ post.URL }
							target="_blank"
							{ ...getPermalinkClickHandlers( 'full_post_title', post ) }
						>
							{ post.title }
						</ExternalLink>
					</h1>
				</AutoDirection>
			) : null }
			{ isDefaultLayout && (
				<div className="reader-full-post__header-meta-and-tags">
					<ReaderFullPostHeaderMeta
						post={ post }
						author={ author }
						siteName={ siteName }
						feedId={ feedId }
						siteId={ siteId }
					/>
					{ tags && <div className="reader-full-post__header-tags">{ tags }</div> }
				</div>
			) }
			{ layout === 'recent' && (
				<div className="reader-full-post__header-meta">
					{ displaySiteName && (
						<span className="reader-full-post__header-site-name">
							<ReaderSiteStreamLink
								className="reader-full-post__header-site-name-link"
								feedId={ post.feed_ID }
								siteId={ post.blog_ID }
								post={ post }
							>
								{ siteLinkLabel }
							</ReaderSiteStreamLink>
						</span>
					) }
					{ showAuthorLink && (
						<ReaderAuthorLink
							className="reader-full-post__header-author-link"
							author={ author }
							siteUrl={ getStreamUrl( feedId, siteId ) }
							post={ post }
						>
							{ author.name }
						</ReaderAuthorLink>
					) }
					{ followCount && (
						<span className="reader-full-post__header-follow-count">
							{ translate( '%(followCount)s subscriber', '%(followCount)s subscribers', {
								count: followCount,
								args: {
									followCount: formatNumberCompact( followCount ),
								},
							} ) }
						</span>
					) }
					{ post.date && (
						<span className="reader-full-post__header-date">
							<a
								className="reader-full-post__header-date-link"
								{ ...getPermalinkClickHandlers( 'timestamp_full_post', post ) }
								href={ post.URL }
								target="_blank"
								rel="noopener noreferrer"
							>
								<TimeSince date={ post.date } />
							</a>
						</span>
					) }
				</div>
			) }
		</div>
	);
	/* eslint-enable react/jsx-no-target-blank */
};

ReaderFullPostHeader.propTypes = {
	post: PropTypes.object.isRequired,
	children: PropTypes.node,
	layout: PropTypes.oneOf( [ 'default', 'recent' ] ),
	author: PropTypes.object,
	siteName: PropTypes.string,
	followCount: PropTypes.number,
	feedId: PropTypes.number,
	siteId: PropTypes.number,
	tags: PropTypes.node,
};

export default ReaderFullPostHeader;
