import { HelpCenter } from '@automattic/data-stores';
import { EMBED_APP_ID, type HelpCenterEmbedMode } from '@automattic/help-center/src/embed/protocol';
import { useDispatch } from '@wordpress/data';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import QuerySites from 'calypso/components/data/query-sites';
import { getSupportDocLink } from './utils';

const HELP_CENTER_STORE = HelpCenter.register();

type Props = {
	mode: HelpCenterEmbedMode;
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
 * The page of the embedded Help Center. The layout renders the Help Center itself, full screen.
 */
export default function HelpCenterWindow( { mode, siteId, link }: Props ) {
	const translate = useTranslate();
	const { setShowHelpCenter, setShowSupportDoc } = useDispatch( HELP_CENTER_STORE );
	const supportDocLink = getSupportDocLink( link );

	useEffect( () => {
		// Before anything is saved, so the embedded state stays apart from the panel's on other pages.
		HelpCenter.setHelpCenterAppId( EMBED_APP_ID );

		// In a frame the host says when to open, and what.
		if ( mode === 'iframe' ) {
			return;
		}

		if ( supportDocLink ) {
			setShowSupportDoc( supportDocLink );
		} else {
			setShowHelpCenter( true );
		}
	}, [ mode, supportDocLink, setShowHelpCenter, setShowSupportDoc ] );

	return (
		<>
			<DocumentHead title={ translate( 'Help Center' ) } />
			{ siteId && <QuerySites siteId={ siteId } /> }
		</>
	);
}
