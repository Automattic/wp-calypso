import { HelpCenter } from '@automattic/data-stores';
import {
	connectHelpCenterEmbedApp,
	isOriginOf,
	type HelpCenterEmbedApp,
} from '@automattic/help-center/src/embed/app';
import {
	getEmbedMode,
	type HelpCenterEmbedContext,
	type HelpCenterEmbedMode,
} from '@automattic/help-center/src/embed/protocol';
import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { isRequestingSite } from 'calypso/state/sites/selectors';
import getSite from 'calypso/state/sites/selectors/get-site';
import { getSupportDocLink } from './utils';
import type { HelpCenterSelect } from '@automattic/data-stores';
import type { AppState } from 'calypso/types';

const HELP_CENTER_STORE = HelpCenter.register();

type EmbeddedHelpCenter = {
	mode: HelpCenterEmbedMode | undefined;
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
 * @param isEmbedded Whether this is that page.
 */
export function useEmbeddedHelpCenter( isEmbedded: boolean ): EmbeddedHelpCenter {
	const mode = isEmbedded ? getEmbedMode() : undefined;
	const urlSiteId = isEmbedded
		? Number( new URLSearchParams( window.location.search ).get( 'siteId' ) ) || undefined
		: undefined;
	const site = useSelector( ( state: AppState ) => getSite( state, urlSiteId ) );
	const siteRef = useRef( site );
	siteRef.current = site;

	// Once the request for the site is over without it, it isn't one of the person's.
	const isLoadingSite = useSelector(
		( state: AppState ) => !! urlSiteId && isRequestingSite( state, urlSiteId )
	);
	const hasRequestedSiteRef = useRef( false );
	hasRequestedSiteRef.current = hasRequestedSiteRef.current || isLoadingSite;
	const isSiteMissing = ! site && ! isLoadingSite && ( ! urlSiteId || hasRequestedSiteRef.current );
	const isSiteMissingRef = useRef( isSiteMissing );
	isSiteMissingRef.current = isSiteMissing;

	const [ isConnected, setIsConnected ] = useState( false );
	const [ context, setContext ] = useState< HelpCenterEmbedContext >();
	const appRef = useRef< HelpCenterEmbedApp | undefined >( undefined );

	const { setShowHelpCenter, setShowSupportDoc } = useDispatch( HELP_CENTER_STORE );
	const { isMinimized, unreadCount } = useSelect( ( select ) => {
		const store = select( HELP_CENTER_STORE ) as HelpCenterSelect;
		return { isMinimized: store.getIsMinimized(), unreadCount: store.getUnreadCount() };
	}, [] );

	useEffect( () => {
		if ( ! mode ) {
			return;
		}

		const app = connectHelpCenterEmbedApp( {
			mode,
			// The host only counts as the site the person asked for help from, once that site
			// loaded as one of theirs.
			isHostAllowed( origin ) {
				const hostSite = siteRef.current;

				if ( ! hostSite ) {
					return isSiteMissingRef.current ? false : undefined;
				}

				return isOriginOf( origin, [
					hostSite.URL,
					hostSite.options?.admin_url,
					hostSite.options?.unmapped_url,
				] );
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
						const link = getSupportDocLink( message.intent?.link );

						if ( link ) {
							setShowSupportDoc( link );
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

	const siteId = site?.ID;
	useEffect( () => {
		// The host said hello before the site loaded or failed to, and went unanswered.
		if ( siteId || isSiteMissing ) {
			appRef.current?.announce();
		}
	}, [ siteId, isSiteMissing ] );

	useEffect( () => {
		appRef.current?.setState( { minimized: !! isMinimized, unreadCount } );
	}, [ isMinimized, unreadCount, isConnected ] );

	const handleClose = useCallback( () => {
		setShowHelpCenter( false, undefined, true );
		appRef.current?.close();
	}, [ setShowHelpCenter ] );

	return { mode, isReady: mode === 'popup' || isConnected, context, handleClose };
}
