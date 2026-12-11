import { recordAction, recordGaEvent, recordTrack } from 'calypso/reader/stats';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { savePreference, setPreference } from 'calypso/state/preferences/actions';
import { hasReceivedRemotePreferences } from 'calypso/state/preferences/selectors';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import {
	READER_SIDEBAR_CONNECTIONS_TOGGLE,
	READER_SIDEBAR_LISTS_TOGGLE,
	READER_SIDEBAR_TAGS_TOGGLE,
	READER_SIDEBAR_ORGANIZATIONS_TOGGLE,
	READER_SIDEBAR_FOLLOWING_TOGGLE,
	READER_SIDEBAR_SELECT_RECENT_SITE,
} from 'calypso/state/reader-ui/action-types';
import { SIDEBAR_PREFERENCE_KEYS } from './constants';
import {
	getOpenOrganizations,
	isConnectionsOpen,
	isFollowingOpen,
	isListsOpen,
	isTagsOpen,
} from './selectors';

import 'calypso/state/reader-ui/init';

const saveQueues = new WeakMap();

function getSaveQueue( dispatch ) {
	let queue = saveQueues.get( dispatch );
	if ( ! queue ) {
		queue = {
			pending: new Map(),
			chain: Promise.resolve(),
		};
		saveQueues.set( dispatch, queue );
	}
	return queue;
}

// Serialize sidebar preference writes per store so rapid toggles never let an
// earlier /me/preferences response overwrite or clear a newer pending toggle.
function persistSidebarPreference( dispatch, getState, key, value ) {
	if ( ! getCurrentUserId( getState() ) ) {
		return;
	}

	const queue = getSaveQueue( dispatch );
	dispatch( setPreference( key, value ) );
	queue.pending.set( key, value );

	const flush = async () => {
		while ( queue.pending.size > 0 ) {
			const [ nextKey, nextValue ] = queue.pending.entries().next().value;
			queue.pending.delete( nextKey );
			await dispatch( savePreference( nextKey, nextValue ) );
			if ( queue.pending.has( nextKey ) ) {
				dispatch( setPreference( nextKey, queue.pending.get( nextKey ) ) );
			}
		}
	};

	queue.chain = queue.chain.then( flush, flush );
	return queue.chain;
}

export function openReaderSidebarConnections() {
	return {
		type: READER_SIDEBAR_CONNECTIONS_TOGGLE,
		isOpen: true,
	};
}

export function openReaderSidebarLists() {
	return {
		type: READER_SIDEBAR_LISTS_TOGGLE,
		isOpen: true,
	};
}

export function openReaderSidebarTags() {
	return {
		type: READER_SIDEBAR_TAGS_TOGGLE,
		isOpen: true,
	};
}

export function toggleReaderSidebarLists() {
	recordAction( 'sidebar_toggle_lists_menu' );
	recordGaEvent( 'Toggle Lists Menu' );
	recordTrack( 'calypso_reader_sidebar_list_toggle' );
	return ( dispatch, getState ) => {
		const isOpen = ! isListsOpen( getState() );
		dispatch( {
			type: READER_SIDEBAR_LISTS_TOGGLE,
			isOpen,
		} );
		return persistSidebarPreference( dispatch, getState, SIDEBAR_PREFERENCE_KEYS.lists, isOpen );
	};
}

export function toggleReaderSidebarTags() {
	recordAction( 'sidebar_toggle_tags_menu' );
	recordGaEvent( 'Toggle Tags Menu' );
	recordTrack( 'calypso_reader_sidebar_tags_toggle' );
	return ( dispatch, getState ) => {
		const isOpen = ! isTagsOpen( getState() );
		dispatch( {
			type: READER_SIDEBAR_TAGS_TOGGLE,
			isOpen,
		} );
		return persistSidebarPreference( dispatch, getState, SIDEBAR_PREFERENCE_KEYS.tags, isOpen );
	};
}

export function toggleReaderSidebarOrganization( { organizationId } ) {
	recordAction( 'sidebar_toggle_organization_menu' );
	recordGaEvent( 'Toggle Organizations Menu' );
	recordTrack( 'calypso_reader_sidebar_organization_toggle' );
	return ( dispatch, getState ) => {
		const current = getOpenOrganizations( getState() );
		const next = current.includes( organizationId )
			? current.filter( ( id ) => id !== organizationId )
			: [ ...current, organizationId ];
		dispatch( {
			type: READER_SIDEBAR_ORGANIZATIONS_TOGGLE,
			organizationId,
			openOrganizations: next,
		} );
		// Wait until remote preferences have loaded before writing the shared array
		// so an early toggle on a fresh device cannot wipe out other open orgs.
		if ( ! hasReceivedRemotePreferences( getState() ) ) {
			return;
		}
		return persistSidebarPreference(
			dispatch,
			getState,
			SIDEBAR_PREFERENCE_KEYS.organizations,
			next
		);
	};
}

export function toggleReaderSidebarFollowing() {
	recordAction( 'sidebar_toggle_following_menu' );
	recordGaEvent( 'Toggle Following Menu' );
	recordTrack( 'calypso_reader_sidebar_following_toggle' );
	return ( dispatch, getState ) => {
		const isOpen = ! isFollowingOpen( getState() );
		dispatch( {
			type: READER_SIDEBAR_FOLLOWING_TOGGLE,
			isOpen,
		} );
		return persistSidebarPreference(
			dispatch,
			getState,
			SIDEBAR_PREFERENCE_KEYS.following,
			isOpen
		);
	};
}

export function toggleReaderSidebarConnections() {
	return ( dispatch, getState ) => {
		dispatch( recordReaderTracksEvent( 'calypso_reader_sidebar_connections_toggle' ) );
		const isOpen = ! isConnectionsOpen( getState() );
		dispatch( {
			type: READER_SIDEBAR_CONNECTIONS_TOGGLE,
			isOpen,
		} );
		return persistSidebarPreference(
			dispatch,
			getState,
			SIDEBAR_PREFERENCE_KEYS.connections,
			isOpen
		);
	};
}

/**
 * Creates a dispatchable action that reflects the site selected in the Recent sidebar section.
 * @param {Object} params - The parameters for selecting a recent site.
 * @param {number|null} params.feedId - The ID of the feed to select.
 * @returns The action object to dispatch.
 */
export function selectSidebarRecentSite( { feedId } ) {
	return {
		type: READER_SIDEBAR_SELECT_RECENT_SITE,
		feedId,
	};
}
