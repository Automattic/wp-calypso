import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { HELP_CENTER_STORE } from '../stores';
import { connectHelpCenterEmbedApp, isOriginOf, type HelpCenterEmbedApp } from './app';
import {
	DRAG_HANDLE_SELECTOR,
	type HelpCenterEmbedContext,
	type HelpCenterEmbedMode,
} from './protocol';
import { getSupportDocLink } from './support-doc';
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

	useEffect( () => {
		// The panel moves itself. A frame is moved by its page, which needs to know where the handle is.
		if ( mode !== 'iframe' ) {
			return;
		}

		if ( ! isShown || isMinimized ) {
			appRef.current?.setDragHandle( undefined );
			return;
		}

		let frame = 0;
		const measure = () => {
			const rect = document.querySelector( DRAG_HANDLE_SELECTOR )?.getBoundingClientRect();

			appRef.current?.setDragHandle(
				rect?.width
					? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
					: undefined
			);
		};
		const schedule = () => {
			window.cancelAnimationFrame( frame );
			frame = window.requestAnimationFrame( measure );
		};
		// The header changes with the screen the Help Center shows, such as when a back button appears.
		const mutations = new MutationObserver( schedule );
		// The frame has no size until its page shows it, which is after the Help Center opens in it.
		const sizes = new ResizeObserver( schedule );

		mutations.observe( document.body, { childList: true, subtree: true } );
		sizes.observe( document.documentElement );
		schedule();

		return () => {
			window.cancelAnimationFrame( frame );
			mutations.disconnect();
			sizes.disconnect();
		};
	}, [ mode, isShown, isMinimized, isConnected ] );

	const handleClose = useCallback( () => {
		setShowHelpCenter( false, undefined, true );
		appRef.current?.close();
	}, [ setShowHelpCenter ] );

	return { isReady: mode === 'popup' || isConnected, context, handleClose };
}
