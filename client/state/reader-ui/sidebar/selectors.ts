import { getPreference } from 'calypso/state/preferences/selectors';
import { AppState } from 'calypso/types';
import { SIDEBAR_PREFERENCE_KEYS } from './constants';
import 'calypso/state/reader-ui/init';

export function getOpenOrganizations( state: AppState ): number[] {
	const preference = getPreference( state, SIDEBAR_PREFERENCE_KEYS.organizations );
	if ( Array.isArray( preference ) ) {
		return preference.filter( ( id ): id is number => typeof id === 'number' );
	}
	return state.readerUi?.sidebar?.openOrganizations ?? [];
}

/**
 * Whether or not a specific reader organization sidebar item is open.
 */
export function isOrganizationOpen( state: AppState, organizationId: number ): boolean {
	return getOpenOrganizations( state ).includes( organizationId );
}

/**
 * Whether or not following reader sidebar item is open.
 */
export function isFollowingOpen( state: AppState ): boolean {
	const preference = getPreference( state, SIDEBAR_PREFERENCE_KEYS.following );
	if ( typeof preference === 'boolean' ) {
		return preference;
	}
	return Boolean( state.readerUi?.sidebar?.isFollowingOpen );
}

/**
 * Whether or not social connections reader sidebar item is open.
 */
export function isConnectionsOpen( state: AppState ): boolean {
	const preference = getPreference( state, SIDEBAR_PREFERENCE_KEYS.connections );
	if ( typeof preference === 'boolean' ) {
		return preference;
	}
	return Boolean( state.readerUi?.sidebar?.isConnectionsOpen );
}

/**
 * Whether or not lists reader sidebar item is open.
 */
export function isListsOpen( state: AppState ): boolean {
	const preference = getPreference( state, SIDEBAR_PREFERENCE_KEYS.lists );
	if ( typeof preference === 'boolean' ) {
		return preference;
	}
	return Boolean( state.readerUi?.sidebar?.isListsOpen );
}

/**
 * Whether or not tags reader sidebar item is open.
 */
export function isTagsOpen( state: AppState ): boolean {
	const preference = getPreference( state, SIDEBAR_PREFERENCE_KEYS.tags );
	if ( typeof preference === 'boolean' ) {
		return preference;
	}
	return Boolean( state.readerUi?.sidebar?.isTagsOpen );
}

export function hasConnectionsOpenPreference( state: AppState ): boolean {
	return typeof getPreference( state, SIDEBAR_PREFERENCE_KEYS.connections ) === 'boolean';
}

export function hasListsOpenPreference( state: AppState ): boolean {
	return typeof getPreference( state, SIDEBAR_PREFERENCE_KEYS.lists ) === 'boolean';
}

export function hasTagsOpenPreference( state: AppState ): boolean {
	return typeof getPreference( state, SIDEBAR_PREFERENCE_KEYS.tags ) === 'boolean';
}

/**
 * Get the selected feed ID for the following (recent) stream.
 */
export function getSelectedRecentFeedId( state: AppState ): number | null {
	return state.readerUi.sidebar.selectedRecentSite;
}
