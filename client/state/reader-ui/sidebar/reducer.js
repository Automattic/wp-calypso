import {
	READER_SIDEBAR_CONNECTIONS_TOGGLE,
	READER_SIDEBAR_LISTS_TOGGLE,
	READER_SIDEBAR_TAGS_TOGGLE,
	READER_SIDEBAR_ORGANIZATIONS_TOGGLE,
	READER_SIDEBAR_FOLLOWING_TOGGLE,
	READER_SIDEBAR_SELECT_RECENT_SITE,
} from 'calypso/state/reader-ui/action-types';
import { combineReducers, withSchemaValidation } from 'calypso/state/utils';

const booleanSchema = { type: 'boolean' };
const organizationsSchema = {
	type: 'array',
	items: { type: 'number' },
};

export const isListsOpen = withSchemaValidation( booleanSchema, ( state = false, action ) => {
	switch ( action.type ) {
		case READER_SIDEBAR_LISTS_TOGGLE:
			return typeof action.isOpen === 'boolean' ? action.isOpen : ! state;
	}

	return state;
} );

export const isTagsOpen = withSchemaValidation( booleanSchema, ( state = false, action ) => {
	switch ( action.type ) {
		case READER_SIDEBAR_TAGS_TOGGLE:
			return typeof action.isOpen === 'boolean' ? action.isOpen : ! state;
	}

	return state;
} );

export const isFollowingOpen = withSchemaValidation( booleanSchema, ( state = false, action ) => {
	switch ( action.type ) {
		case READER_SIDEBAR_FOLLOWING_TOGGLE:
			return typeof action.isOpen === 'boolean' ? action.isOpen : ! state;
	}

	return state;
} );

export const isConnectionsOpen = withSchemaValidation( booleanSchema, ( state = false, action ) => {
	switch ( action.type ) {
		case READER_SIDEBAR_CONNECTIONS_TOGGLE:
			return typeof action.isOpen === 'boolean' ? action.isOpen : ! state;
	}

	return state;
} );

export const openOrganizations = withSchemaValidation(
	organizationsSchema,
	( state = [], action ) => {
		switch ( action.type ) {
			case READER_SIDEBAR_ORGANIZATIONS_TOGGLE: {
				if ( Array.isArray( action.openOrganizations ) ) {
					return action.openOrganizations;
				}
				const orgId = action.organizationId;
				return state.includes( orgId )
					? state.filter( ( id ) => id !== orgId )
					: [ ...state, orgId ];
			}
		}

		return state;
	}
);

export const selectedRecentSite = ( state = null, action ) => {
	switch ( action.type ) {
		case READER_SIDEBAR_SELECT_RECENT_SITE:
			return action.feedId;
	}

	return state;
};

export default combineReducers( {
	isListsOpen,
	isTagsOpen,
	isFollowingOpen,
	isConnectionsOpen,
	openOrganizations,
	selectedRecentSite,
} );
