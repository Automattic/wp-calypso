import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { comment } from '@wordpress/icons';
import { meNotificationsCommentsRoute } from '../../../../app-dotcom/routes/me/notifications/comments/route';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import type { Density } from '@automattic/components/src/summary-button/types';

export const NotificationsCommentsSummary = ( { density }: { density?: Density } ) => {
	return (
		<RouterLinkSummaryButton
			density={ density }
			to={ meNotificationsCommentsRoute.fullPath }
			title={ __( 'Comments' ) }
			description={ __(
				'Set your notification preferences for activity on comments you’ve made on other sites.'
			) }
			decoration={ <Icon icon={ comment } /> }
		/>
	);
};
