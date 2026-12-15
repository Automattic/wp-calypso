import { __, _n, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo } from 'react';
import Notice, { NoticeActionLinkButton } from '../../../../components/notice';
import { getCalendarDaysUntil } from '../../../../utils/datetime';
import type { FreePlanTrialStage } from '../../utils/trial-stage';

interface FreePlanTrialStatusNoticeProps {
	stage: FreePlanTrialStage;
	planName: string;

	/** When the trial ends and the first payment is taken, as the purchase's `expiry_date`. */
	trialEndDate: string;

	/** A BCP 47 locale for the date. */
	locale: string;

	/** The purchase's settings page, offered once the trial is ending soon. */
	manageTrialUrl?: string;

	/** Renders a close button. The caller owns the dismissal. */
	onClose?: () => void;

	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
}

/**
 * Tells someone on a free trial how long it has left. Near the end it turns
 * into a warning that the first payment is coming, with a way to manage it.
 * Whether to show it is the caller's call.
 */
export function FreePlanTrialStatusNotice( {
	stage,
	planName,
	trialEndDate,
	locale,
	manageTrialUrl,
	onClose,
	recordTracksEvent,
}: FreePlanTrialStatusNoticeProps ) {
	const endsAt = new Date( trialEndDate );
	const daysLeft = Math.max( 0, getCalendarDaysUntil( endsAt ) );
	const endDate = endsAt.toLocaleDateString( locale, { month: 'long', day: 'numeric' } );

	const eventProperties = useMemo( () => ( { stage, days_left: daysLeft } ), [ stage, daysLeft ] );

	useEffect( () => {
		recordTracksEvent( 'calypso_free_plan_trial_status_notice_impression', eventProperties );
	}, [ eventProperties, recordTracksEvent ] );

	const handleClose =
		onClose &&
		( () => {
			recordTracksEvent( 'calypso_free_plan_trial_status_notice_dismiss', eventProperties );
			onClose();
		} );

	if ( stage === 'started' ) {
		return (
			<Notice
				variant="info"
				title={ sprintf(
					/* translators: %s is the name of a plan, such as "Business". */
					__( 'You’re trying the %s plan' ),
					planName
				) }
				onClose={ handleClose }
			>
				{ sprintf(
					/* translators: %(days)d is the number of days left in the free trial, %(date)s the day it ends, such as "January 12". */
					_n(
						'%(days)d day left in your free trial. Your first payment is on %(date)s.',
						'%(days)d days left in your free trial. Your first payment is on %(date)s.',
						daysLeft
					),
					{ days: daysLeft, date: endDate }
				) }
			</Notice>
		);
	}

	return (
		<Notice
			variant="warning"
			title={
				daysLeft === 0
					? sprintf(
							/* translators: %s is the name of a plan, such as "Business". */
							__( 'Your %s trial ends today' ),
							planName
						)
					: sprintf(
							/* translators: %(plan)s is the name of a plan, such as "Business", %(days)d the number of days left. */
							_n(
								'Your %(plan)s trial ends in %(days)d day',
								'Your %(plan)s trial ends in %(days)d days',
								daysLeft
							),
							{ plan: planName, days: daysLeft }
						)
			}
			onClose={ handleClose }
			actions={
				manageTrialUrl && (
					<NoticeActionLinkButton
						variant="solid"
						href={ manageTrialUrl }
						onClick={ () =>
							recordTracksEvent(
								'calypso_free_plan_trial_status_notice_manage_click',
								eventProperties
							)
						}
					>
						{ __( 'Manage trial' ) }
					</NoticeActionLinkButton>
				)
			}
		>
			{ daysLeft === 0
				? __(
						'Today your trial becomes a paid plan and your payment method is charged. You can still cancel today.'
					)
				: sprintf(
						/* translators: %s is the day the trial ends, such as "January 12". */
						__(
							'On %s your trial becomes a paid plan and your payment method is charged. You can cancel before then.'
						),
						endDate
					) }
		</Notice>
	);
}

export default FreePlanTrialStatusNotice;
