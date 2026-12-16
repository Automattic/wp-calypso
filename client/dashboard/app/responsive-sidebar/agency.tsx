import { agencyQuery, activeAgencyQuery } from '@automattic/api-queries';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { home, globe, people, tag, trendingUp, currencyDollar } from '@wordpress/icons';
import { getFeatureName as getAmplifyFeatureName } from '../../agency/amplify/constants';
import SidebarPromo from '../../agency/components/sidebar-promo';
import { crossoverLinkProps } from '../../agency/crossover/store';
import {
	canOpenAgencyDashboardPage,
	canSwitchAgencyDashboard,
} from '../../agency/lib/dashboard-opt-in';
import { isAgencyApproved } from '../../agency/marketplace/is-agency-approved';
import { mcpRoute } from '../../app-a4a/routes/agency/ai/route';
import { agencyTeamRoute } from '../../app-a4a/routes/agency/team/route';
import { devToolsRoute } from '../../app-a4a/routes/dev-tools/route';
import { learnRoute } from '../../app-a4a/routes/library/route';
import {
	getMarketplaceSections,
	isMarketplaceSectionAvailable,
} from '../../app-a4a/routes/marketplace/route';
import { earnMigrationsRoute } from '../../app-a4a/routes/migrations/route';
import { agencyPartnerDirectoryRoute } from '../../app-a4a/routes/partner-directory/route';
import { earnPayoutSettingsRoute } from '../../app-a4a/routes/payout-settings/route';
import { agencyAmplifyRoute } from '../../app-a4a/routes/prospect-reports/route';
import { earnReferralsRoute } from '../../app-a4a/routes/referrals/route';
import { hasAnyCapability, isRouteAllowedByCapabilities } from '../../app-a4a/routes/route';
import { agencySitesRoute } from '../../app-a4a/routes/sites/route';
import { agencyTiersRoute } from '../../app-a4a/routes/tiers/route';
import { earnWooPaymentsRoute } from '../../app-a4a/routes/woopayments/route';
import { SidebarExpandableMenuItem, SidebarMenuItem } from '../../components/sidebar-menu';
import { useAnalytics } from '../analytics';
import { useAppContext } from '../context';
import type { AnyRoute } from '@tanstack/react-router';

// The Earn sections in sidebar order. A function for the same reason as
// `getMarketplaceSections()`.
export const getEarnSectionRoutes = () => [
	earnReferralsRoute,
	earnWooPaymentsRoute,
	earnPayoutSettingsRoute,
];

export default function AgencySidebar() {
	const { supports } = useAppContext();
	const { data: agency } = useSuspenseQuery( agencyQuery() );
	const { data: activeAgency } = useSuspenseQuery( activeAgencyQuery() );
	if ( agency.isClientUser || ! supports.agency ) {
		return null;
	}
	const agencySupports = supports.agency;

	// Menu items are hidden rather than left to bounce off the route guard in
	// `agencyRoute.beforeLoad`, which would redirect to /overview with an error.
	const capabilities = activeAgency?.user?.capabilities ?? [];
	const canAccess = ( route: AnyRoute ) => isRouteAllowedByCapabilities( route, capabilities );

	const canAccessSites = !! supports.agency.sites && canAccess( agencySitesRoute );
	const canAccessPlugins =
		!! supports.agency.plugins && hasAnyCapability( capabilities, 'a4a_read_managed_sites' );
	const canAccessDevTools = !! supports.agency.devTools && canAccess( devToolsRoute );
	const canAccessMigrations = !! supports.agency.earn && canAccess( earnMigrationsRoute );
	const canAccessAmplify = !! supports.agency.amplify && canAccess( agencyAmplifyRoute );
	const accessibleMarketplaceSections = getMarketplaceSections().filter( ( section ) =>
		isMarketplaceSectionAvailable( section, agencySupports, capabilities )
	);
	const canAccessLibrary = !! supports.agency.learn && canAccess( learnRoute );
	const canAccessPartnerDirectory =
		!! supports.agency.partnerDirectory && canAccess( agencyPartnerDirectoryRoute );
	const canAccessTiers = !! supports.agency.tiers && canAccess( agencyTiersRoute );
	const canAccessPayoutSettings =
		canAccess( earnPayoutSettingsRoute ) && isAgencyApproved( activeAgency );
	const canAccessEarn =
		!! supports.agency.earn &&
		( canAccessPayoutSettings ||
			getEarnSectionRoutes().some(
				( route ) => route !== earnPayoutSettingsRoute && canAccess( route )
			) );
	const canAccessTeam = !! supports.agency.team && canAccess( agencyTeamRoute );
	const canAccessMcp = !! supports.agency.mcp && canAccess( mcpRoute );
	const canAccessBilling =
		!! supports.agency.billing && hasAnyCapability( capabilities, 'a4a_jetpack_licensing' );

	const canAccessClients =
		canAccessSites ||
		canAccessPlugins ||
		canAccessDevTools ||
		canAccessMigrations ||
		canAccessAmplify;
	const canAccessGrow = canAccessLibrary || canAccessPartnerDirectory || canAccessTiers;
	const canAccessDashboardOptIn = canOpenAgencyDashboardPage( activeAgency );
	const canAccessAgency =
		canAccessTeam || canAccessMcp || canAccessBilling || canAccessDashboardOptIn;

	return (
		<>
			<SidebarMenuItem icon={ home } to="/overview">
				{ __( 'Home' ) }
			</SidebarMenuItem>
			{ canAccessClients && (
				<SidebarExpandableMenuItem
					label={ __( 'Clients' ) }
					icon={ people }
					to="/sites"
					activePaths={ [ '/dev-tools', '/migrations', '/prospect-reports' ] }
				>
					{ canAccessSites && <SidebarMenuItem to="/sites">{ __( 'Sites' ) }</SidebarMenuItem> }
					{ /* Plugins lives in the WP.com dashboard; the gate mirrors the classic app's. */ }
					{ canAccessPlugins && (
						<SidebarMenuItem { ...crossoverLinkProps( 'wpcom-plugins' ) }>
							{ __( 'Plugins' ) }
						</SidebarMenuItem>
					) }
					{ canAccessDevTools && (
						<SidebarMenuItem to="/dev-tools">{ __( 'Dev tools' ) }</SidebarMenuItem>
					) }
					{ canAccessMigrations && (
						<SidebarMenuItem to="/migrations">{ __( 'Migrations' ) }</SidebarMenuItem>
					) }
					{ canAccessAmplify && (
						<SidebarMenuItem to="/prospect-reports">{ getAmplifyFeatureName() }</SidebarMenuItem>
					) }
				</SidebarExpandableMenuItem>
			) }
			{ accessibleMarketplaceSections.length > 0 && (
				<SidebarExpandableMenuItem
					label={ __( 'Marketplace' ) }
					icon={ tag }
					to="/marketplace"
					activePaths={ accessibleMarketplaceSections.map( ( { route } ) => route.fullPath ) }
				>
					{ accessibleMarketplaceSections.map( ( { route, label } ) => (
						<SidebarMenuItem key={ route.fullPath } to={ route.fullPath }>
							{ label() }
						</SidebarMenuItem>
					) ) }
				</SidebarExpandableMenuItem>
			) }
			{ canAccessGrow && (
				<SidebarExpandableMenuItem
					label={ __( 'Grow' ) }
					icon={ trendingUp }
					to="/library"
					activePaths={ [ '/partner-directory', '/tiers' ] }
				>
					{ canAccessLibrary && (
						<SidebarMenuItem to="/library">{ __( 'Library' ) }</SidebarMenuItem>
					) }
					{ canAccessPartnerDirectory && (
						<SidebarMenuItem to="/partner-directory">
							{ __( 'Partner Directories' ) }
						</SidebarMenuItem>
					) }
					{ canAccessTiers && (
						<SidebarMenuItem to="/tiers">{ __( 'Agency tier' ) }</SidebarMenuItem>
					) }
				</SidebarExpandableMenuItem>
			) }
			{ canAccessEarn && (
				<SidebarExpandableMenuItem
					label={ __( 'Earn' ) }
					icon={ currencyDollar }
					to="/referrals"
					activePaths={ [ '/woopayments' ] }
				>
					{ canAccess( earnReferralsRoute ) && (
						<SidebarMenuItem to="/referrals">{ __( 'Referrals' ) }</SidebarMenuItem>
					) }
					{ canAccess( earnWooPaymentsRoute ) && (
						<SidebarMenuItem to="/woopayments">{ __( 'WooPayments' ) }</SidebarMenuItem>
					) }
					{ canAccessPayoutSettings && (
						<SidebarMenuItem to="/payout-settings">{ __( 'Payout settings' ) }</SidebarMenuItem>
					) }
				</SidebarExpandableMenuItem>
			) }
			{ canAccessAgency && (
				<SidebarExpandableMenuItem label={ __( 'Agency' ) } icon={ globe } to="/agency">
					{ canAccessTeam && <SidebarMenuItem to="/agency/team">{ __( 'Team' ) }</SidebarMenuItem> }
					{ canAccessMcp && (
						<SidebarMenuItem to="/agency/ai">{ __( 'AI and MCP' ) }</SidebarMenuItem>
					) }
					{ /* Billing lives in the WP.com dashboard. */ }
					{ canAccessBilling && (
						<SidebarMenuItem { ...crossoverLinkProps( 'wpcom-billing' ) }>
							{ __( 'Billing' ) }
						</SidebarMenuItem>
					) }
					{ canAccessDashboardOptIn && (
						<SidebarMenuItem to="/agency/dashboard">
							{ canSwitchAgencyDashboard( activeAgency )
								? __( 'Classic dashboard' )
								: __( 'Feedback' ) }
						</SidebarMenuItem>
					) }
				</SidebarExpandableMenuItem>
			) }
		</>
	);
}

/**
 * Sits outside the sidebar navigator so it stays put across screens. `Sidebar`
 * renders it in every dashboard variant, hence the non-suspense query.
 */
export function AgencySidebarPromo() {
	const { supports } = useAppContext();
	const { recordTracksEvent } = useAnalytics();
	const { data: agency } = useQuery( { ...agencyQuery(), enabled: !! supports.agency } );
	const pathname = useRouterState( { select: ( state ) => state.location.pathname } );
	if ( ! supports.agency || ! agency || agency.isClientUser ) {
		return null;
	}
	return <SidebarPromo pathname={ pathname } recordTracksEvent={ recordTracksEvent } />;
}
