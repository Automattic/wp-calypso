/* eslint-disable no-restricted-imports */
/**
 * External Dependencies
 */
import { initializeAnalytics } from '@automattic/calypso-analytics';
import { HelpCenter as HelpCenterStore } from '@automattic/data-stores';
import { useCanConnectToZendeskMessaging } from '@automattic/zendesk-client';
import { useDispatch, useSelect } from '@wordpress/data';
import { createPortal, useEffect, useState } from '@wordpress/element';
/**
 * Internal Dependencies
 */
import {
	HelpCenterRequiredContextProvider,
	useHelpCenterContext,
	type HelpCenterRequiredInformation,
} from '../contexts/HelpCenterContext';
import { EMBED_APP_ID } from '../embed/protocol';
import { useClearCheckoutSupportVariation } from '../hooks/use-clear-checkout-support-variation';
import { useGetSupportInteractions } from '../hooks/use-get-support-interactions';
import { useHasOpenZendeskChat } from '../hooks/use-has-open-zendesk-chat';
import { HELP_CENTER_STORE } from '../stores';
import { Container } from '../types';
import HelpCenterContainer from './help-center-container';
import HelpCenterSmooch from './help-center-smooch';
import type { HelpCenterSelect } from '@automattic/data-stores';
import '../styles.scss';

const HelpCenter: React.FC< Container > = ( {
	handleClose,
	hidden,
	fullScreen,
	hasPanelControls,
	currentRoute = window.location.pathname + window.location.search + window.location.hash,
} ) => {
	const [ container, setContainer ] = useState< HTMLDivElement >();

	const isHelpCenterShown = useSelect( ( select ) => {
		const helpCenterSelect: HelpCenterSelect = select( HELP_CENTER_STORE );
		return helpCenterSelect.isHelpCenterShown();
	}, [] );
	const { currentUser, site, sectionName } = useHelpCenterContext();
	const { setCurrentUser } = useDispatch( HELP_CENTER_STORE );
	useClearCheckoutSupportVariation( sectionName );
	const { data: supportInteractionsOpen, isLoading: isLoadingOpenInteractions } =
		useGetSupportInteractions( 'zendesk' );
	const hasOpenZendeskConversations =
		! isLoadingOpenInteractions && supportInteractionsOpen
			? supportInteractionsOpen?.length > 0
			: false;
	const { hasOpenZendeskChat } = useHasOpenZendeskChat();
	// Only check connectivity when the answer can matter: the panel is open, or Smooch
	// may need to mount for unread notifications.
	const { data: canConnectToZendesk } = useCanConnectToZendeskMessaging(
		!! currentUser?.ID && ( isHelpCenterShown || hasOpenZendeskConversations ),
		site?.ID
	);

	useEffect( () => {
		if ( currentUser ) {
			initializeAnalytics( currentUser, null );
			setCurrentUser( currentUser );
		}
	}, [ currentUser, setCurrentUser ] );

	// Create portal container on mount, cleanup on unmount
	useEffect( () => {
		const div = document.createElement( 'div' );
		div.classList.add( 'help-center' );
		document.body.appendChild( div );
		setContainer( div );

		return () => {
			document.body.removeChild( div );
		};
	}, [] );

	if ( ! container ) {
		return null;
	}

	// Default: render traditional help center
	return createPortal(
		<>
			<HelpCenterContainer
				handleClose={ handleClose }
				hidden={ hidden }
				currentRoute={ currentRoute }
				fullScreen={ fullScreen }
				hasPanelControls={ hasPanelControls }
			/>
			{ canConnectToZendesk && (
				<HelpCenterSmooch
					enableAuth={ isHelpCenterShown || hasOpenZendeskConversations }
					hasOpenZendeskChat={ hasOpenZendeskChat }
				/>
			) }
		</>,
		container
	);
};

export default function ContextualizedHelpCenter( {
	hidden,
	currentRoute,
	handleClose,
	fullScreen,
	hasPanelControls,
	...props
}: Container &
	Partial< HelpCenterRequiredInformation > &
	Pick< HelpCenterRequiredInformation, 'currentUser' | 'sectionName' > ) {
	const productAppId = props.product && props.product !== 'wpcom' ? props.product : undefined;
	// A window is always open, so it keeps its own open state and can't reopen the panel elsewhere.
	const isWindow = fullScreen && ! hasPanelControls;
	HelpCenterStore.setHelpCenterAppId(
		isWindow ? [ productAppId, EMBED_APP_ID ].filter( Boolean ).join( '_' ) : productAppId
	);

	return (
		<HelpCenterRequiredContextProvider value={ props }>
			<HelpCenter
				hidden={ hidden }
				currentRoute={ currentRoute }
				handleClose={ handleClose }
				fullScreen={ fullScreen }
				hasPanelControls={ hasPanelControls }
			/>
		</HelpCenterRequiredContextProvider>
	);
}
