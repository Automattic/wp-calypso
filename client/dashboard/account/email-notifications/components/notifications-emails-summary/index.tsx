import { userSettingsQuery } from '@automattic/api-queries';
import { Density, SummaryButtonBadgeProps } from '@automattic/components/src/summary-button/types';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { envelope } from '@wordpress/icons';
import { useMemo } from 'react';
import { meNotificationsEmailsRoute } from '../../../../app-dotcom/routes/me/notifications/emails/route';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';

export const NotificationsEmailsSummary = ( { density }: { density?: Density } ) => {
	const { data: settings } = useSuspenseQuery( userSettingsQuery() );
	const isAllWpcomEmailsDisabled = settings.subscription_delivery_email_blocked;

	const badges = useMemo(
		() =>
			isAllWpcomEmailsDisabled ? [ { text: __( 'All emails are paused' ), intent: 'medium' } ] : [],
		[ isAllWpcomEmailsDisabled ]
	) as SummaryButtonBadgeProps[];

	return (
		<RouterLinkSummaryButton
			density={ density }
			to={ meNotificationsEmailsRoute.fullPath }
			title={ __( 'Emails' ) }
			description={ __(
				'Manage how you receive emails. Set the frequency, choose a format, or pause all emails.'
			) }
			decoration={ <Icon icon={ envelope } /> }
			badges={ badges }
		/>
	);
};
