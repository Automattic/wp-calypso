import { addQueryArgs } from '@wordpress/url';
import { PLANS_PRESALES_LAUNCHER_CONTEXT } from './constants';
import { getHelpCenterPopup } from './popup';
import { HelpCenterThunkProps } from './types';
import { getPersistedPreference } from './utils';

export function isHelpCenterShown() {
	return async ( { dispatch, select }: HelpCenterThunkProps ) => {
		// Nothing to restore in place when the Help Center opens in its own window.
		if ( getHelpCenterPopup() ) {
			dispatch( {
				type: 'HELP_CENTER_SET_SHOW',
				show: false,
			} as const );
			return;
		}

		if ( select.hasLoggedOutOdieChat() ) {
			// Presales reopens the saved conversation; other surfaces land on home.
			const options = select.getHelpCenterOptions();
			const isPresales = options?.launcherContext === PLANS_PRESALES_LAUNCHER_CONTEXT;
			const chat =
				isPresales && options?.loggedOutBotSlug
					? select.getLoggedOutOdieChat( options.loggedOutBotSlug )
					: undefined;
			let route = '/';
			if ( isPresales ) {
				route = chat
					? addQueryArgs( '/odie', {
							chatId: chat.odieId,
							sessionId: chat.sessionId,
							botSlug: chat.botSlug,
						} )
					: '/odie';
			}
			dispatch( {
				type: 'HELP_CENTER_SET_NAVIGATE_TO_ROUTE',
				route,
				coalesceParams: false,
			} as const );
			dispatch( {
				type: 'HELP_CENTER_SET_SHOW',
				show: true,
			} as const );
			return;
		}

		try {
			const helpCenterOpen = await getPersistedPreference( 'help_center_open' );

			// We only want to auto-open, we don't want to auto-close (and potentially overrule the user's action).
			// The same goes for an open or close that happened while the preference was loading: the block
			// editor, for example, closes the Help Center as it loads.
			if ( helpCenterOpen && typeof select.isHelpCenterShown() === 'undefined' ) {
				dispatch( {
					type: 'HELP_CENTER_SET_SHOW',
					show: true,
				} as const );
			}
		} catch {
			dispatch( {
				type: 'HELP_CENTER_SET_SHOW',
				show: false,
			} as const );
		}
	};
}

export function getHelpCenterRouterHistory() {
	return async ( { dispatch, select }: HelpCenterThunkProps ) => {
		const route = select.getNavigateToRoute()?.route;

		// Don't use the history from the preferences if route is defined to avoid a race condition between restoring
		// persisted data and setting the support doc data. Persisted values could overwrite freshly fetched data.
		if ( typeof route === 'undefined' ) {
			const routerHistory = await getPersistedPreference( 'help_center_router_history' );

			// We only want to auto-open, we don't want to auto-close (and potentially overrule the user's action).
			if ( routerHistory && typeof select.getNavigateToRoute()?.route === 'undefined' ) {
				dispatch( {
					type: 'HELP_CENTER_SET_HELP_CENTER_ROUTER_HISTORY',
					history: routerHistory,
				} as const );
			}
		}
	};
}

export function getIsMinimized() {
	return async ( { dispatch, select }: HelpCenterThunkProps ) => {
		const minimized = await getPersistedPreference( 'help_center_minimized' );

		// Like the open state, this only restores. A page can open the Help Center before the
		// Help Center knows the user, and that choice stands when the preference loads later.
		if ( minimized && typeof select.getIsMinimized() === 'undefined' ) {
			dispatch( {
				type: 'HELP_CENTER_SET_MINIMIZED',
				minimized: true,
			} as const );
		}
	};
}
