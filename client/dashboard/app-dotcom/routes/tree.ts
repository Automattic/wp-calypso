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
