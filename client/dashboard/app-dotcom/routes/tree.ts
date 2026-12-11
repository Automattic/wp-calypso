import { isEnabled } from '@automattic/calypso-config';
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
import { addEmailForwarderRoute } from './emails/add-forwarder/route';
import { addMailboxRoute } from './emails/add-mailbox/domain/provider/interval/route';
import { chooseDomainRoute } from './emails/choose-domain/route';
import { chooseEmailSolutionRoute } from './emails/choose-email-solution/domain/route';
import { chooseEmailPlanRoute } from './emails/choose-email-solution/route';
import { emailsDomainRedirectRoute } from './emails/domain/route';
import { mailboxesReadyRoute } from './emails/mailboxes-ready/domain/route';
import { emailsIndexRoute, emailsRoute } from './emails/route';
import { setUpMailboxRoute } from './emails/set-up-mailbox/domain/route';
import { accountRoute } from './me/account/route';
import { agentRoute } from './me/agent/route';
import { appsRedirectRoute } from './me/apps/route';
import { receiptRoute } from './me/billing/history/receipt/route';
import { billingHistoryRoute, billingHistoryIndexRoute } from './me/billing/history/route';
import {
	monetizeSubscriptionsRoute,
	monetizeSubscriptionsIndexRoute,
} from './me/billing/monetize-subscriptions/route';
import { monetizeSubscriptionRoute } from './me/billing/monetize-subscriptions/subscription/route';
import { addPaymentMethodRoute } from './me/billing/payment-methods/add/route';
import { paymentMethodsRoute, paymentMethodsIndexRoute } from './me/billing/payment-methods/route';
import { cancelPurchaseRoute } from './me/billing/purchases/purchase/cancel/route';
import { movePurchaseRoute } from './me/billing/purchases/purchase/move/route';
import { changePaymentMethodRoute } from './me/billing/purchases/purchase/payment-method/change/route';
import {
	purchaseSettingsRoute,
	purchaseSettingsIndexRoute,
} from './me/billing/purchases/purchase/route';
import { siteActionsRoute } from './me/billing/purchases/purchase/site-actions/action/route';
import { purchasesRoute, purchasesIndexRoute } from './me/billing/purchases/route';
import { billingRoute, billingIndexRoute } from './me/billing/route';
import { taxDetailsRoute } from './me/billing/tax-details/route';
import { blockedSitesLegacyRedirectRoute } from './me/blocked-sites/route';
import { getAppsRedirectRoute } from './me/get-apps/route';
import { mcpLegacySubpageRedirectRoute, mcpLegacyRedirectRoute } from './me/mcp/route';
import { notificationsCommentsRoute } from './me/notifications/comments/route';
import { notificationsEmailsRoute } from './me/notifications/emails/route';
import { notificationsExtrasRoute } from './me/notifications/extras/route';
import {
	notificationsRoute as meNotificationsRoute,
	notificationsIndexRoute,
} from './me/notifications/route';
import { notificationsSitesRoute } from './me/notifications/sites/route';
import { appearanceRoute } from './me/preferences/appearance/route';
import { blockedSitesRoute } from './me/preferences/blocked-sites/route';
import { wordpressDefaultsRoute } from './me/preferences/defaults/route';
import { languageRoute } from './me/preferences/language/route';
import { mcpMcpSitesRoute } from './me/preferences/mcp/mcp-sites/route';
import { mcpReadRoute } from './me/preferences/mcp/read/route';
import { mcpRoute, mcpIndexRoute } from './me/preferences/mcp/route';
import { mcpSetupRoute } from './me/preferences/mcp/setup/route';
import { mcpWriteRoute } from './me/preferences/mcp/write/route';
import { privacyRoute } from './me/preferences/privacy/route';
import { preferencesReaderRoute } from './me/preferences/reader/route';
import { preferencesRoute, preferencesIndexRoute } from './me/preferences/route';
import { wordpressLabsRoute } from './me/preferences/wordpress-labs/route';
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
import { securityTwoStepAuthSMSRoute } from './me/security/two-step-auth/sms/route';
import { notificationsRoute } from './notifications/route';
import { pluginRoute } from './plugins/manage/plugin/route';
import { pluginsManageIndexRoute, pluginsManageRoute } from './plugins/manage/route';
import { pluginsIndexRoute, pluginsRoute } from './plugins/route';
import { pluginsScheduledUpdatesEditRoute } from './plugins/scheduled-updates/edit/schedule/route';
import { pluginsScheduledUpdatesNewRoute } from './plugins/scheduled-updates/new/route';
import {
	pluginsScheduledUpdatesIndexRoute,
	pluginsScheduledUpdatesRoute,
} from './plugins/scheduled-updates/route';
import type { AppConfig } from '../../app/context';
import type { AnyRoute } from '@tanstack/react-router';

export const createPluginsRoutes = () => {
	const childRoutes: AnyRoute[] = [
		pluginsIndexRoute,
		pluginsManageRoute.addChildren( [ pluginsManageIndexRoute, pluginRoute ] ),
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
			chooseDomainRoute,
			chooseEmailPlanRoute,
			chooseEmailSolutionRoute,
			addMailboxRoute,
			setUpMailboxRoute,
			addEmailForwarderRoute,
			mailboxesReadyRoute,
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

export const createMeRoutes = ( config: AppConfig ) => {
	if ( ! config.supports.me ) {
		return [];
	}

	const preferencesChildren: AnyRoute[] = [
		preferencesIndexRoute,
		privacyRoute,
		languageRoute,
		wordpressDefaultsRoute,
	];
	if ( config.supports.reader ) {
		preferencesChildren.push( blockedSitesRoute );
		preferencesChildren.push( preferencesReaderRoute );
	}
	if ( isEnabled( 'wordpress-labs' ) ) {
		preferencesChildren.push( wordpressLabsRoute );
	}
	if ( config.supports.darkMode && config.supports.colorScheme ) {
		preferencesChildren.push( appearanceRoute );
	}
	if ( isEnabled( 'mcp-settings' ) ) {
		preferencesChildren.push(
			mcpRoute.addChildren( [
				mcpIndexRoute,
				mcpSetupRoute,
				mcpMcpSitesRoute,
				mcpReadRoute,
				mcpWriteRoute,
			] )
		);
	}
	const meRoutes: AnyRoute[] = [
		meIndexRoute,
		accountRoute,
		preferencesChildren.length > 0
			? preferencesRoute.addChildren( preferencesChildren )
			: preferencesRoute,
		mcpLegacyRedirectRoute,
		mcpLegacySubpageRedirectRoute,
		privacyLegacyRedirectRoute,
		blockedSitesLegacyRedirectRoute,
		profileLegacyRedirectRoute,
	];

	meRoutes.push(
		billingRoute.addChildren( [
			billingIndexRoute,
			billingHistoryRoute.addChildren( [ billingHistoryIndexRoute, receiptRoute ] ),
			...( config.supports.me.billing && config.supports.me.billing.monetizeSubscriptions
				? [
						monetizeSubscriptionsRoute.addChildren( [
							monetizeSubscriptionsIndexRoute,
							monetizeSubscriptionRoute,
						] ),
					]
				: [] ),
			purchasesRoute.addChildren( [
				purchasesIndexRoute,
				purchaseSettingsRoute.addChildren( [
					purchaseSettingsIndexRoute,
					changePaymentMethodRoute,
					cancelPurchaseRoute,
					siteActionsRoute,
					...( isEnabled( 'purchases/site-transfer' ) ? [ movePurchaseRoute ] : [] ),
				] ),
			] ),
			paymentMethodsRoute.addChildren( [ paymentMethodsIndexRoute, addPaymentMethodRoute ] ),
			taxDetailsRoute,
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
				securityTwoStepAuthSMSRoute,
				securityTwoStepAuthBackupCodesRoute,
			] ),
			...( config.supports.me.security && config.supports.me.security.sshKey
				? [ securitySshKeyRoute ]
				: [] ),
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
			notificationsIndexRoute,
			notificationsSitesRoute,
			notificationsEmailsRoute,
			notificationsCommentsRoute,
			notificationsExtrasRoute,
		] )
	);

	if ( config.supports.me.apps ) {
		meRoutes.push( appsRedirectRoute, getAppsRedirectRoute );
	}

	if ( isEnabled( 'mcp-settings' ) ) {
		meRoutes.push( agentRoute );
	}

	return [ meRoute.addChildren( meRoutes ) ];
};
