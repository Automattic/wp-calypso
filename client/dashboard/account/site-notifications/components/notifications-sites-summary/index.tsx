import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { layout } from '@wordpress/icons';
import { meNotificationsSitesRoute } from '../../../../app-dotcom/routes/me/notifications/sites/route';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import type { Density } from '@automattic/components/src/summary-button/types';

export const NotificationsSitesSummary = ( { density }: { density?: Density } ) => {
	return (
		<RouterLinkSummaryButton
			density={ density }
			to={ meNotificationsSitesRoute.fullPath }
			title={ __( 'Sites' ) }
			description={ __(
				'Set your notification preferences for different site activities, such as new comments, mentions or followers. Choose to be notified by email, in-product, or both.'
			) }
			decoration={ <Icon icon={ layout } /> }
		/>
	);
};
