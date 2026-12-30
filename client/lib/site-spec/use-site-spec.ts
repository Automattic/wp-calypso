import { createCalypsoAuthProvider } from '@automattic/agents-manager/src/auth/calypso-auth-provider';
import { useLocale } from '@automattic/i18n-utils';
import { useEffect } from 'react';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { loadSiteSpecScriptAndCSS, resetSiteSpecScriptState } from './script-loader';
import { getDefaultSiteSpecConfig, isSiteSpecEnabled, SiteSpecConfig } from './utils';

declare global {
	interface Window {
		SiteSpec?: {
			supportsExampleRun?: boolean;
			init: ( config: {
				container: string | HTMLElement;
				agentUrl?: string;
				agentId?: string;
				buildSiteUrl?: string;
				authProvider?: SiteSpecConfig[ 'authProvider' ];
				exampleRun?: SiteSpecConfig[ 'exampleRun' ];
				locale?: string;
				onMessage?: ( message: unknown ) => void;
				onSpecConfirm?: ( specData: unknown ) => void | Promise< void >;
				onError?: ( error: unknown ) => void;
			} ) => void;
		};
	}
}

/**
 * Track which containers we’ve initialized to avoid double-init.
 */
const initialized = new WeakSet< HTMLElement >();

function resolveContainer( target: string | HTMLElement ): HTMLElement | null {
	if ( typeof target === 'string' ) {
		return document.querySelector( target ) as HTMLElement | null;
	}
	return target ?? null;
}

type UseSiteSpecOptions = {
	container?: string | HTMLElement;
	onMessage?: ( message: unknown ) => void;
	onSpecConfirm?: ( specData: unknown ) => void | Promise< void >;
	onError?: ( error: unknown ) => void;
	siteSpecConfig?: SiteSpecConfig;
};

/**
 * Loads SiteSpec assets (CSS/JS) and initializes the widget once.
 * Cleans up global loader state on unmount.
 */
export function useSiteSpec( options: UseSiteSpecOptions = {} ) {
	const {
		container = '#site-spec-container',
		onMessage,
		onSpecConfirm,
		onError,
		siteSpecConfig,
	} = options;

	const locale = useLocale();
	const isLoggedIn = useSelector( isUserLoggedIn );

	useEffect( () => {
		// SSR/Non-browser guard
		if ( typeof window === 'undefined' || typeof document === 'undefined' ) {
			return;
		}

		if ( ! isSiteSpecEnabled() ) {
			return;
		}

		let containerEl: HTMLElement | null = null;
		let cancelled = false;

		loadSiteSpecScriptAndCSS()
			.then( () => {
				const config = siteSpecConfig || getDefaultSiteSpecConfig();
				if ( cancelled && config.exampleRun ) {
					return;
				}

				if ( ! window.SiteSpec?.init ) {
					throw new Error( 'SiteSpec init function is not available after loading.' );
				}

				if ( config.exampleRun && window.SiteSpec.supportsExampleRun !== true ) {
					return;
				}

				containerEl = resolveContainer( container );
				if ( ! containerEl ) {
					return;
				}

				// Idempotency: skip if we've already initialized this container
				// or if the app markup already exists.
				if ( initialized.has( containerEl ) || containerEl.querySelector( '.site-spec-app' ) ) {
					return;
				}

				window.SiteSpec.init( {
					container: containerEl,
					// Sign the widget's agent requests as the logged-in user so spec
					// sessions aren't anonymous (anonymous specs are only fetchable
					// for 60 minutes). Resolves without an Authorization header for
					// logged-out visitors, which is the expected initial state here:
					// the flow is a signup flow with builtin auth. That's also why
					// JWT failures are only reported when the user is logged in; a
					// logged-out token miss is normal, a logged-in one is a bug.
					// Before ...config so flow configs can override the default.
					authProvider: createCalypsoAuthProvider( undefined, {
						logWpcomJwtFailure: isLoggedIn,
					} ),
					...config,
					locale,
					...( onMessage ? { onMessage } : {} ),
					...( onSpecConfirm ? { onSpecConfirm } : {} ),
					...( onError ? { onError } : {} ),
				} );

				initialized.add( containerEl );
			} )
			.catch( ( error ) => {
				// Error is handled by the onError callback if provided
				// eslint-disable-next-line no-console
				console.warn( 'SiteSpec initialization failed:', error );
			} );

		return () => {
			cancelled = true;
			if ( containerEl ) {
				initialized.delete( containerEl );
			}
			// If the loader manages a global "loaded" flag, reset it so
			resetSiteSpecScriptState();
		};
		// Re-run only if the container target, handlers, locale, config, or
		// session state change.
	}, [ container, onMessage, onSpecConfirm, onError, locale, siteSpecConfig, isLoggedIn ] );
}
