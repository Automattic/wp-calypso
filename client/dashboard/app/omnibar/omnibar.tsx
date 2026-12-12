import {
	dashboardAdminBarQuery,
	omnibarCurrentUrlQuery,
	omnibarSiteIdQuery,
	siteAdminBarQuery,
	siteByIdQuery,
} from '@automattic/api-queries';
import { isSupportNextSession, isSupportSession } from '@automattic/calypso-support-session';
import { Omnibar, buildOmnibarNodesFromAdminBarNodes } from '@automattic/omnibar';
import { ShoppingCartProvider } from '@automattic/shopping-cart';
import { useQuery } from '@tanstack/react-query';
import { Icon, home } from '@wordpress/icons';
import { useEffect, useMemo, useState } from 'react';
import { getSiteDisplayName } from '../../utils/site-name';
import { useAnalytics } from '../analytics';
import { useAppContext } from '../context';
import { createHrefResolver, preferDashboardAdminBarNodes } from './admin-bar-nodes';
import { useAiChatNode } from './ai-chat-node';
import { addDashboardNode } from './dashboard-node';
import { omnibarEvents } from './events';
import { createFreeDomainUpsellNodeBuilder } from './free-domain-upsell-node';
import { useHelpCenterNodeBuilder } from './help-center-node';
import { OmnibarHomeIcon } from './home';
import { useLanguageSwitcherNode } from './language-switcher-node';
import { useLaunchSiteNodeBuilder } from './launch-site-node';
import { createLogoutNodeBuilder } from './logout-node';
import { useNotificationsNodeBuilder } from './notifications-node';
import { createReaderNodeBuilder } from './reader-node';
import { useShoppingCartNode } from './shopping-cart-node';
import { createSiteBadgeNodeBuilder } from './site-badges-node';
import { createStatsSparklineNodeBuilder } from './stats-sparkline-node';
import { RESPONSIVE_MENU_NODE_ID, trackOmnibarNodes, useRecordOmnibarNodeClick } from './tracking';
import { useOmnibarUser } from './user';
import { createWpcomAccountNodeBuilder } from './wpcom-account-node';
import type { User } from '@automattic/api-core';
import type { OmnibarNode, OmnibarNodeBuilders } from '@automattic/omnibar';
import type { ShoppingCartManagerClient } from '@automattic/shopping-cart';

const onClickResponsiveMenu = () => omnibarEvents.mobileMenu.emit();

export default function OmnibarContainer( {
	user,
	cartManagerClient,
	sectionGroup,
	sectionName,
	preferDashboardAdminBar = false,
	extraNodes,
}: {
	user?: User;
	cartManagerClient: ShoppingCartManagerClient;
	sectionGroup?: string;
	sectionName?: string;
	preferDashboardAdminBar?: boolean;
	/** Nodes the current page adds before the user nodes. */
	extraNodes?: OmnibarNode[];
} ) {
	return (
		<ShoppingCartProvider managerClient={ cartManagerClient }>
			<ConnectedOmnibar
				user={ user }
				sectionGroup={ sectionGroup }
				sectionName={ sectionName }
				preferDashboardAdminBar={ preferDashboardAdminBar }
				extraNodes={ extraNodes }
			/>
		</ShoppingCartProvider>
	);
}

function ConnectedOmnibar( {
	user,
	sectionGroup,
	sectionName,
	preferDashboardAdminBar,
	extraNodes = [],
}: {
	user?: User;
	sectionGroup?: string;
	sectionName?: string;
	preferDashboardAdminBar: boolean;
	extraNodes?: OmnibarNode[];
} ) {
	const { supports } = useAppContext();
	const { recordTracksEvent } = useAnalytics();
	const recordNodeClick = useRecordOmnibarNodeClick();
	const [ hydrated, setHydrated ] = useState( false );
	useEffect( () => {
		setHydrated( true );
	}, [] );

	const authUser = useOmnibarUser( { user, enabled: hydrated } );

	const { data: siteId } = useQuery( omnibarSiteIdQuery() );
	const { data: currentUrl } = useQuery( omnibarCurrentUrlQuery() );
	const { data: site } = useQuery( {
		...siteByIdQuery( siteId ?? 0 ),
		enabled: hydrated && !! siteId,
	} );

	const { data: { nodes: dashboardAdminBarNodes } = {} } = useQuery( dashboardAdminBarQuery() );
	const { data: { nodes: siteAdminBarNodes } = {} } = useQuery( {
		...siteAdminBarQuery( siteId ?? 0 ),
		enabled: hydrated && !! siteId,
	} );

	const adminBarNodes = useMemo(
		() =>
			preferDashboardAdminBar
				? preferDashboardAdminBarNodes( dashboardAdminBarNodes, siteAdminBarNodes )
				: ( siteAdminBarNodes ?? dashboardAdminBarNodes ?? [] ),
		[ preferDashboardAdminBar, dashboardAdminBarNodes, siteAdminBarNodes ]
	);

	const resolveHref = useMemo(
		() => createHrefResolver( siteAdminBarNodes ? site?.options?.admin_url : undefined ),
		[ siteAdminBarNodes, site ]
	);

	const { nodeBuilder: launchSiteNodeBuilder, panel: launchSitePanel } = useLaunchSiteNodeBuilder( {
		site,
	} );

	const { nodeBuilder: helpCenterNodeBuilder } = useHelpCenterNodeBuilder( { sectionName } );
	const { nodeBuilder: notificationsNodeBuilder } = useNotificationsNodeBuilder( { user } );

	const nodeBuilders = useMemo< OmnibarNodeBuilders >(
		() => ( {
			'site-plan-badge': createSiteBadgeNodeBuilder(),
			'site-status-badge': createSiteBadgeNodeBuilder(),
			'free-domain-upsell': createFreeDomainUpsellNodeBuilder( {
				currentUrl,
				resolveHref,
				sectionName,
				recordTracksEvent,
			} ),
			stats: createStatsSparklineNodeBuilder( { siteId, resolveHref } ),
			'launch-site': launchSiteNodeBuilder,
			...( supports.commandPalette ? {} : { 'command-palette': () => null } ),
			reader: supports.reader ? createReaderNodeBuilder( { sectionGroup } ) : () => null,
			'help-center': supports.help ? helpCenterNodeBuilder : () => null,
			notes: supports.notifications ? notificationsNodeBuilder : () => null,
			'my-wpcom-account': createWpcomAccountNodeBuilder(),
			...( authUser ? { logout: createLogoutNodeBuilder( authUser ) } : {} ),
		} ),
		[
			siteId,
			currentUrl,
			resolveHref,
			sectionGroup,
			sectionName,
			recordTracksEvent,
			supports,
			launchSiteNodeBuilder,
			helpCenterNodeBuilder,
			notificationsNodeBuilder,
			authUser,
		]
	);

	const baseOmnibarNodes = useMemo( () => {
		const result = buildOmnibarNodesFromAdminBarNodes( adminBarNodes, nodeBuilders, resolveHref );

		if ( ! result.home ) {
			result.home = { id: '' };
		}

		result.home.icon = <OmnibarHomeIcon />;

		if ( site ) {
			if ( ! result.site ) {
				result.site = {
					id: 'site-name',
					icon: site.icon?.img ? (
						<img className="omnibar__site-icon" src={ site.icon.img } alt="" />
					) : (
						<Icon icon={ home } />
					),
					href: site.URL,
				};
			}

			result.site.title = getSiteDisplayName( site );
		}

		return result;
	}, [ adminBarNodes, resolveHref, site, nodeBuilders ] );

	const siteNode = addDashboardNode( baseOmnibarNodes.site, { site, sectionGroup } );

	const { node: languageSwitcherNode, panel: languageSwitcherPanel } = useLanguageSwitcherNode( {
		user,
	} );
	const { node: shoppingCartNode, panel: shoppingCartPanel } = useShoppingCartNode( { site } );
	const { node: aiChatNode } = useAiChatNode( { sectionName, adminBarNodes } );

	const findUserNode = ( id: string ) =>
		baseOmnibarNodes.userNodes?.find( ( node ) => node.id === id );

	const userNodes = baseOmnibarNodes.user
		? [
				languageSwitcherNode,
				shoppingCartNode,
				findUserNode( 'reader' ),
				findUserNode( 'help-center' ),
				aiChatNode,
				findUserNode( 'notes' ),
			].filter( ( node ): node is OmnibarNode => !! node )
		: [];

	const omnibarNodes = trackOmnibarNodes(
		{
			...baseOmnibarNodes,
			site: siteNode,
			userNodes: [ ...extraNodes, ...userNodes ],
		},
		recordNodeClick
	);

	const handleClickResponsiveMenu = () => {
		recordNodeClick( RESPONSIVE_MENU_NODE_ID );
		onClickResponsiveMenu();
	};

	if ( ! hydrated ) {
		return <InitialOmnibar user={ user } isSupportSession={ isSupportNextSession() } />;
	}
	return (
		<>
			<Omnibar
				nodes={ omnibarNodes }
				onClickResponsiveMenu={ handleClickResponsiveMenu }
				className={ isSupportSession() ? 'is-support-session' : undefined }
			/>
			{ shoppingCartPanel }
			{ languageSwitcherPanel }
			{ launchSitePanel }
		</>
	);
}

export function InitialOmnibar( {
	user,
	homeIcon = <OmnibarHomeIcon />,
	isSupportSession = false,
}: {
	user?: User;
	homeIcon?: React.ReactElement;
	isSupportSession?: boolean;
} ) {
	return (
		<Omnibar
			nodes={ {
				home: {
					id: '',
					icon: homeIcon,
				},
				user: {
					id: '',
					icon: user ? <img src={ user.avatar_URL } alt="" /> : undefined,
				},
			} }
			onClickResponsiveMenu={ onClickResponsiveMenu }
			className={ isSupportSession ? 'is-support-session' : undefined }
		/>
	);
}
