import { __ } from '@wordpress/i18n';
import { useEffect, useMemo } from 'react';
import Notice, { NoticeActionButton } from '../../../../components/notice';
import {
	getExpiryStateName,
	getSiteRevertedNotice,
} from '../../../../components/plan-expiry-notice';
import { getCalendarDaysUntil } from '../../../../utils/datetime';
import { useExpiryNoticeDismissal } from '../../hooks/use-expiry-notice-dismissal';
import type { PlanExpiryEventStage } from '../../../../components/plan-expiry-notice';
import type { SiteExpiryRevertedState } from '../../hooks/use-site-expiry-notice';

export interface SiteRevertedNoticeProps {
	siteId: number;
	state: SiteExpiryRevertedState;
	surface: string;
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
	/** Extra properties for every event this notice records. */
	eventProperties?: Record< string, unknown >;
	/** Opens the host's Help Center with a prefilled message. Without it the action is not offered. */
	onContactSupport?: ( message: string ) => void;
}

/**
 * The post-grace notice for a site reverted after its plan expired. There is
 * no purchase left to name, so the copy is generic and support is the only
 * way back. Dismissible through the meta key wp-admin's banner shares.
 */
export function SiteRevertedNotice( {
	siteId,
	state,
	surface,
	recordTracksEvent,
	eventProperties: extraEventProperties,
	onContactSupport,
}: SiteRevertedNoticeProps ) {
	const { revertedAt, dismissMetaKey } = state;
	const { isDismissed, dismiss } = useExpiryNoticeDismissal(
		siteId,
		dismissMetaKey,
		recordTracksEvent
	);
	const notice = getSiteRevertedNotice();

	const daysRemaining = getCalendarDaysUntil( new Date( revertedAt ) );
	const extraEventPropertiesKey = JSON.stringify( extraEventProperties ?? {} );
	const stage: PlanExpiryEventStage = 'post-grace';
	const eventProperties = useMemo(
		() => ( {
			...extraEventProperties,
			surface,
			stage,
			state: getExpiryStateName( stage ),
			days_remaining: daysRemaining,
		} ),
		// eslint-disable-next-line react-hooks/exhaustive-deps -- extraEventPropertiesKey stands in for extraEventProperties.
		[ surface, daysRemaining, extraEventPropertiesKey ]
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_impression', eventProperties );
	}, [ recordTracksEvent, eventProperties ] );

	const contactSupport = () => {
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_click', {
			...eventProperties,
			action: 'contact-support',
			cta: 'support',
		} );
		onContactSupport?.( notice.supportMessage );
	};

	if ( isDismissed ) {
		return null;
	}

	return (
		<Notice
			variant="error"
			title={ notice.title }
			onClose={ dismiss && ( () => dismiss( eventProperties ) ) }
			actions={
				onContactSupport && (
					<NoticeActionButton variant="solid" onClick={ contactSupport }>
						{ __( 'Contact support' ) }
					</NoticeActionButton>
				)
			}
		>
			{ notice.body }
		</Notice>
	);
}
