import { apiFetch } from '@wordpress/data-controls';
import { canAccessWpcomApis } from '../wpcom-request';
import { wpcomRequest } from '../wpcom-request-controls';
import {
	setIsDocked,
	setIsMinimized,
	setIsOpen,
	setIsLoading,
	setHasLoaded,
	setFloatingPosition,
	setIsWebMcpDisabled,
} from './actions';
import type { APIFetchOptions } from '../shared-types';

type AgentsManagerStateResponse = {
	agents_manager_open?: boolean;
	agents_manager_docked?: boolean;
	agents_manager_minimized?: boolean;
	agents_manager_floating_position?: 'left' | 'right';
	'agents-manager-webmcp-disabled'?: boolean;
};

export function* getAgentsManagerState( shouldUsePersistedState: () => boolean ) {
	if ( ! shouldUsePersistedState() ) {
		yield setHasLoaded( true );
		return;
	}

	yield setIsLoading( true );
	try {
		const isFromWpcom = canAccessWpcomApis();
		const state: AgentsManagerStateResponse = isFromWpcom
			? yield wpcomRequest( {
					path: '/agents-manager/state',
					apiNamespace: 'wpcom/v2',
				} )
			: yield apiFetch( {
					global: true,
					path: '/agents-manager/open-state',
				} as APIFetchOptions );

		if ( typeof state.agents_manager_docked === 'boolean' ) {
			yield setIsDocked( state.agents_manager_docked, false );
		}

		if ( typeof state.agents_manager_minimized === 'boolean' ) {
			yield setIsMinimized( state.agents_manager_minimized, false );
		}

		if (
			state.agents_manager_floating_position === 'left' ||
			state.agents_manager_floating_position === 'right'
		) {
			yield setFloatingPosition( state.agents_manager_floating_position, false );
		}

		// An older Jetpack drops the setting, so the tools stay off there until it updates.
		yield setIsWebMcpDisabled( state[ 'agents-manager-webmcp-disabled' ] ?? ! isFromWpcom );

		// We only want to auto-open, we don't want to auto-close (and potentially overrule the user's action).
		if ( state.agents_manager_open ) {
			yield setIsOpen( true, false );
		}
	} catch {
		// Without the user's choice, the WebMCP site tools stay off.
		yield setIsWebMcpDisabled( true );
	} finally {
		yield setIsLoading( false );
		yield setHasLoaded( true );
	}
}
