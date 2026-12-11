import { useCallback } from 'react';
import { useDispatch } from 'calypso/state';
import { redirectToLogout } from 'calypso/state/current-user/actions';

/**
 * Returns the `logOut` a Calypso host gives checkout (see
 * `useCheckoutLogOut()`): it clears Calypso's stored user data, logs the buyer
 * out and then sends them to `redirectTo`.
 */
export function useCalypsoCheckoutLogOut(): ( redirectTo: string ) => void {
	const reduxDispatch = useDispatch();
	return useCallback(
		( redirectTo: string ) => reduxDispatch( redirectToLogout( redirectTo ) ),
		[ reduxDispatch ]
	);
}
