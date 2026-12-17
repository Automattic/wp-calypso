import { useEffect, useState } from 'react';

const settingsPath = /^(?:https?:\/\/[^/]+)?\/me\/security\/social-logins?\/?$/;

function isChatGPTCallback( pathname: string, params: URLSearchParams ) {
	return settingsPath.test( pathname ) && params.getAll( 'service' ).includes( 'chatgpt' );
}

export function stripChatGPTSettingsCallback( path: string ) {
	const [ pathname, query ] = path.split( /[?#]/, 2 );
	if ( ! query ) {
		return path;
	}
	const params = new URLSearchParams( query );
	if ( isChatGPTCallback( pathname, params ) ) {
		return pathname;
	}
	const redirect = params.get( 'redirect_to' );
	if ( redirect && pathname.startsWith( '/log-in' ) ) {
		const [ target, search ] = redirect.split( /[?#]/, 2 );
		if ( isChatGPTCallback( target, new URLSearchParams( search ) ) ) {
			return pathname;
		}
	}
	return path;
}

let pending: { pathname: string; code: string; state: string; error: string } | undefined;

// Capture before auth redirects, page views and router initialization. An expired
// session returns to clean settings after login and requires a fresh Connect.
export function captureChatGPTSettingsCallback() {
	pending = undefined;
	const { pathname, search } = window.location;
	if ( ! settingsPath.test( pathname ) ) {
		return;
	}
	const params = new URLSearchParams( search );
	if ( ! isChatGPTCallback( pathname, params ) ) {
		return;
	}
	const historyState = window.history.state;
	window.history.replaceState(
		historyState?.path ? { ...historyState, path: pathname } : historyState,
		'',
		pathname
	);
	const valid = [ 'service', 'code', 'state' ].every(
		( key ) => params.getAll( key ).length === 1
	);
	pending = {
		pathname,
		code: params.get( 'code' ) || '',
		state: params.get( 'state' ) || '',
		error: ! valid || params.has( 'error' ) ? 'invalid_callback' : '',
	};
}

// Whether this page load is a return from ChatGPT. Read it before the row's button handles it.
export function hasChatGPTSettingsCallback() {
	return pending?.pathname === window.location.pathname;
}

export function useChatGPTSettingsCallback( enabled: boolean ) {
	const [ callback ] = useState( () =>
		enabled && pending?.pathname === window.location.pathname ? pending : undefined
	);
	useEffect( () => {
		if ( enabled && pending === callback ) {
			pending = undefined;
		}
	}, [ enabled, callback ] );
	return callback;
}
