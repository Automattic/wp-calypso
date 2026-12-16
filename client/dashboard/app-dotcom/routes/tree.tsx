import { isEnabled } from '@automattic/calypso-config';
import { createLazyRoute } from '@tanstack/react-router';
import { domainsContactInfoRoute } from './domains/contact-info/route';
import { domainContactInfoRoute } from './domains/domain/contact-info/route';
import { domainContactVerificationRoute } from './domains/domain/contact-verification/route';
import { domainDiagnosticsRoute } from './domains/domain/diagnostics/route';
import { domainDnsAddRoute } from './domains/domain/dns/add/route';
import { domainDnsEditRoute } from './domains/domain/dns/edit/route';
import { domainDnsIndexRoute, domainDnsRoute } from './domains/domain/dns/route';
import { domainConnectionSetupRoute } from './domains/domain/domain-connection-setup/route';
import { domainTransferSetupRoute } from './domains/domain/domain-transfer-setup/route';
import { domainForwardingAddRoute } from './domains/domain/forwarding/add/route';
import { domainForwardingEditRoute } from './domains/domain/forwarding/edit/forwarding/route';
import {
	domainForwardingIndexRoute,
	domainForwardingRoute,
} from './domains/domain/forwarding/route';
import { domainGlueRecordsAddRoute } from './domains/domain/glue-records/add/route';
import { domainGlueRecordsEditRoute } from './domains/domain/glue-records/edit/name-server/route';
import {
	domainGlueRecordsIndexRoute,
	domainGlueRecordsRoute,
} from './domains/domain/glue-records/route';
import { domainNameServersRoute } from './domains/domain/name-servers/route';
import { domainOverviewRoute, domainRoute } from './domains/domain/route';
import { domainSecurityRoute } from './domains/domain/security/route';
import { domainTransferToAnyUserRoute } from './domains/domain/transfer/any-user/route';
import { domainTransferToOtherSiteRoute } from './domains/domain/transfer/other-site/route';
import { domainTransferToOtherUserRoute } from './domains/domain/transfer/other-user/route';
import { domainTransferRoute, domainTransferIndexRoute } from './domains/domain/transfer/route';
import { domainsIndexRoute, domainsRoute } from './domains/route';
import { emailRedirectRoute } from './email/route';
import { emailsAddForwarderRoute } from './emails/add-forwarder/route';
import { emailsAddMailboxRoute } from './emails/add-mailbox/domain/provider/interval/route';
import { emailsChooseDomainRoute } from './emails/choose-domain/route';
import { emailsChooseEmailSolutionDomainRoute } from './emails/choose-email-solution/domain/route';
import { emailsChooseEmailSolutionRoute } from './emails/choose-email-solution/route';
import { emailsDomainRedirectRoute } from './emails/domain/route';
import { emailsMailboxesReadyRoute } from './emails/mailboxes-ready/domain/route';
import { emailsIndexRoute, emailsRoute } from './emails/route';
import { emailsSetUpMailboxRoute } from './emails/set-up-mailbox/domain/route';
import { accountRoute } from './me/account/route';
import { agentLegacyRedirectRoute } from './me/agent/route';
import { aiAgentsConnectRoute, aiAgentsConnectIndexRoute } from './me/ai-agents/connect/route';
import { aiAgentsConnectSetupRoute } from './me/ai-agents/connect/setup/route';
import { aiAgentsPermissionsReadRoute } from './me/ai-agents/permissions/read/route';
import {
	aiAgentsPermissionsRoute,
	aiAgentsPermissionsIndexRoute,
} from './me/ai-agents/permissions/route';
import { aiAgentsPermissionsSitesRoute } from './me/ai-agents/permissions/sites/route';
import { aiAgentsPermissionsWriteRoute } from './me/ai-agents/permissions/write/route';
import { aiAgentsRoute, aiAgentsIndexRoute } from './me/ai-agents/route';
import { aiAgentsWordPressAgentRoute } from './me/ai-agents/wordpress-agent/route';
import { appsRedirectRoute } from './me/apps/route';
import { billingHistoryReceiptRoute } from './me/billing/history/receipt/route';
import { billingHistoryRoute, billingHistoryIndexRoute } from './me/billing/history/route';
import {
	billingMonetizeSubscriptionsRoute,
	billingMonetizeSubscriptionsIndexRoute,
} from './me/billing/monetize-subscriptions/route';
import { billingMonetizeSubscriptionRoute } from './me/billing/monetize-subscriptions/subscription/route';
import { billingPaymentMethodsAddRoute } from './me/billing/payment-methods/add/route';
import {
	billingPaymentMethodsRoute,
	billingPaymentMethodsIndexRoute,
} from './me/billing/payment-methods/route';
import { billingPurchaseCancelRoute } from './me/billing/purchases/purchase/cancel/route';
import { billingPurchaseMoveRoute } from './me/billing/purchases/purchase/move/route';
import { billingPurchasePaymentMethodChangeRoute } from './me/billing/purchases/purchase/payment-method/change/route';
import {
	billingPurchaseRoute,
	billingPurchaseIndexRoute,
} from './me/billing/purchases/purchase/route';
import { billingPurchaseSiteActionsRoute } from './me/billing/purchases/purchase/site-actions/action/route';
import { billingPurchasesRoute, billingPurchasesIndexRoute } from './me/billing/purchases/route';
import { billingRoute, billingIndexRoute } from './me/billing/route';
import { billingTaxDetailsRoute } from './me/billing/tax-details/route';
import { blockedSitesLegacyRedirectRoute } from './me/blocked-sites/route';
import { getAppsRedirectRoute } from './me/get-apps/route';
import { mcpLegacySubpageRedirectRoute, mcpLegacyRedirectRoute } from './me/mcp/route';
import { meNotificationsCommentsRoute } from './me/notifications/comments/route';
import { meNotificationsEmailsRoute } from './me/notifications/emails/route';
import { meNotificationsExtrasRoute } from './me/notifications/extras/route';
import { meNotificationsRoute, meNotificationsIndexRoute } from './me/notifications/route';
import { meNotificationsSitesRoute } from './me/notifications/sites/route';
import { preferencesAppearanceRoute } from './me/preferences/appearance/route';
import { preferencesBlockedSitesRoute } from './me/preferences/blocked-sites/route';
import { preferencesDefaultsRoute } from './me/preferences/defaults/route';
import { preferencesLanguageRoute } from './me/preferences/language/route';
import {
	preferencesMcpLegacyRedirectRoute,
	preferencesMcpLegacySubpageRedirectRoute,
} from './me/preferences/mcp/route';
import { preferencesPrivacyRoute } from './me/preferences/privacy/route';
import { preferencesReaderRoute } from './me/preferences/reader/route';
import { preferencesRoute, preferencesIndexRoute } from './me/preferences/route';
import { preferencesWordPressLabsRoute } from './me/preferences/wordpress-labs/route';
import { privacyLegacyRedirectRoute } from './me/privacy/route';
import { profileLegacyRedirectRoute } from './me/profile/route';
import { meRoute, meIndexRoute } from './me/route';
import { securityAccountRecoveryRoute } from './me/security/account-recovery/route';
import { securityConnectedAppsRoute } from './me/security/connected-apps/route';
import { securityLegacyContactPrintRoute } from './me/security/legacy-contact/print/route';
import {
	securityLegacyContactRoute,
	securityLegacyContactIndexRoute,
} from './me/security/legacy-contact/route';
import { securityPasswordRoute } from './me/security/password/route';
import { securityRoute, securityIndexRoute } from './me/security/route';
import { securitySocialLoginsRoute } from './me/security/social-logins/route';
import { securitySshKeyRoute } from './me/security/ssh-key/route';
import { securityTwoStepAuthAppRoute } from './me/security/two-step-auth/app/route';
import { securityTwoStepAuthBackupCodesRoute } from './me/security/two-step-auth/backup-codes/route';
import {
	securityTwoStepAuthRoute,
	securityTwoStepAuthIndexRoute,
} from './me/security/two-step-auth/route';
import { securityTwoStepAuthSmsRoute } from './me/security/two-step-auth/sms/route';
import { notificationsRoute } from './notifications/route';
import { pluginsManagePluginRoute } from './plugins/manage/plugin/route';
import { pluginsManageIndexRoute, pluginsManageRoute } from './plugins/manage/route';
import { pluginsIndexRoute, pluginsRoute } from './plugins/route';
import { pluginsScheduledUpdatesEditRoute } from './plugins/scheduled-updates/edit/schedule/route';
import { pluginsScheduledUpdatesNewRoute } from './plugins/scheduled-updates/new/route';
import {
	pluginsScheduledUpdatesIndexRoute,
	pluginsScheduledUpdatesRoute,
} from './plugins/scheduled-updates/route';
import { sitesRoute } from './sites/route';
import { siteBackupDownloadRoute } from './sites/site/backups/backup/download/route';
import { siteBackupRestoreRoute } from './sites/site/backups/backup/restore/route';
import { siteBackupRoute, siteBackupIndexRoute } from './sites/site/backups/backup/route';
import { siteBackupsRoute, siteBackupsIndexRoute } from './sites/site/backups/route';
import { siteCriticalErrorRoute } from './sites/site/critical-error/route';
import { siteDeploymentsRoute, siteDeploymentsIndexRoute } from './sites/site/deployments/route';
import { siteDomainsRoute } from './sites/site/domains/route';
import { siteEdgeRulesAddRoute } from './sites/site/edge-rules/add/route';
import { siteEdgeRulesRoute, siteEdgeRulesIndexRoute } from './sites/site/edge-rules/route';
import { siteEdgeRulesEditRoute } from './sites/site/edge-rules/rule/edit/route';
import { siteLogsActivityRoute } from './sites/site/logs/activity/route';
import { siteLogsPhpRoute } from './sites/site/logs/php/route';
import { siteLogsRoute, siteLogsIndexRoute } from './sites/site/logs/route';
import { siteLogsServerRoute } from './sites/site/logs/server/route';
import { siteMigrationOverviewAssistedRoute } from './sites/site/migration-overview/assisted/route';
import { siteMigrationOverviewRoute } from './sites/site/migration-overview/route';
import { siteMigrationOverviewShareAccessRoute } from './sites/site/migration-overview/share-access/route';
import { siteMonitoringRoute } from './sites/site/monitoring/route';
import { sitePerformanceBackendDatabaseRoute } from './sites/site/performance/backend/database/route';
import { sitePerformanceBackendExternalRequestsRoute } from './sites/site/performance/backend/external-requests/route';
import { sitePerformanceBackendRequestsRoute } from './sites/site/performance/backend/requests/route';
import {
	sitePerformanceBackendRoute,
	sitePerformanceBackendIndexRoute,
} from './sites/site/performance/backend/route';
import { sitePerformanceBackendTransactionsRoute } from './sites/site/performance/backend/transactions/route';
import { sitePerformanceBackendWordPressRoute } from './sites/site/performance/backend/wordpress/route';
import { sitePerformanceFrontendRoute } from './sites/site/performance/frontend/route';
import { sitePerformanceRoute, sitePerformanceIndexRoute } from './sites/site/performance/route';
import { sitePlansRoute } from './sites/site/plans/route';
import { siteRoute, siteOverviewRoute } from './sites/site/route';
import { siteScanActiveRoute } from './sites/site/scan/active/route';
import { siteScanHistoryRoute } from './sites/site/scan/history/route';
import { siteScanRoute, siteScanIndexRoute } from './sites/site/scan/route';
import { siteSettingsAgencyRoute } from './sites/site/settings/agency/route';
import {
	siteAIAgentsConnectRoute,
	siteAIAgentsConnectIndexRoute,
} from './sites/site/settings/ai-agents/connect/route';
import { siteAIAgentsConnectSetupRoute } from './sites/site/settings/ai-agents/connect/setup/route';
import { siteAIAgentsPermissionsReadRoute } from './sites/site/settings/ai-agents/permissions/read/route';
import {
	siteAIAgentsPermissionsRoute,
	siteAIAgentsPermissionsIndexRoute,
} from './sites/site/settings/ai-agents/permissions/route';
import { siteAIAgentsPermissionsWriteRoute } from './sites/site/settings/ai-agents/permissions/write/route';
import { siteAIAgentsRoute, siteAIAgentsIndexRoute } from './sites/site/settings/ai-agents/route';
import {
	siteAIAgentsWordPressAgentRoute,
	siteAIAgentsWordPressAgentIndexRoute,
} from './sites/site/settings/ai-agents/wordpress-agent/route';
import {
	siteSettingsAIToolsRedirectRoute,
	siteSettingsAIToolsSubpageRedirectRoute,
} from './sites/site/settings/ai-tools/route';
import { siteSettingsApmRoute } from './sites/site/settings/apm/route';
import { siteSettingsCachingRoute } from './sites/site/settings/caching/route';
import { siteSettingsCrontabAddRoute } from './sites/site/settings/crontab/add/route';
import { siteSettingsCrontabEditRoute } from './sites/site/settings/crontab/cron/edit/route';
import {
	siteSettingsCrontabRoute,
	siteSettingsCrontabIndexRoute,
} from './sites/site/settings/crontab/route';
import { siteSettingsDatabaseRoute } from './sites/site/settings/database/route';
import { siteSettingsDefensiveModeRoute } from './sites/site/settings/defensive-mode/route';
import { siteSettingsHundredYearPlanRoute } from './sites/site/settings/hundred-year-plan/route';
import { siteSettingsPhpRoute } from './sites/site/settings/php/route';
import { siteSettingsPrimaryDataCenterRoute } from './sites/site/settings/primary-data-center/route';
import { siteSettingsRepositoriesConnectRoute } from './sites/site/settings/repositories/connect/route';
import { siteSettingsRepositoriesManageRoute } from './sites/site/settings/repositories/manage/deployment/route';
import {
	siteSettingsRepositoriesRoute,
	siteSettingsRepositoriesIndexRoute,
} from './sites/site/settings/repositories/route';
import { siteSettingsRoute, siteSettingsIndexRoute } from './sites/site/settings/route';
import { siteSettingsSftpSshRoute } from './sites/site/settings/sftp-ssh/route';
import { siteSettingsSiteRedirectRoute } from './sites/site/settings/site-redirect/route';
import { siteSettingsSiteVisibilityRoute } from './sites/site/settings/site-visibility/route';
import { siteSettingsStaticFile404Route } from './sites/site/settings/static-file-404/route';
import { siteSettingsSubscriptionGiftingRoute } from './sites/site/settings/subscription-gifting/route';
import { siteSettingsTransferSiteRoute } from './sites/site/settings/transfer-site/route';
import { siteSettingsWebApplicationFirewallRoute } from './sites/site/settings/web-application-firewall/route';
import { siteSettingsWordPressRoute } from './sites/site/settings/wordpress/route';
import { siteSettingsWpcomLoginRoute } from './sites/site/settings/wpcom-login/route';
import { siteBuildingInProgressRoute } from './sites/site/site-building-in-progress/route';
import { siteTrialEndedRoute } from './sites/site/trial-ended/route';
import type { AnyRoute } from '@tanstack/react-router';

export const createPluginsRoutes = () => {
	const childRoutes: AnyRoute[] = [
		pluginsIndexRoute,
		pluginsManageRoute.addChildren( [ pluginsManageIndexRoute, pluginsManagePluginRoute ] ),
		pluginsScheduledUpdatesRoute.addChildren( [
			pluginsScheduledUpdatesIndexRoute,
			pluginsScheduledUpdatesNewRoute,
			pluginsScheduledUpdatesEditRoute,
		] ),
	];

	return [ pluginsRoute.addChildren( childRoutes ) ];
};

export const createNotificationsRoutes = () => [ notificationsRoute ];

export const createEmailsRoutes = () => {
	return [
		emailRedirectRoute,
		emailsRoute.addChildren( [
			emailsIndexRoute,
			emailsChooseDomainRoute,
			emailsChooseEmailSolutionRoute,
			emailsChooseEmailSolutionDomainRoute,
			emailsAddMailboxRoute,
			emailsSetUpMailboxRoute,
			emailsAddForwarderRoute,
			emailsMailboxesReadyRoute,
			emailsDomainRedirectRoute,
		] ),
	];
};

export const createDomainsRoutes = () => {
	return [
		domainsRoute.addChildren( [ domainsIndexRoute, domainsContactInfoRoute ] ),
		domainRoute.addChildren( [
			domainOverviewRoute,
			domainDnsRoute.addChildren( [ domainDnsIndexRoute, domainDnsAddRoute, domainDnsEditRoute ] ),
			domainDiagnosticsRoute,
			domainConnectionSetupRoute,
			domainTransferSetupRoute,
			domainForwardingRoute.addChildren( [
				domainForwardingIndexRoute,
				domainForwardingAddRoute,
				domainForwardingEditRoute,
			] ),
			domainContactInfoRoute,
			domainContactVerificationRoute,
			domainNameServersRoute,
			domainGlueRecordsRoute.addChildren( [
				domainGlueRecordsIndexRoute,
				domainGlueRecordsAddRoute,
				domainGlueRecordsEditRoute,
			] ),
			domainTransferRoute.addChildren( [
				domainTransferIndexRoute,
				domainTransferToAnyUserRoute,
				domainTransferToOtherUserRoute,
				domainTransferToOtherSiteRoute,
			] ),
			domainSecurityRoute,
		] ),
	];
};

export const createMeRoutes = () => {
	const preferencesChildren: AnyRoute[] = [
		preferencesIndexRoute,
		preferencesPrivacyRoute,
		preferencesLanguageRoute,
		preferencesDefaultsRoute,
		preferencesBlockedSitesRoute,
		preferencesReaderRoute,
	];
	if ( isEnabled( 'wordpress-labs' ) ) {
		preferencesChildren.push( preferencesWordPressLabsRoute );
	}
	if ( isEnabled( 'dark-mode' ) ) {
		preferencesChildren.push( preferencesAppearanceRoute );
	}
	preferencesChildren.push(
		preferencesMcpLegacyRedirectRoute,
		preferencesMcpLegacySubpageRedirectRoute
	);
	const meRoutes: AnyRoute[] = [
		meIndexRoute,
		accountRoute,
		preferencesRoute.addChildren( preferencesChildren ),
		mcpLegacyRedirectRoute,
		mcpLegacySubpageRedirectRoute,
		agentLegacyRedirectRoute,
		privacyLegacyRedirectRoute,
		blockedSitesLegacyRedirectRoute,
		profileLegacyRedirectRoute,
	];

	meRoutes.push(
		billingRoute.addChildren( [
			billingIndexRoute,
			billingHistoryRoute.addChildren( [ billingHistoryIndexRoute, billingHistoryReceiptRoute ] ),
			billingMonetizeSubscriptionsRoute.addChildren( [
				billingMonetizeSubscriptionsIndexRoute,
				billingMonetizeSubscriptionRoute,
			] ),
			billingPurchasesRoute.addChildren( [
				billingPurchasesIndexRoute,
				billingPurchaseRoute.addChildren( [
					billingPurchaseIndexRoute,
					billingPurchasePaymentMethodChangeRoute,
					billingPurchaseCancelRoute,
					billingPurchaseSiteActionsRoute,
					...( isEnabled( 'purchases/site-transfer' ) ? [ billingPurchaseMoveRoute ] : [] ),
				] ),
			] ),
			billingPaymentMethodsRoute.addChildren( [
				billingPaymentMethodsIndexRoute,
				billingPaymentMethodsAddRoute,
			] ),
			billingTaxDetailsRoute,
		] )
	);

	meRoutes.push(
		securityRoute.addChildren( [
			securityIndexRoute,
			securityPasswordRoute,
			securityAccountRecoveryRoute,
			securityTwoStepAuthRoute.addChildren( [
				securityTwoStepAuthIndexRoute,
				securityTwoStepAuthAppRoute,
				securityTwoStepAuthSmsRoute,
				securityTwoStepAuthBackupCodesRoute,
			] ),
			securitySshKeyRoute,
			securityConnectedAppsRoute,
			securitySocialLoginsRoute,
			securityLegacyContactRoute.addChildren( [
				securityLegacyContactIndexRoute,
				securityLegacyContactPrintRoute,
			] ),
		] )
	);

	meRoutes.push(
		meNotificationsRoute.addChildren( [
			meNotificationsIndexRoute,
			meNotificationsSitesRoute,
			meNotificationsEmailsRoute,
			meNotificationsCommentsRoute,
			meNotificationsExtrasRoute,
		] )
	);

	meRoutes.push( appsRedirectRoute, getAppsRedirectRoute );

	if ( isEnabled( 'mcp-settings' ) ) {
		meRoutes.push(
			aiAgentsRoute.addChildren( [
				aiAgentsIndexRoute,
				aiAgentsWordPressAgentRoute,
				aiAgentsPermissionsRoute.addChildren( [
					aiAgentsPermissionsIndexRoute,
					aiAgentsPermissionsSitesRoute,
					aiAgentsPermissionsReadRoute,
					aiAgentsPermissionsWriteRoute,
				] ),
				aiAgentsConnectRoute.addChildren( [
					aiAgentsConnectIndexRoute,
					aiAgentsConnectSetupRoute,
				] ),
			] )
		);
	}

	return [ meRoute.addChildren( meRoutes ) ];
};

export const createSitesRoutes = () => {
	const siteRoutes: AnyRoute[] = [
		siteOverviewRoute,
		siteCriticalErrorRoute,
		siteTrialEndedRoute,
		siteBuildingInProgressRoute,
		siteMigrationOverviewRoute,
		siteMigrationOverviewAssistedRoute,
		siteMigrationOverviewShareAccessRoute,
		...( isEnabled( 'hosting/edge-rules' )
			? [
					siteEdgeRulesRoute.addChildren( [
						siteEdgeRulesIndexRoute,
						siteEdgeRulesAddRoute,
						siteEdgeRulesEditRoute,
					] ),
				]
			: [] ),
		siteDeploymentsRoute.addChildren( [ siteDeploymentsIndexRoute ] ),
		sitePerformanceRoute.addChildren( [
			sitePerformanceIndexRoute,
			sitePerformanceFrontendRoute,
			...( isEnabled( 'performance/apm' )
				? [
						sitePerformanceBackendRoute.addChildren( [
							sitePerformanceBackendIndexRoute,
							sitePerformanceBackendTransactionsRoute,
							sitePerformanceBackendWordPressRoute,
							sitePerformanceBackendDatabaseRoute,
							sitePerformanceBackendExternalRequestsRoute,
							sitePerformanceBackendRequestsRoute,
						] ),
					]
				: [] ),
		] ),
		siteMonitoringRoute,
		siteLogsRoute.addChildren( [
			siteLogsIndexRoute,
			siteLogsPhpRoute,
			siteLogsServerRoute,
			siteLogsActivityRoute,
		] ),
		siteBackupsRoute.addChildren( [
			siteBackupsIndexRoute,
			siteBackupRoute.addChildren( [
				siteBackupIndexRoute,
				siteBackupRestoreRoute,
				siteBackupDownloadRoute,
			] ),
		] ),
		siteScanRoute.addChildren( [ siteScanIndexRoute, siteScanActiveRoute, siteScanHistoryRoute ] ),
		siteDomainsRoute,
		sitePlansRoute,
	];

	const settingsRoutes: AnyRoute[] = [
		siteSettingsIndexRoute,
		siteSettingsTransferSiteRoute,

		// General
		siteSettingsSiteVisibilityRoute,
		siteAIAgentsRoute.addChildren( [
			siteAIAgentsIndexRoute,
			siteAIAgentsPermissionsRoute.addChildren( [
				siteAIAgentsPermissionsIndexRoute,
				siteAIAgentsPermissionsReadRoute,
				siteAIAgentsPermissionsWriteRoute,
			] ),
			siteAIAgentsConnectRoute.addChildren( [
				siteAIAgentsConnectIndexRoute,
				siteAIAgentsConnectSetupRoute,
			] ),
			siteAIAgentsWordPressAgentRoute.addChildren( [ siteAIAgentsWordPressAgentIndexRoute ] ),
		] ),
		siteSettingsAIToolsRedirectRoute,
		siteSettingsAIToolsSubpageRedirectRoute,
		siteSettingsSubscriptionGiftingRoute,
		siteSettingsAgencyRoute,
		siteSettingsHundredYearPlanRoute,
		siteSettingsSiteRedirectRoute,

		// Server
		siteSettingsWordPressRoute,
		siteSettingsPhpRoute,
		siteSettingsSftpSshRoute,
		siteSettingsCrontabRoute.addChildren( [
			siteSettingsCrontabIndexRoute,
			siteSettingsCrontabAddRoute,
			siteSettingsCrontabEditRoute,
		] ),
		siteSettingsRepositoriesRoute.addChildren( [
			siteSettingsRepositoriesIndexRoute,
			siteSettingsRepositoriesConnectRoute,
			siteSettingsRepositoriesManageRoute,
		] ),
		siteSettingsDatabaseRoute,
		siteSettingsPrimaryDataCenterRoute,
		siteSettingsStaticFile404Route,
		siteSettingsCachingRoute,
		...( isEnabled( 'performance/apm' ) ? [ siteSettingsApmRoute ] : [] ),

		// Security
		siteSettingsWebApplicationFirewallRoute,
		siteSettingsWpcomLoginRoute,
		siteSettingsDefensiveModeRoute,
	];

	siteRoutes.push( siteSettingsRoute.addChildren( settingsRoutes ) );

	return [
		sitesRoute.lazy( () =>
			import( './sites' ).then( ( d ) =>
				createLazyRoute( 'sites' )( {
					component: () => <d.default search={ sitesRoute.useSearch() } />,
				} )
			)
		),
		siteRoute.addChildren( siteRoutes ),
	];
};
