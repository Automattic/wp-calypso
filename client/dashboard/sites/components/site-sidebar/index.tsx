import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { isSupportSession } from '@automattic/calypso-support-session';
import { BigSkyLogo } from '@automattic/components/src/logos/big-sky-logo';
import { useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	backup,
	category,
	chartBar,
	cloud,
	code,
	formatListBullets,
	globe,
	pending,
	settings,
	shield,
} from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { siteBackupsRoute } from '../../../app-dotcom/routes/sites/site/backups/route';
import { siteDeploymentsRoute } from '../../../app-dotcom/routes/sites/site/deployments/route';
import { siteDomainsRoute } from '../../../app-dotcom/routes/sites/site/domains/route';
import { siteEdgeRulesRoute } from '../../../app-dotcom/routes/sites/site/edge-rules/route';
import { siteLogsRoute } from '../../../app-dotcom/routes/sites/site/logs/route';
import { siteMonitoringRoute } from '../../../app-dotcom/routes/sites/site/monitoring/route';
import { sitePerformanceRoute } from '../../../app-dotcom/routes/sites/site/performance/route';
import { siteRoute, siteOverviewRoute } from '../../../app-dotcom/routes/sites/site/route';
import { siteScanRoute } from '../../../app-dotcom/routes/sites/site/scan/route';
import { siteSettingsRoute } from '../../../app-dotcom/routes/sites/site/settings/route';
import {
	SidebarBackButton,
	SidebarExpandableMenuItem,
	SidebarMenu,
	SidebarMenuItem,
} from '../../../components/sidebar-menu';
import { UnreleasedBadge } from '../../../components/unreleased-badge';
import { wpcomLink } from '../../../utils/link';
import { hasHostingFeature } from '../../../utils/site-features';
import { hasSiteTrialEnded } from '../../../utils/site-plan';
import { isSiteMigrationInProgress } from '../../../utils/site-status';
import { isSelfHostedJetpackConnected } from '../../../utils/site-types';
import { useIsAgentDiscoveryTreatment } from '../../ai-tools/hooks/use-is-agent-discovery-treatment';
import SidebarEnvironmentSwitcher from '../../staging-site/components/sidebar-environment-switcher';
import { canSwitchEnvironment } from '../../staging-site/utils';
import { getSiteTypeFeatureSupports } from '../../utils/type-feature-support';
import SiteSwitcherItem from './site-switcher-item';
import type { Site } from '@automattic/api-core';
import type { AnyRoute } from '@tanstack/react-router';

export default function SiteSidebar() {
	const { siteSlug } = siteRoute.useParams();
	const { data: site } = useQuery( siteBySlugQuery( siteSlug ) );

	if ( ! site ) {
		return null;
	}

	return (
		<Stack direction="column" gap="sm">
			<SidebarBackButton to="/sites">{ __( 'Back to Sites' ) }</SidebarBackButton>
			<Stack direction="column" gap="lg">
				<SidebarMenu>
					<SiteSwitcherItem site={ site } />
					{ canSwitchEnvironment( site ) && <SidebarEnvironmentSwitcher site={ site } /> }
				</SidebarMenu>
				<SiteMenuSidebar site={ site } />
			</Stack>
		</Stack>
	);
}

function SiteMenuSidebar( { site }: { site: Site } ) {
	const siteSlug = site.slug;
	const siteTypeSupports = getSiteTypeFeatureSupports( site );
	const isPaused = useRouterState( {
		select: ( { location } ) => ( location.search as { preview?: string } ).preview === 'paused',
	} );

	if ( isSiteMigrationInProgress( site ) && ! isSupportSession() ) {
		return null;
	}

	if ( hasSiteTrialEnded( site ) ) {
		return (
			<SidebarMenu>
				<SidebarMenuItem to={ `/sites/${ siteSlug }/trial-ended` }>
					{ __( 'Trial ended' ) }
				</SidebarMenuItem>
			</SidebarMenu>
		);
	}

	if ( isPaused ) {
		return (
			<SidebarMenu>
				<SidebarMenuItem
					icon={ category }
					to={ `/sites/${ siteSlug }` }
					search={ { preview: 'paused' } }
				>
					{ __( 'Overview' ) }
				</SidebarMenuItem>
			</SidebarMenu>
		);
	}

	if ( site.options?.is_difm_lite_in_progress && ! isSupportSession() ) {
		const shouldShowContentCollectionLinks =
			site.options?.difm_lite_site_options?.is_website_content_submitted === false;

		return (
			<SidebarMenu>
				<SidebarMenuItem to={ `/sites/${ siteSlug }/site-building-in-progress` }>
					{ __( 'Site building' ) }
				</SidebarMenuItem>
				{ shouldShowContentCollectionLinks && (
					<>
						<SidebarMenuItem href={ wpcomLink( `/posts/${ siteSlug }` ) }>
							{ __( 'Posts' ) }
						</SidebarMenuItem>
						<SidebarMenuItem href={ wpcomLink( `/media/${ siteSlug }` ) }>
							{ __( 'Media' ) }
						</SidebarMenuItem>
						<SidebarMenuItem href={ wpcomLink( `/pages/${ siteSlug }` ) }>
							{ __( 'Pages' ) }
						</SidebarMenuItem>
					</>
				) }
				{ siteTypeSupports.domains && (
					<SidebarMenuItem to={ `/sites/${ siteSlug }/domains` }>
						{ __( 'Domains' ) }
					</SidebarMenuItem>
				) }
			</SidebarMenu>
		);
	}

	return <SiteMenu site={ site } />;
}

function SiteMenu( { site }: { site: Site } ) {
	const siteSlug = site.slug;
	const siteTypeSupports = getSiteTypeFeatureSupports( site );
	const isAgentDiscoveryTreatment = useIsAgentDiscoveryTreatment( site );
	const aiToolsPath = `/sites/${ siteSlug }/settings/ai-tools`;
	const isOnAITools = useRouterState( {
		select: ( { location } ) => location.pathname.startsWith( aiToolsPath ),
	} );

	const isAvailable = ( route: AnyRoute ) =>
		! site.__inaccessible_jetpack_error ||
		route.options.staticData?.availableToInaccessibleJetpackSites;

	const showAITools = isAgentDiscoveryTreatment && isEnabled( 'wordpress-ai-tools' );

	return (
		<SidebarMenu>
			{ isAvailable( siteOverviewRoute ) && (
				<SidebarMenuItem
					icon={ category }
					to={ `/sites/${ siteSlug }` }
					activeOptions={ { exact: true } }
				>
					{ __( 'Overview' ) }
				</SidebarMenuItem>
			) }
			{ showAITools && (
				<SidebarMenuItem
					icon={ <BigSkyLogo.CentralLogo size={ 20 } heartless fill="currentColor" /> }
					to={ aiToolsPath }
				>
					{ __( 'AI tools' ) }
				</SidebarMenuItem>
			) }
			{ isAvailable( siteDomainsRoute ) && siteTypeSupports.domains && (
				<SidebarMenuItem icon={ globe } to={ `/sites/${ siteSlug }/domains` }>
					{ __( 'Domains' ) }
				</SidebarMenuItem>
			) }
			{ isAvailable( siteBackupsRoute ) && siteTypeSupports.backups && (
				<SidebarMenuItem icon={ backup } to={ `/sites/${ siteSlug }/backups` }>
					{ __( 'Backups' ) }
				</SidebarMenuItem>
			) }
			{ isAvailable( sitePerformanceRoute ) && siteTypeSupports.performance && (
				<SidebarMenuItem icon={ chartBar } to={ `/sites/${ siteSlug }/performance` }>
					{ __( 'Performance' ) }
				</SidebarMenuItem>
			) }
			{ isAvailable( siteMonitoringRoute ) && siteTypeSupports.monitoring && (
				<SidebarMenuItem icon={ pending } to={ `/sites/${ siteSlug }/monitoring` }>
					{ __( 'Monitoring' ) }
				</SidebarMenuItem>
			) }
			{ isAvailable( siteLogsRoute ) && siteTypeSupports.logs && (
				<SidebarExpandableMenuItem
					label={ __( 'Logs' ) }
					icon={ formatListBullets }
					to={ `/sites/${ siteSlug }/logs` }
				>
					<SidebarMenuItem to={ `/sites/${ siteSlug }/logs/activity` }>
						{ __( 'Activity' ) }
					</SidebarMenuItem>
					<SidebarMenuItem to={ `/sites/${ siteSlug }/logs/php` }>
						{ __( 'PHP errors' ) }
					</SidebarMenuItem>
					<SidebarMenuItem to={ `/sites/${ siteSlug }/logs/server` }>
						{ __( 'Web server' ) }
					</SidebarMenuItem>
				</SidebarExpandableMenuItem>
			) }
			{ isAvailable( siteScanRoute ) &&
				siteTypeSupports.scan &&
				( hasHostingFeature( site, HostingFeatures.SCAN_SELF_SERVE ) ? (
					<SidebarExpandableMenuItem
						label={ __( 'Scan' ) }
						icon={ shield }
						to={ `/sites/${ siteSlug }/scan` }
					>
						<SidebarMenuItem to={ `/sites/${ siteSlug }/scan/active` }>
							{ __( 'Active threats' ) }
						</SidebarMenuItem>
						<SidebarMenuItem to={ `/sites/${ siteSlug }/scan/history` }>
							{ __( 'History' ) }
						</SidebarMenuItem>
					</SidebarExpandableMenuItem>
				) : (
					<SidebarMenuItem icon={ shield } to={ `/sites/${ siteSlug }/scan` }>
						{ __( 'Scan' ) }
					</SidebarMenuItem>
				) ) }
			{ isEnabled( 'hosting/edge-rules' ) &&
				isAvailable( siteEdgeRulesRoute ) &&
				siteTypeSupports.edgeRules && (
					<SidebarMenuItem icon={ cloud } to={ `/sites/${ siteSlug }/edge-rules` }>
						<Stack gap="sm" align="center" justify="flex-start" render={ <span /> }>
							<span>{ __( 'Edge rules' ) }</span>
							<UnreleasedBadge />
						</Stack>
					</SidebarMenuItem>
				) }
			{ isAvailable( siteDeploymentsRoute ) && siteTypeSupports.deployments && (
				<SidebarMenuItem icon={ code } to={ `/sites/${ siteSlug }/deployments` }>
					{ __( 'Deployments' ) }
				</SidebarMenuItem>
			) }
			{ isAvailable( siteSettingsRoute ) &&
				siteTypeSupports.settings &&
				site.capabilities?.manage_options &&
				! isSelfHostedJetpackConnected( site ) && (
					<SidebarMenuItem
						icon={ settings }
						to={ `/sites/${ siteSlug }/settings` }
						// Settings would otherwise highlight together with the AI tools item.
						activeOptions={ showAITools && isOnAITools ? { exact: true } : undefined }
					>
						{ __( 'Settings' ) }
					</SidebarMenuItem>
				) }
		</SidebarMenu>
	);
}
