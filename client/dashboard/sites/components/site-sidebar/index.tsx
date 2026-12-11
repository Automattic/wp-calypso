import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { isSupportSession } from '@automattic/calypso-support-session';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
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
	tag,
} from '@wordpress/icons';
import {
	siteRoute,
	siteOverviewRoute,
	siteOffersRoute,
	siteDeploymentsRoute,
	siteEdgeRulesRoute,
	sitePerformanceRoute,
	siteMonitoringRoute,
	siteLogsRoute,
	siteScanRoute,
	siteBackupsRoute,
	siteDomainsRoute,
	siteSettingsRoute,
} from '../../../app/router/sites';
import {
	SidebarBackButton,
	SidebarExpandableMenuItem,
	SidebarMenu,
	SidebarMenuItem,
} from '../../../components/sidebar-menu';
import { UnreleasedBadge } from '../../../components/unreleased-badge';
import { useIsFrustrationLed } from '../../../frustration-led/store';
import { isFrustrationPrototypeEnabled } from '../../../frustration-led/utils';
import { useOfferStatus } from '../../../offers/hooks/use-offer-status';
import { getSiteOffers } from '../../../offers/site-offers';
import { useOffersPrototype } from '../../../offers/store';
import { isOffersPrototypeEnabled } from '../../../offers/utils';
import { wpcomLink } from '../../../utils/link';
import { hasHostingFeature } from '../../../utils/site-features';
import { hasSiteTrialEnded } from '../../../utils/site-plan';
import { isSiteMigrationInProgress } from '../../../utils/site-status';
import { isSelfHostedJetpackConnected } from '../../../utils/site-types';
import SidebarEnvironmentSwitcher from '../../staging-site/components/sidebar-environment-switcher';
import { canSwitchEnvironment } from '../../staging-site/utils';
import { getSiteTypeFeatureSupports } from '../../utils/type-feature-support';
import SiteSwitcherItem from './site-switcher-item';
import type { HostingFeatureSlug, Site } from '@automattic/api-core';
import type { AnyRoute } from '@tanstack/react-router';

export default function SiteSidebar() {
	const { siteSlug } = siteRoute.useParams();
	const { data: site } = useQuery( siteBySlugQuery( siteSlug ) );

	if ( ! site ) {
		return null;
	}

	return (
		<VStack spacing={ 2 }>
			<SidebarBackButton to="/sites">{ __( 'Back to Sites' ) }</SidebarBackButton>
			<VStack spacing={ 4 }>
				<SidebarMenu>
					<SiteSwitcherItem site={ site } />
					{ canSwitchEnvironment( site ) && <SidebarEnvironmentSwitcher site={ site } /> }
				</SidebarMenu>
				<SiteMenuSidebar site={ site } />
			</VStack>
		</VStack>
	);
}

/** The Offers item for one site, badged with its featured offer while it's live. */
function SiteOffersMenuItem( { site }: { site: Site } ) {
	const { surfaces } = useOffersPrototype();
	const { offer, isLive } = useOfferStatus( getSiteOffers( site ).featuredOfferId );

	if ( ! surfaces.offersPage ) {
		return null;
	}

	return (
		<SidebarMenuItem
			icon={ tag }
			to={ `/sites/${ site.slug }/offers` }
			badge={ isLive ? `${ offer.discountLabel } ${ offer.discountNote }` : undefined }
		>
			{ __( 'Offers' ) }
		</SidebarMenuItem>
	);
}

function SiteMenuSidebar( { site }: { site: Site } ) {
	const siteSlug = site.slug;
	const siteTypeSupports = getSiteTypeFeatureSupports( site );
	// Frustration-led prototype: locked developer tools collapse into one "Developer tools" item.
	const isFrustrationLed = useIsFrustrationLed() && isFrustrationPrototypeEnabled();
	const isCollapsedIntoTools = ( feature: HostingFeatureSlug ) =>
		isFrustrationLed && ! hasHostingFeature( site, feature );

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

	const isAvailable = ( route: AnyRoute ) =>
		! site.__inaccessible_jetpack_error ||
		route.options.staticData?.availableToInaccessibleJetpackSites;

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
			{ isOffersPrototypeEnabled() && isAvailable( siteOffersRoute ) && (
				<SiteOffersMenuItem site={ site } />
			) }
			{ isAvailable( siteDomainsRoute ) && siteTypeSupports.domains && (
				<SidebarMenuItem icon={ globe } to={ `/sites/${ siteSlug }/domains` }>
					{ __( 'Domains' ) }
				</SidebarMenuItem>
			) }
			{ isAvailable( siteBackupsRoute ) &&
				siteTypeSupports.backups &&
				! isCollapsedIntoTools( HostingFeatures.BACKUPS_SELF_SERVE ) && (
					<SidebarMenuItem icon={ backup } to={ `/sites/${ siteSlug }/backups` }>
						{ __( 'Backups' ) }
					</SidebarMenuItem>
				) }
			{ isAvailable( sitePerformanceRoute ) &&
				siteTypeSupports.performance &&
				! isCollapsedIntoTools( HostingFeatures.PERFORMANCE ) && (
					<SidebarMenuItem icon={ chartBar } to={ `/sites/${ siteSlug }/performance` }>
						{ __( 'Performance' ) }
					</SidebarMenuItem>
				) }
			{ isAvailable( siteMonitoringRoute ) &&
				siteTypeSupports.monitoring &&
				! isCollapsedIntoTools( HostingFeatures.MONITOR ) && (
					<SidebarMenuItem icon={ pending } to={ `/sites/${ siteSlug }/monitoring` }>
						{ __( 'Monitoring' ) }
					</SidebarMenuItem>
				) }
			{ isAvailable( siteLogsRoute ) &&
				siteTypeSupports.logs &&
				! isCollapsedIntoTools( HostingFeatures.LOGS ) && (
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
				! isCollapsedIntoTools( HostingFeatures.SCAN_SELF_SERVE ) &&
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
				siteTypeSupports.edgeRules &&
				! isCollapsedIntoTools( HostingFeatures.EDGE_RULES ) && (
					<SidebarMenuItem icon={ cloud } to={ `/sites/${ siteSlug }/edge-rules` }>
						<HStack as="span" spacing={ 2 } justify="flex-start" expanded={ false }>
							<span>{ __( 'Edge rules' ) }</span>
							<UnreleasedBadge />
						</HStack>
					</SidebarMenuItem>
				) }
			{ isAvailable( siteDeploymentsRoute ) &&
				siteTypeSupports.deployments &&
				! isCollapsedIntoTools( HostingFeatures.DEPLOYMENT ) && (
					<SidebarMenuItem icon={ code } to={ `/sites/${ siteSlug }/deployments` }>
						{ __( 'Deployments' ) }
					</SidebarMenuItem>
				) }
			{ isAvailable( siteSettingsRoute ) &&
				siteTypeSupports.settings &&
				site.capabilities?.manage_options &&
				! isSelfHostedJetpackConnected( site ) && (
					<SidebarMenuItem icon={ settings } to={ `/sites/${ siteSlug }/settings` }>
						{ __( 'Settings' ) }
					</SidebarMenuItem>
				) }
		</SidebarMenu>
	);
}
