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
