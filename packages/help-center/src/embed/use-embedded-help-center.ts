import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { HELP_CENTER_STORE } from '../stores';
import { connectHelpCenterEmbedApp, isOriginOf, type HelpCenterEmbedApp } from './app';
import { getSupportDocLink } from './support-doc';
import type { HelpCenterEmbedContext, HelpCenterEmbedMode } from './protocol';
import type { HelpCenterSelect } from '@automattic/data-stores';

type Options = {
	mode: HelpCenterEmbedMode;
	/**
	 * Site the person asked for help from, when it loaded as one of theirs.
	 */
	site?: { URL?: string; options?: { admin_url?: string; unmapped_url?: string } } | null;
	/**
	 * Support doc a window opens on.
	 */
	link?: string | null;
};

type EmbeddedHelpCenter = {
	/**
	 * Whether the Help Center may render. A frame waits until it knows which site frames it.
	 */
	isReady: boolean;
	context: HelpCenterEmbedContext | undefined;
	handleClose: () => void;
};

/**
 * Keeps what a host says about itself to short plain text.
 */
function readContext( context: HelpCenterEmbedContext | undefined ): HelpCenterEmbedContext {
	const text = ( value: unknown ) =>
		typeof value === 'string' && value ? value.slice( 0, 500 ) : undefined;

	return {
		sectionName: text( context?.sectionName ),
		currentRoute: text( context?.currentRoute ),
	};
}

/**
 * Connects the Help Center's own page to the site that shows it, in a frame or in its own window.
 */
export function useEmbeddedHelpCenter( { mode, site, link }: Options ): EmbeddedHelpCenter {
	const [ isConnected, setIsConnected ] = useState( false );
	const [ context, setContext ] = useState< HelpCenterEmbedContext >();
	const appRef = useRef< HelpCenterEmbedApp | undefined >( undefined );
	const siteRef = useRef( site );
	siteRef.current = site;

	const { setShowHelpCenter, setShowSupportDoc } = useDispatch( HELP_CENTER_STORE );
	const { isShown, isMinimized, unreadCount } = useSelect( ( select ) => {
		const store = select( HELP_CENTER_STORE ) as HelpCenterSelect;
		return {
			isShown: store.isHelpCenterShown(),
			isMinimized: store.getIsMinimized(),
			unreadCount: store.getUnreadCount(),
		};
	}, [] );

	useEffect( () => {
		const app = connectHelpCenterEmbedApp( {
			mode,
			// The host only counts as the site the person asked for help from, and that site
			// only once it loaded as one of theirs.
			isHostAllowed( origin ) {
				const hostSite = siteRef.current;

				return (
					!! hostSite &&
					isOriginOf( origin, [
						hostSite.URL,
						hostSite.options?.admin_url,
						hostSite.options?.unmapped_url,
					] )
				);
			},
			onMessage( message ) {
				switch ( message.type ) {
					case 'hello':
						setIsConnected( true );
						setContext( readContext( message.context ) );
						break;
					case 'open': {
						// A site can open the Help Center or a support doc, and nothing else: a route
						// could start a chat or fill in a message.
						const doc = getSupportDocLink( message.intent?.link );

						if ( doc ) {
							setShowSupportDoc( doc );
						} else {
							setShowHelpCenter( true );
						}
						break;
					}
					case 'close':
						setShowHelpCenter( false, undefined, true );
						break;
				}
			},
		} );

		appRef.current = app;

		return () => {
			app.disconnect();
			appRef.current = undefined;
		};
	}, [ mode, setShowHelpCenter, setShowSupportDoc ] );

	useEffect( () => {
		// A frame opens when the host says so or its saved state does. A window is open from the start.
		if ( mode !== 'popup' ) {
			return;
		}

		const doc = getSupportDocLink( link );

		if ( doc ) {
			setShowSupportDoc( doc );
		} else {
			setShowHelpCenter( true );
		}
	}, [ mode, link, setShowHelpCenter, setShowSupportDoc ] );

	useEffect( () => {
		appRef.current?.setState( { shown: !! isShown, minimized: !! isMinimized, unreadCount } );
	}, [ isShown, isMinimized, unreadCount, isConnected ] );

	const handleClose = useCallback( () => {
		setShowHelpCenter( false, undefined, true );
		appRef.current?.close();
	}, [ setShowHelpCenter ] );

	return { isReady: mode === 'popup' || isConnected, context, handleClose };
}
