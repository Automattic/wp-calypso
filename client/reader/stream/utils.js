import moment from 'moment';
import { getStreamType } from 'calypso/reader/utils';

export const RECS_PER_BLOCK = 2;

/**
 * Check if two postKeys are for the same siteId or feedId
 * @param {Object} postKey1 First post key
 * @param {Object} postKey2 Second post key
 * @returns {boolean} Returns true if two postKeys are for the same siteId or feedId
 */
export function sameSite( postKey1, postKey2 ) {
	return (
		postKey1 &&
		postKey2 &&
		! postKey1.isRecommendationBlock &&
		! postKey2.isRecommendationBlock &&
		( ( postKey1.blogId && postKey1.blogId === postKey2.blogId ) ||
			( postKey1.feedId && postKey1.feedId === postKey2.feedId ) )
	);
}

export function sameDay( postKey1, postKey2 ) {
	return moment( postKey1.date ).isSame( postKey2.date, 'day' );
}

/**
 * Whether an item is the first one of its day in the stream. Skips blocks without a date, such as
 * recommendations.
 * @param {Array} items Stream items.
 * @param {number} index Position of the item to check.
 * @returns {boolean} True if the item has a date, and the last dated item before it is from another day.
 */
export function startsNewDay( items, index ) {
	const item = items[ index ];
	if ( ! item?.date ) {
		return false;
	}
	let previous = index - 1;
	while ( previous >= 0 && ! items[ previous ].date ) {
		previous--;
	}
	return previous < 0 || ! sameDay( items[ previous ], item );
}

/**
 * Whether a stream lists its posts by the date they were published. Others go by popularity, or by when
 * the reader liked or saved a post, so grouping them by day would be misleading.
 * @param {string} streamKey The stream's key.
 * @returns {boolean} True if the stream is in order of publish date.
 */
export function isOrderedByPublishDate( streamKey = '' ) {
	switch ( getStreamType( streamKey ) ) {
		case 'likes':
		case 'saved':
		case 'tag_popular':
		case 'recommendations_posts':
		case 'custom_recs_posts_with_images':
		case 'custom_recs_sites_with_images':
			return false;
		case 'discover':
			return ! /^discover:(recommended|freshly-pressed)/.test( streamKey );
		case 'search':
			return streamKey.startsWith( 'search:{"sort":"date"' );
		default:
			return true;
	}
}

export function sameXPost( postKey1, postKey2 ) {
	return (
		postKey1 &&
		postKey2 &&
		postKey1.xPostMetadata &&
		postKey2.xPostMetadata &&
		postKey1.xPostMetadata.blogId &&
		postKey1.xPostMetadata.blogId === postKey2.xPostMetadata.blogId &&
		postKey1.xPostMetadata.postId &&
		postKey1.xPostMetadata.postId === postKey2.xPostMetadata.postId
	);
}

export function injectRecommendations( posts, recs = [], itemsBetweenRecs ) {
	if ( ! recs || recs.length === 0 ) {
		return posts;
	}

	if ( posts.length < itemsBetweenRecs ) {
		return posts;
	}

	let recIndex = 0;

	return posts.flatMap( ( post, index ) => {
		if ( index && index % itemsBetweenRecs === 0 && recIndex < recs.length ) {
			const recBlock = {
				isRecommendationBlock: true,
				recommendations: recs.slice( recIndex, recIndex + RECS_PER_BLOCK ),
				index: recIndex,
			};
			recIndex += RECS_PER_BLOCK;
			return [ recBlock, post ];
		}
		return post;
	} );
}

const MIN_DISTANCE_BETWEEN_RECS = 4; // page size is 7, so one in the middle of every page and one on page boundries, sometimes
const MAX_DISTANCE_BETWEEN_RECS = 30;

export function getDistanceBetweenRecs( totalSubs ) {
	// the distance between recs changes based on how many subscriptions the user has.
	// We cap it at MAX_DISTANCE_BETWEEN_RECS.
	// It grows at the natural log of the number of subs, times a multiplier, offset by a constant.
	// This lets the distance between recs grow quickly as you add subs early on, and slow down as you
	// become a common user of the reader.
	if ( totalSubs <= 0 ) {
		// 0 means either we don't know yet, or the user actually has zero subs.
		// if a user has zero subs, we don't show posts at all, so just treat 0 as 'unknown' and
		// push recs to the max.
		return MAX_DISTANCE_BETWEEN_RECS;
	}

	return Math.min(
		Math.max( Math.floor( Math.log( totalSubs ) * Math.LOG2E * 5 - 6 ), MIN_DISTANCE_BETWEEN_RECS ),
		MAX_DISTANCE_BETWEEN_RECS
	);
}

const MIN_DISTANCE_BETWEEN_PROMPTS = 10;
const MAX_DISTANCE_BETWEEN_PROMPTS = 50;

export function getDistanceBetweenPrompts( totalSubs ) {
	// the distance between recs changes based on how many subscriptions the user has.
	// We cap it at MAX_DISTANCE_BETWEEN_PROMPTS.
	// It grows at the natural log of the number of subs, times a multiplier, offset by a constant.
	// This lets the distance between prompts grow quickly as you add subs early on, and slow down as you
	// become a common user of the reader.
	if ( totalSubs <= 0 ) {
		// 0 means either we don't know yet, or the user actually has zero subs.
		// if a user has zero subs, we don't show posts at all, so just treat 0 as 'unknown' and
		// push recs to the max.
		return MAX_DISTANCE_BETWEEN_PROMPTS;
	}

	return Math.min(
		Math.max(
			Math.floor( Math.log( totalSubs ) * Math.LOG2E * 7 - 3 ),
			MIN_DISTANCE_BETWEEN_PROMPTS
		),
		MAX_DISTANCE_BETWEEN_PROMPTS
	);
}

/**
 * Insert a single caller-rendered block (see Stream's `inStreamBlock` prop)
 * after `position` posts. If the stream is shorter than `position`, the block
 * goes last so it still shows on short streams.
 * @param {Array} posts Stream items.
 * @param {number} position How many posts should precede the block.
 * @returns {Array} Items with one `{ isCustomBlock: true, index: 0 }` entry.
 */
export function injectCustomBlock( posts, position ) {
	if ( ! posts || posts.length === 0 ) {
		return posts;
	}
	const at = Math.max( 0, Math.min( position, posts.length ) );
	const block = { isCustomBlock: true, index: 0 };
	return [ ...posts.slice( 0, at ), block, ...posts.slice( at ) ];
}

export function injectPrompts( posts, itemsBetweenPrompts ) {
	if ( posts.length < itemsBetweenPrompts ) {
		return posts;
	}

	let promptIndex = 0;

	return posts.flatMap( ( post, index ) => {
		if ( index && index % itemsBetweenPrompts === 0 ) {
			const promptBlock = {
				isPromptBlock: true,
				index: promptIndex,
			};
			promptIndex++;
			return [ promptBlock, post ];
		}
		return post;
	} );
}
