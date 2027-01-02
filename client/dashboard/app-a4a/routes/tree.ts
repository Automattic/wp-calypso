import { isEnabled } from '@automattic/calypso-config';
import { agencyAIConnectRoute } from './agency/ai/connect/route';
import { agencyAIPromptsRoute } from './agency/ai/prompts/route';
import { agencyAIReadRoute } from './agency/ai/read/route';
import { agencyAIRoute, agencyAIIndexRoute } from './agency/ai/route';
import { agencyAIWriteRoute } from './agency/ai/write/route';
import { agencyDashboardRoute } from './agency/dashboard/route';
import { agencyTeamRoute } from './agency/team/route';
import { amplifyLegacyRedirectRoute, amplifyLegacySubpageRedirectRoute } from './amplify/route';
import { clientRoute } from './client/route';
import { clientSubscriptionsRoute } from './client/subscriptions/route';
import { devToolsRoute } from './dev-tools/route';
import { exclusiveOffersRoute } from './exclusive-offers/route';
import {
	hostingRoute,
	hostingIndexRoute,
	hostingWpcomRoute,
	hostingPressableRoute,
	hostingVipRoute,
	hostingReferEnterpriseHostingRoute,
	hostingReferPressablePremiumPlanRoute,
} from './hosting/route';
import { libraryRoute } from './library/route';
import { marketplaceRoute } from './marketplace/route';
import { migrationsRoute } from './migrations/route';
import { overviewRoute } from './overview/route';
import { partnerDirectoryDetailsRoute } from './partner-directory/details/route';
import { partnerDirectoryExpertiseRoute } from './partner-directory/expertise/route';
import { partnerDirectoryLeadMatchingPreferencesRoute } from './partner-directory/lead-matching/preferences/route';
import {
	partnerDirectoryLeadMatchingRoute,
	partnerDirectoryLeadMatchingIndexRoute,
} from './partner-directory/lead-matching/route';
import { partnerDirectoryRoute, partnerDirectoryIndexRoute } from './partner-directory/route';
import { paymentGatewaysRoute } from './payment-gateways/route';
import { paymentGatewaysSetupRoute } from './payment-gateways/setup/gateway/site/route';
import { payoutSettingsRoute } from './payout-settings/route';
import { productsRoute } from './products/route';
import { prospectReportsRoute, prospectReportsIndexRoute } from './prospect-reports/route';
import { purchasesCrmDownloadsRoute } from './purchases/crm-downloads/license/route';
import { purchasesRoute, purchasesIndexRoute } from './purchases/route';
import { referralCheckoutRoute } from './referral-checkout/route';
import { referralOrdersRoute } from './referrals/referral/orders/route';
import { referralPurchasesRoute } from './referrals/referral/purchases/route';
import { referralRoute, referralIndexRoute } from './referrals/referral/route';
import { referralsRoute } from './referrals/route';
import { agencyRoute } from './route';
import { agencySitesRoute } from './sites/route';
import { agencySiteBackupDownloadRoute } from './sites/site/backups/backup/download/route';
import { agencySiteBackupRestoreRoute } from './sites/site/backups/backup/restore/route';
import {
	agencySiteBackupRoute,
	agencySiteBackupIndexRoute,
} from './sites/site/backups/backup/route';
import { agencySiteBackupsRoute, agencySiteBackupsIndexRoute } from './sites/site/backups/route';
import {
	agencySiteDeploymentsRoute,
	agencySiteDeploymentsIndexRoute,
} from './sites/site/deployments/route';
import { agencySiteEdgeRulesAddRoute } from './sites/site/edge-rules/add/route';
import {
	agencySiteEdgeRulesRoute,
	agencySiteEdgeRulesIndexRoute,
} from './sites/site/edge-rules/route';
import { agencySiteEdgeRulesEditRoute } from './sites/site/edge-rules/rule/edit/route';
import { agencySiteLogsActivityRoute } from './sites/site/logs/activity/route';
import { agencySiteLogsRoute, agencySiteLogsIndexRoute } from './sites/site/logs/route';
import { agencySiteMonitoringRoute } from './sites/site/monitoring/route';
import { agencySitePerformanceBackendDatabaseRoute } from './sites/site/performance/backend/database/route';
import { agencySitePerformanceBackendExternalRequestsRoute } from './sites/site/performance/backend/external-requests/route';
import { agencySitePerformanceBackendRequestsRoute } from './sites/site/performance/backend/requests/route';
import {
	agencySitePerformanceBackendRoute,
	agencySitePerformanceBackendIndexRoute,
} from './sites/site/performance/backend/route';
import { agencySitePerformanceBackendTransactionsRoute } from './sites/site/performance/backend/transactions/route';
import { agencySitePerformanceBackendWordPressRoute } from './sites/site/performance/backend/wordpress/route';
import { agencySitePerformanceFrontendRoute } from './sites/site/performance/frontend/route';
import {
	agencySitePerformanceRoute,
	agencySitePerformanceIndexRoute,
} from './sites/site/performance/route';
import { agencySiteRoute, agencySiteOverviewRoute } from './sites/site/route';
import { agencySiteScanActiveRoute } from './sites/site/scan/active/route';
import { agencySiteScanHistoryRoute } from './sites/site/scan/history/route';
import { agencySiteScanRoute, agencySiteScanIndexRoute } from './sites/site/scan/route';
import { agencySiteSettingsAgencyRoute } from './sites/site/settings/agency/route';
import { agencySiteSettingsAIToolsReadRoute } from './sites/site/settings/ai-tools/read/route';
import {
	agencySiteSettingsAIToolsRoute,
	agencySiteSettingsAIToolsIndexRoute,
} from './sites/site/settings/ai-tools/route';
import { agencySiteSettingsAIToolsSetupRoute } from './sites/site/settings/ai-tools/setup/route';
import { agencySiteSettingsAIToolsWriteRoute } from './sites/site/settings/ai-tools/write/route';
import { agencySiteSettingsApmRoute } from './sites/site/settings/apm/route';
import { agencySiteSettingsCachingRoute } from './sites/site/settings/caching/route';
import { agencySiteSettingsCrontabAddRoute } from './sites/site/settings/crontab/add/route';
import { agencySiteSettingsCrontabEditRoute } from './sites/site/settings/crontab/cron/edit/route';
import {
	agencySiteSettingsCrontabRoute,
	agencySiteSettingsCrontabIndexRoute,
} from './sites/site/settings/crontab/route';
import { agencySiteSettingsDatabaseRoute } from './sites/site/settings/database/route';
import { agencySiteSettingsDefensiveModeRoute } from './sites/site/settings/defensive-mode/route';
import { agencySiteSettingsHundredYearPlanRoute } from './sites/site/settings/hundred-year-plan/route';
import { agencySiteSettingsPhpRoute } from './sites/site/settings/php/route';
import { agencySiteSettingsPrimaryDataCenterRoute } from './sites/site/settings/primary-data-center/route';
import { agencySiteSettingsRepositoriesConnectRoute } from './sites/site/settings/repositories/connect/route';
import { agencySiteSettingsRepositoriesManageRoute } from './sites/site/settings/repositories/manage/deployment/route';
import {
	agencySiteSettingsRepositoriesRoute,
	agencySiteSettingsRepositoriesIndexRoute,
} from './sites/site/settings/repositories/route';
import { agencySiteSettingsRoute, agencySiteSettingsIndexRoute } from './sites/site/settings/route';
import { agencySiteSettingsSftpSshRoute } from './sites/site/settings/sftp-ssh/route';
import { agencySiteSettingsSiteRedirectRoute } from './sites/site/settings/site-redirect/route';
import { agencySiteSettingsSiteVisibilityRoute } from './sites/site/settings/site-visibility/route';
import { agencySiteSettingsStaticFile404Route } from './sites/site/settings/static-file-404/route';
import { agencySiteSettingsSubscriptionGiftingRoute } from './sites/site/settings/subscription-gifting/route';
import { agencySiteSettingsTransferSiteRoute } from './sites/site/settings/transfer-site/route';
import { agencySiteSettingsWebApplicationFirewallRoute } from './sites/site/settings/web-application-firewall/route';
import { agencySiteSettingsWordPressRoute } from './sites/site/settings/wordpress/route';
import { agencySiteSettingsWpcomLoginRoute } from './sites/site/settings/wpcom-login/route';
import { teamInviteAcceptRoute } from './team/invite/accept/route';
import { tiersRoute } from './tiers/route';
import {
	wooPaymentsLegacyRedirectRoute,
	wooPaymentsSetupLegacyRedirectRoute,
} from './woopayments/route';

export const createAgencyRoutes = () => [
	teamInviteAcceptRoute,
	agencyRoute.addChildren( [
		// Home
		overviewRoute,

		// Clients
		agencySitesRoute,
		agencySiteRoute.addChildren( [
			agencySiteOverviewRoute,
			agencySiteBackupsRoute.addChildren( [
				agencySiteBackupsIndexRoute,
				agencySiteBackupRoute.addChildren( [
					agencySiteBackupIndexRoute,
					agencySiteBackupRestoreRoute,
					agencySiteBackupDownloadRoute,
				] ),
			] ),
			agencySiteScanRoute.addChildren( [
				agencySiteScanIndexRoute,
				agencySiteScanActiveRoute,
				agencySiteScanHistoryRoute,
			] ),
			agencySitePerformanceRoute.addChildren( [
				agencySitePerformanceIndexRoute,
				agencySitePerformanceFrontendRoute,
				agencySitePerformanceBackendRoute.addChildren( [
					agencySitePerformanceBackendIndexRoute,
					agencySitePerformanceBackendTransactionsRoute,
					agencySitePerformanceBackendWordPressRoute,
					agencySitePerformanceBackendDatabaseRoute,
					agencySitePerformanceBackendExternalRequestsRoute,
					agencySitePerformanceBackendRequestsRoute,
				] ),
			] ),
			agencySiteMonitoringRoute,
			agencySiteLogsRoute.addChildren( [ agencySiteLogsIndexRoute, agencySiteLogsActivityRoute ] ),
			...( isEnabled( 'hosting/edge-rules' )
				? [
						agencySiteEdgeRulesRoute.addChildren( [
							agencySiteEdgeRulesIndexRoute,
							agencySiteEdgeRulesAddRoute,
							agencySiteEdgeRulesEditRoute,
						] ),
					]
				: [] ),
			agencySiteDeploymentsRoute.addChildren( [ agencySiteDeploymentsIndexRoute ] ),
			agencySiteSettingsRoute.addChildren( [
				agencySiteSettingsIndexRoute,
				agencySiteSettingsTransferSiteRoute,

				// General
				agencySiteSettingsSiteVisibilityRoute,
				agencySiteSettingsAIToolsRoute.addChildren( [
					agencySiteSettingsAIToolsIndexRoute,
					agencySiteSettingsAIToolsReadRoute,
					agencySiteSettingsAIToolsWriteRoute,
					agencySiteSettingsAIToolsSetupRoute,
				] ),
				agencySiteSettingsSubscriptionGiftingRoute,
				agencySiteSettingsAgencyRoute,
				agencySiteSettingsHundredYearPlanRoute,
				agencySiteSettingsSiteRedirectRoute,

				// Server
				agencySiteSettingsWordPressRoute,
				agencySiteSettingsPhpRoute,
				agencySiteSettingsSftpSshRoute,
				agencySiteSettingsCrontabRoute.addChildren( [
					agencySiteSettingsCrontabIndexRoute,
					agencySiteSettingsCrontabAddRoute,
					agencySiteSettingsCrontabEditRoute,
				] ),
				agencySiteSettingsRepositoriesRoute.addChildren( [
					agencySiteSettingsRepositoriesIndexRoute,
					agencySiteSettingsRepositoriesConnectRoute,
					agencySiteSettingsRepositoriesManageRoute,
				] ),
				agencySiteSettingsDatabaseRoute,
				agencySiteSettingsPrimaryDataCenterRoute,
				agencySiteSettingsStaticFile404Route,
				agencySiteSettingsCachingRoute,
				...( isEnabled( 'performance/apm' ) ? [ agencySiteSettingsApmRoute ] : [] ),

				// Security
				agencySiteSettingsWebApplicationFirewallRoute,
				agencySiteSettingsWpcomLoginRoute,
				agencySiteSettingsDefensiveModeRoute,
			] ),
		] ),
		devToolsRoute,
		migrationsRoute,
		prospectReportsRoute.addChildren( [ prospectReportsIndexRoute ] ),
		amplifyLegacyRedirectRoute,
		amplifyLegacySubpageRedirectRoute,

		// Marketplace
		marketplaceRoute,
		hostingRoute.addChildren( [
			hostingIndexRoute,
			hostingWpcomRoute,
			hostingPressableRoute,
			hostingVipRoute,
			hostingReferEnterpriseHostingRoute,
			hostingReferPressablePremiumPlanRoute,
		] ),
		productsRoute,
		purchasesRoute.addChildren( [ purchasesIndexRoute, purchasesCrmDownloadsRoute ] ),
		exclusiveOffersRoute,
		referralCheckoutRoute,

		// Grow
		libraryRoute,
		partnerDirectoryRoute.addChildren( [
			partnerDirectoryIndexRoute,
			partnerDirectoryExpertiseRoute,
			partnerDirectoryDetailsRoute,
			partnerDirectoryLeadMatchingRoute.addChildren( [
				partnerDirectoryLeadMatchingIndexRoute,
				partnerDirectoryLeadMatchingPreferencesRoute,
			] ),
		] ),
		tiersRoute,

		// Earn
		referralsRoute,
		referralRoute.addChildren( [
			referralIndexRoute,
			referralOrdersRoute,
			referralPurchasesRoute,
		] ),
		paymentGatewaysRoute,
		paymentGatewaysSetupRoute,
		wooPaymentsLegacyRedirectRoute,
		wooPaymentsSetupLegacyRedirectRoute,
		payoutSettingsRoute,

		// Agency
		agencyTeamRoute,
		agencyAIRoute.addChildren( [
			agencyAIIndexRoute,
			agencyAIReadRoute,
			agencyAIWriteRoute,
			agencyAIPromptsRoute,
			agencyAIConnectRoute,
		] ),
		agencyDashboardRoute,
	] ),
];

export const createAgencyClientRoutes = () => [ clientRoute, clientSubscriptionsRoute ];
