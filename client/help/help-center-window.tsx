import { HelpCenter } from '@automattic/data-stores';
import { useDispatch } from '@wordpress/data';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import QuerySites from 'calypso/components/data/query-sites';
import { claimHelpCenterWindow, getSupportDocLink } from './utils';

const HELP_CENTER_STORE = HelpCenter.register();

type Props = {
	/**
	 * Site the visitor asked for help from. It only counts once it loads as one of their sites.
	 */
	siteId?: number;
	/**
	 * Support doc to open.
	 */
	link?: string;
};

/**
 * The page of the Help Center's own window. The layout renders the Help Center itself, full screen.
 */
export default function HelpCenterWindow( { siteId, link }: Props ) {
	const translate = useTranslate();
	const { setShowHelpCenter, setShowSupportDoc } = useDispatch( HELP_CENTER_STORE );
	const supportDocLink = getSupportDocLink( link );

	useEffect( () => {
		// Before anything is saved, so this window's state stays apart from the panel's on other pages.
		HelpCenter.setHelpCenterAppId( HelpCenter.HELP_CENTER_WINDOW_APP_ID );

		if ( supportDocLink ) {
			setShowSupportDoc( supportDocLink );
		} else {
			setShowHelpCenter( true );
		}
	}, [ supportDocLink, setShowHelpCenter, setShowSupportDoc ] );

	// The newest window wins, and reopens where this one was from the saved route.
	useEffect( () => claimHelpCenterWindow( () => window.close() ), [] );

	return (
		<>
			<DocumentHead title={ translate( 'Help Center' ) } />
			{ siteId && <QuerySites siteId={ siteId } /> }
		</>
	);
}
