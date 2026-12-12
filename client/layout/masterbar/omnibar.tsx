import { omnibarSiteIdQuery, queryClient } from '@automattic/api-queries';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AnalyticsProvider } from 'calypso/dashboard/app/analytics';
import { APP_CONTEXT_DEFAULT_CONFIG, AppProvider } from 'calypso/dashboard/app/context';
import { omnibarEvents, useOmnibarEvent } from 'calypso/dashboard/app/omnibar/events';
import OmnibarContainer from 'calypso/dashboard/app/omnibar/omnibar';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { cartManagerClient } from 'calypso/my-sites/checkout/cart-manager-client';
import { useDispatch, useSelector } from 'calypso/state';
import getUnseenCount from 'calypso/state/selectors/get-notification-unseen-count';
import getIsNotificationsOpen from 'calypso/state/selectors/is-notifications-open';
import { toggleNotificationsPanel } from 'calypso/state/ui/actions';
import { activateNextLayoutFocus, setNextLayoutFocus } from 'calypso/state/ui/layout-focus/actions';
import { getCurrentLayoutFocus } from 'calypso/state/ui/layout-focus/selectors';
import { getSectionName, getSelectedSiteId } from 'calypso/state/ui/selectors';
import CommandPalette from './command-palette';
import { useOmnibarExtraNodes } from './omnibar-extra-nodes';
import type { AnalyticsClient } from 'calypso/dashboard/app/analytics';
import type { AppConfig } from 'calypso/dashboard/app/context';
import type { ComponentProps } from 'react';

import 'calypso/dashboard/app/omnibar/style.scss';
import '@automattic/omnibar/style.scss';

const analyticsClient: AnalyticsClient = {
	recordTracksEvent,
	recordPageView: () => {},
};

function useOmnibarBridge( { sectionGroup }: { sectionGroup?: string } ) {
	const dispatch = useDispatch();
	const selectedSiteId = useSelector( getSelectedSiteId );
	// Show selected site only on site-specific sections
	const siteId = sectionGroup === 'sites' ? selectedSiteId : null;
	const unseenCount = useSelector( getUnseenCount );
	const isNotificationsOpen = useSelector( getIsNotificationsOpen );
	const currentLayoutFocus = useSelector( getCurrentLayoutFocus );

	useEffect( () => {
		queryClient.setQueryData( omnibarSiteIdQuery().queryKey, siteId ?? null );
	}, [ siteId ] );

	useEffect( () => {
		if ( unseenCount !== null ) {
			omnibarEvents.notificationsUnseenCount.emit( unseenCount );
		}
	}, [ unseenCount ] );

	useEffect( () => {
		omnibarEvents.notificationsOpen.emit( isNotificationsOpen );
	}, [ isNotificationsOpen ] );

	useOmnibarEvent( 'notifications', () => {
		if ( window.location.pathname === '/reader/notifications' ) {
			return;
		}
		dispatch( toggleNotificationsPanel() );
	} );

	useOmnibarEvent( 'mobileMenu', () => {
		dispatch( setNextLayoutFocus( currentLayoutFocus === 'sidebar' ? 'content' : 'sidebar' ) );
		dispatch( activateNextLayoutFocus() );
	} );
}

// Reads the nodes here, so that a change to them doesn't re-render the providers.
function OmnibarWithExtraNodes( props: ComponentProps< typeof OmnibarContainer > ) {
	return <OmnibarContainer { ...props } extraNodes={ useOmnibarExtraNodes() } />;
}

export default function Omnibar( {
	sectionGroup,
	loadHelpCenterIcon,
}: {
	sectionGroup?: string;
	loadHelpCenterIcon?: boolean;
} ) {
	useOmnibarBridge( { sectionGroup } );

	const sectionName = useSelector( getSectionName );
	const config: AppConfig = {
		...APP_CONTEXT_DEFAULT_CONFIG,
		name: 'WordPress.com',
		supports: {
			...APP_CONTEXT_DEFAULT_CONFIG.supports,
			reader: true,
			notifications: true,
			help: !! loadHelpCenterIcon,
			commandPalette: true,
		},
	};

	return (
		<AppProvider config={ config }>
			<QueryClientProvider client={ queryClient }>
				<AnalyticsProvider client={ analyticsClient }>
					<div id="wpcom-omnibar">
						<OmnibarWithExtraNodes
							user={ window.currentUser }
							cartManagerClient={ cartManagerClient }
							sectionGroup={ sectionGroup }
							sectionName={ sectionName ?? undefined }
						/>
					</div>
					<CommandPalette />
				</AnalyticsProvider>
			</QueryClientProvider>
		</AppProvider>
	);
}
