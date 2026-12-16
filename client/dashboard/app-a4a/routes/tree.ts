import { isEnabled } from '@automattic/calypso-config';
import { mcpConnectRoute } from './agency/ai/connect/route';
import { mcpStarterPromptsRoute } from './agency/ai/prompts/route';
import { mcpReadToolsRoute } from './agency/ai/read/route';
import { mcpRoute, mcpOverviewRoute } from './agency/ai/route';
import { mcpWriteToolsRoute } from './agency/ai/write/route';
import { agencyDashboardOptInRoute } from './agency/dashboard/route';
import { agencyTeamRoute } from './agency/team/route';
import {
	agencyAmplifyLegacyRedirectRoute,
	agencyAmplifyLegacySubpageRedirectRoute,
} from './amplify/route';
import { agencyClientRoute } from './client/route';
import { agencyClientSubscriptionsRoute } from './client/subscriptions/route';
import { devToolsRoute } from './dev-tools/route';
import { exclusiveOffersRoute } from './exclusive-offers/route';
import {
	marketplaceHostingRoute,
	marketplaceHostingIndexRoute,
	marketplaceHostingWpcomRoute,
	marketplaceHostingPressableRoute,
	marketplaceHostingVipRoute,
	marketplaceHostingReferEnterpriseRoute,
	marketplaceHostingReferPremiumRoute,
} from './hosting/route';
import { learnRoute } from './library/route';
import { marketplaceRoute } from './marketplace/route';
import { earnMigrationsRoute } from './migrations/route';
import { agencyOverviewRoute } from './overview/route';
import { agencyPartnerDirectoryDetailsRoute } from './partner-directory/details/route';
import { agencyPartnerDirectoryExpertiseRoute } from './partner-directory/expertise/route';
import { agencyPartnerDirectoryLeadMatchingPreferencesRoute } from './partner-directory/lead-matching/preferences/route';
import {
	agencyPartnerDirectoryLeadMatchingRoute,
	agencyPartnerDirectoryLeadMatchingIndexRoute,
} from './partner-directory/lead-matching/route';
import {
	agencyPartnerDirectoryRoute,
	agencyPartnerDirectoryIndexRoute,
} from './partner-directory/route';
import { earnPayoutSettingsRoute } from './payout-settings/route';
import { marketplaceProductsRoute } from './products/route';
import { agencyAmplifyRoute, agencyAmplifyOverviewRoute } from './prospect-reports/route';
import { marketplacePurchasesCrmDownloadsRoute } from './purchases/crm-downloads/license/route';
import { marketplacePurchasesRoute, marketplacePurchasesIndexRoute } from './purchases/route';
import { marketplaceReferralCheckoutRoute } from './referral-checkout/route';
import { earnReferralOrdersRoute } from './referrals/referral/orders/route';
import { earnReferralPurchasesRoute } from './referrals/referral/purchases/route';
import { earnReferralRoute, earnReferralOverviewRoute } from './referrals/referral/route';
import { earnReferralsRoute } from './referrals/route';
import { agencyRoute } from './route';
import { agencySitesRoute } from './sites/route';
import { agencySiteBackupDownloadRoute } from './sites/site/backups/backup/download/route';
import { agencySiteBackupRestoreRoute } from './sites/site/backups/backup/restore/route';
import {
	agencySiteBackupDetailRoute,
	agencySiteBackupDetailIndexRoute,
} from './sites/site/backups/backup/route';
import { agencySiteBackupsRoute, agencySiteBackupsIndexRoute } from './sites/site/backups/route';
import {
	agencySiteDeploymentsRoute,
	agencySiteDeploymentsListRoute,
} from './sites/site/deployments/route';
import { agencySiteEdgeRulesAddRoute } from './sites/site/edge-rules/add/route';
import {
	agencySiteEdgeRulesRoute,
	agencySiteEdgeRulesIndexRoute,
} from './sites/site/edge-rules/route';
import { agencySiteEdgeRulesEditRoute } from './sites/site/edge-rules/rule/edit/route';
import { agencySiteActivityRoute } from './sites/site/logs/activity/route';
import { agencySiteLogsRoute, agencySiteLogsIndexRoute } from './sites/site/logs/route';
import { agencySiteMonitoringRoute } from './sites/site/monitoring/route';
import { agencySitePerformanceBackendDatabaseRoute } from './sites/site/performance/backend/database/route';
import { agencySitePerformanceBackendExternalRequestsRoute } from './sites/site/performance/backend/external-requests/route';
import { agencySitePerformanceBackendRequestDetailRoute } from './sites/site/performance/backend/requests/route';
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
import { agencySiteSettingsPHPRoute } from './sites/site/settings/php/route';
import { agencySiteSettingsPrimaryDataCenterRoute } from './sites/site/settings/primary-data-center/route';
import { agencySiteSettingsRepositoriesConnectRoute } from './sites/site/settings/repositories/connect/route';
import { agencySiteSettingsRepositoriesManageRoute } from './sites/site/settings/repositories/manage/deployment/route';
import {
	agencySiteSettingsRepositoriesRoute,
	agencySiteSettingsRepositoriesIndexRoute,
} from './sites/site/settings/repositories/route';
import { agencySiteSettingsRoute, agencySiteSettingsIndexRoute } from './sites/site/settings/route';
import { agencySiteSettingsSftpSshRoute } from './sites/site/settings/sftp-ssh/route';
import { agencySiteSettingsRedirectRoute } from './sites/site/settings/site-redirect/route';
import { agencySiteSettingsSiteVisibilityRoute } from './sites/site/settings/site-visibility/route';
import { agencySiteSettingsStaticFile404Route } from './sites/site/settings/static-file-404/route';
import { agencySiteSettingsSubscriptionGiftingRoute } from './sites/site/settings/subscription-gifting/route';
import { agencySiteSettingsTransferSiteRoute } from './sites/site/settings/transfer-site/route';
import { agencySiteSettingsWebApplicationFirewallRoute } from './sites/site/settings/web-application-firewall/route';
import { agencySiteSettingsWordPressRoute } from './sites/site/settings/wordpress/route';
import { agencySiteSettingsWpcomLoginRoute } from './sites/site/settings/wpcom-login/route';
import { agencyTeamAcceptInviteRoute } from './team/invite/accept/route';
import { agencyTiersRoute } from './tiers/route';
import { earnWooPaymentsRoute } from './woopayments/route';
import { earnWooPaymentsSetupRoute } from './woopayments/setup/site/route';

export const createAgencyRoutes = () => [
	agencyTeamAcceptInviteRoute,
	agencyRoute.addChildren( [
		agencyOverviewRoute,
		agencyTiersRoute,
		agencyAmplifyRoute.addChildren( [ agencyAmplifyOverviewRoute ] ),
		agencyAmplifyLegacyRedirectRoute,
		agencyAmplifyLegacySubpageRedirectRoute,
		agencyPartnerDirectoryRoute.addChildren( [
			agencyPartnerDirectoryIndexRoute,
			agencyPartnerDirectoryExpertiseRoute,
			agencyPartnerDirectoryDetailsRoute,
			agencyPartnerDirectoryLeadMatchingRoute.addChildren( [
				agencyPartnerDirectoryLeadMatchingIndexRoute,
				agencyPartnerDirectoryLeadMatchingPreferencesRoute,
			] ),
		] ),
		marketplaceRoute,
		marketplaceHostingRoute.addChildren( [
			marketplaceHostingIndexRoute,
			marketplaceHostingWpcomRoute,
			marketplaceHostingPressableRoute,
			marketplaceHostingVipRoute,
			marketplaceHostingReferEnterpriseRoute,
			marketplaceHostingReferPremiumRoute,
		] ),
		marketplaceProductsRoute,
		marketplaceReferralCheckoutRoute,
		marketplacePurchasesRoute.addChildren( [
			marketplacePurchasesIndexRoute,
			marketplacePurchasesCrmDownloadsRoute,
		] ),
		exclusiveOffersRoute,
		learnRoute,
		devToolsRoute,
		mcpRoute.addChildren( [
			mcpOverviewRoute,
			mcpReadToolsRoute,
			mcpWriteToolsRoute,
			mcpStarterPromptsRoute,
			mcpConnectRoute,
		] ),
		agencySitesRoute,
		agencyTeamRoute,
		agencyDashboardOptInRoute,
		earnReferralsRoute,
		earnWooPaymentsRoute,
		earnWooPaymentsSetupRoute,
		earnMigrationsRoute,
		earnPayoutSettingsRoute,
		earnReferralRoute.addChildren( [
			earnReferralOverviewRoute,
			earnReferralOrdersRoute,
			earnReferralPurchasesRoute,
		] ),
		agencySiteRoute.addChildren( [
			agencySiteOverviewRoute,
			agencySiteBackupsRoute.addChildren( [
				agencySiteBackupsIndexRoute,
				agencySiteBackupDetailRoute.addChildren( [
					agencySiteBackupDetailIndexRoute,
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
					agencySitePerformanceBackendRequestDetailRoute,
				] ),
			] ),
			agencySiteMonitoringRoute,
			agencySiteLogsRoute.addChildren( [ agencySiteLogsIndexRoute, agencySiteActivityRoute ] ),
			...( isEnabled( 'hosting/edge-rules' )
				? [
						agencySiteEdgeRulesRoute.addChildren( [
							agencySiteEdgeRulesIndexRoute,
							agencySiteEdgeRulesAddRoute,
							agencySiteEdgeRulesEditRoute,
						] ),
					]
				: [] ),
			agencySiteDeploymentsRoute.addChildren( [ agencySiteDeploymentsListRoute ] ),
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
				agencySiteSettingsRedirectRoute,

				// Server
				agencySiteSettingsWordPressRoute,
				agencySiteSettingsPHPRoute,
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
	] ),
];

export const createAgencyClientRoutes = () => [ agencyClientRoute, agencyClientSubscriptionsRoute ];
