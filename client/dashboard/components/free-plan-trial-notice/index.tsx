import { __, _n, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo } from 'react';
import Notice, { NoticeActionButton, NoticeActionLinkButton } from '../notice';

/**
 * The paywalls that offer the trial. Each one explains what the trial unlocks there.
 */
export type FreePlanTrialSurface = 'overview' | 'plugins' | 'themes' | 'ai-tools' | 'plans';

interface FreePlanTrialNoticeProps {
	surface: FreePlanTrialSurface;

	/**
	 * Length of the trial, from the trial product.
	 */
	trialDays: number;

	/**
	 * Where starting the trial goes, such as the plans step. Omit it to handle the click with
	 * `onStartTrial` instead.
	 */
	startTrialUrl?: string;

	onStartTrial?: () => void;

	/**
	 * Renders a close button. The caller owns the dismissal; the notice keeps rendering until
	 * unmounted.
	 */
	onClose?: () => void;

	/**
	 * Taken as a prop because the dashboard's analytics context is not available to callers
	 * outside the dashboard. Each host passes its own.
	 */
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
}

function getBody( surface: FreePlanTrialSurface ) {
	switch ( surface ) {
		case 'plugins':
			return __( 'Install any plugin on your site with a paid plan.' );
		case 'themes':
			return __( 'Use any premium theme on your site with a paid plan.' );
		case 'ai-tools':
			return __( 'Do more with AI tools on your site with a paid plan.' );
		case 'plans':
			return __( 'Pick a plan to try. You won’t be charged until the trial ends.' );
		case 'overview':
			return __( 'Get plugins, premium themes and more with a paid plan.' );
	}
}

/**
 * Offers a Free plan user a free trial of a paid plan, at a paywall. Looks the same on every
 * surface so people recognize it; only the line about what the trial unlocks changes.
 *
 * Like `PlanExpiryNotice`, it reaches for no app context, so Calypso and the dashboard can both
 * render it. Whether to show it is the caller's call.
 */
export function FreePlanTrialNotice( {
	surface,
	trialDays,
	startTrialUrl,
	onStartTrial,
	onClose,
	recordTracksEvent,
}: FreePlanTrialNoticeProps ) {
	const eventProperties = useMemo(
		() => ( { surface, trial_days: trialDays } ),
		[ surface, trialDays ]
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_free_plan_trial_notice_impression', eventProperties );
	}, [ eventProperties, recordTracksEvent ] );

	const handleStartTrial = () => {
		recordTracksEvent( 'calypso_free_plan_trial_notice_start_click', eventProperties );
		onStartTrial?.();
	};

	const handleClose =
		onClose &&
		( () => {
			recordTracksEvent( 'calypso_free_plan_trial_notice_dismiss', eventProperties );
			onClose();
		} );

	const label = __( 'Start free trial' );

	return (
		<Notice
			variant="info"
			title={ sprintf(
				/* translators: %d is the number of days the free trial lasts. */
				_n( 'Try any paid plan free for %d day', 'Try any paid plan free for %d days', trialDays ),
				trialDays
			) }
			onClose={ handleClose }
			actions={
				startTrialUrl ? (
					<NoticeActionLinkButton
						variant="solid"
						href={ startTrialUrl }
						onClick={ handleStartTrial }
					>
						{ label }
					</NoticeActionLinkButton>
				) : (
					<NoticeActionButton variant="solid" onClick={ handleStartTrial }>
						{ label }
					</NoticeActionButton>
				)
			}
		>
			{ getBody( surface ) }
		</Notice>
	);
}

export default FreePlanTrialNotice;
