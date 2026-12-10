import { registerStore } from '@wordpress/data';
import { controls } from '@wordpress/data-controls';
import { registerPlugins } from '../plugins';
import { isE2ETest, isInSupportSession } from '../utils';
import { controls as wpcomRequestControls } from '../wpcom-request-controls';
import * as actions from './actions';
import { STORE_KEY } from './constants';
import reducer, { State } from './reducer';
import * as resolvers from './resolvers';
import * as selectors from './selectors';
export type { State };

let isRegistered = false;

export function register(): typeof STORE_KEY {
	const enabledPersistedOpenState = ! isE2ETest() && ! isInSupportSession();

	registerPlugins();

	if ( ! isRegistered ) {
		registerStore( STORE_KEY, {
			actions,
			reducer,
			controls: { ...controls, ...wpcomRequestControls },
			selectors,
			persist: [
				'message',
				'userDeclaredSite',
				'userDeclaredSiteUrl',
				'subject',
				'loggedOutOdieChat',
				'loggedOutOdieChats',
				// A reload reopens the Help Center on the chat it showed, which must stay in the
				// checkout support experiment's group. Opening it from anywhere else still clears it.
				'checkoutSupportVariation',
			],
			// Don't persist the open state for e2e users, because parallel tests will start interfering with each other.
			resolvers: enabledPersistedOpenState ? resolvers : undefined,
		} );

		isRegistered = true;
	}

	return STORE_KEY;
}

export { setHelpCenterAppId } from './utils';
export { getHelpCenterPopup, openHelpCenterPopup } from './popup';
export type { HelpCenterPopup } from './popup';
export {
	PLANS_PRESALES_LAUNCHER_CONTEXT,
	CHECKOUT_SUPPORT_VARIATIONS,
	HELP_CENTER_WINDOW_APP_ID,
} from './constants';
export type { CheckoutSupportVariation, HelpCenterSite } from './types';
