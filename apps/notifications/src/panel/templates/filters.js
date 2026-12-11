import { __ } from '@wordpress/i18n';
import { store } from '../state';
import getNoteIsRead from '../state/selectors/get-is-note-read';

// Tabs a host app adds to the base set, such as an offers tab. A local filter has `isLocal: true`:
// its notes come from the host (see `app/local-notes`), so it never asks the server for a list.
// It may also carry `useBadge`, a hook returning a count to show beside the tab's title.
const localFilters = {};

export const registerLocalFilter = ( filter ) => {
	localFilters[ filter.name ] = filter;
};

const getBaseFilters = () => ( {
	all: {
		name: 'all',
		index: 0,
		label: __( 'All' ),
		emptyMessage: __( 'No notifications yet.' ),
		emptyLinkMessage: __( 'Get active! Comment on posts from blogs you follow.' ),
		emptyLink: 'https://wordpress.com/reader/',
		query: null,
		filter: () => true,
	},
	unread: {
		name: 'unread',
		index: 1,
		label: __( 'Unread' ),
		emptyMessage: __( "You're all caught up!" ),
		emptyLinkMessage: __( 'Reignite the conversation: write a new post.' ),
		emptyLink: 'https://wordpress.com/post/',
		query: { unread: 1 },
		filter: ( note ) => ! getNoteIsRead( store.getState(), note ),
	},
	comments: {
		name: 'comments',
		index: 2,
		label: __( 'Comments' ),
		emptyMessage: __( 'No new comments yet!' ),
		emptyLinkMessage: __(
			'Join a conversation: search for blogs that share your interests in the Reader.'
		),
		emptyLink: 'https://wordpress.com/discover/search/',
		query: { type: 'comment' },
		filter: ( { type } ) => 'comment' === type,
	},
	follows: {
		name: 'follows',
		index: 3,
		label: __( 'Subscribers' ),
		emptyMessage: __( 'No new subscribers to report yet.' ),
		emptyLinkMessage: __( 'Get noticed: comment on posts you’ve read.' ),
		emptyLink: 'https://wordpress.com/activities/likes/',
		query: { type: 'follow' },
		filter: ( { type } ) => 'follow' === type,
	},
	likes: {
		name: 'likes',
		index: 4,
		label: __( 'Likes' ),
		emptyMessage: __( 'No new likes to show yet.' ),
		emptyLinkMessage: __( 'Get noticed: comment on posts you‘ve read.' ),
		emptyLink: 'https://wordpress.com/activities/likes/',
		query: { type: 'like,comment_like' },
		filter: ( { type } ) => 'comment_like' === type || 'like' === type,
	},
} );

export const getFilters = () => ( { ...getBaseFilters(), ...localFilters } );
