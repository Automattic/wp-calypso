import { siteHomeLayoutSkipMutation } from '@automattic/api-queries';
import { localizeUrl, translationExists } from '@automattic/i18n-utils';
import { useMutation } from '@tanstack/react-query';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useEffect, useMemo, useState } from 'react';
import { getCalendarDaysUntil } from '../../utils/datetime';
import Notice, { NoticeActionButton, NoticeActionLinkButton } from '../notice';
import { getExpiryStateName, getSiteRevertedNotice } from '../plan-expiry-notice';
import { ATOMIC_REVIVAL_VIEWS } from './get-atomic-revival-step';
import type { PlanExpiryEventStage } from '../plan-expiry-notice';
import type { AtomicRevivalStep } from './get-atomic-revival-step';
import type { SiteExpiryRevivalState } from './use-site-expiry-notice';
import type { ReactElement } from 'react';

const ATOMIC_REVIVAL_SUPPORT_URL =
	'https://wordpress.com/support/restore-your-site-after-the-plan-expires/';

const COPY_SOURCES: Record< AtomicRevivalStep, [ string, string ] > = {
	'renew-plan': [
		'Renew your plan',
		'Your plan expired and your site reverted to the Free plan. <supportLink>Follow these steps to continue using your previous features</supportLink>, beginning with purchasing an eligible plan. No further action is needed if you wish to continue with the Free plan.',
	],
	'activate-hosting': [
		'Activate hosting features',
		'When your plan previously expired, your site lost access to hosting features, including plugins. <supportLink>Follow these steps to continue using your previous features</supportLink>, by re-activating hosting configuration. No further action is needed if you do not need hosting features.',
	],
	'restore-backup': [
		'Restore a backup',
		'When your plan previously expired, your site reverted. <supportLink>Follow these steps to restore a backup</supportLink>, restoring your site to how it looked before the plan expired. No further action is needed if you do not need to restore from a backup.',
	],
};

export function isAtomicRevivalCopyTranslated( step: AtomicRevivalStep ): boolean {
	return COPY_SOURCES[ step ].every( ( source ) => translationExists( source ) );
}

function getStepContent( step: AtomicRevivalStep, supportLink: ReactElement ) {
	switch ( step ) {
		case 'renew-plan':
			return {
				title: __( 'Renew your plan' ),
				body: createInterpolateElement(
					__(
						'Your plan expired and your site reverted to the Free plan. <supportLink>Follow these steps to continue using your previous features</supportLink>, beginning with purchasing an eligible plan. No further action is needed if you wish to continue with the Free plan.'
					),
					{ supportLink }
				),
				actionLabel: __( 'Renew your plan' ),
				supportMessage: getSiteRevertedNotice().supportMessage,
			};
		case 'activate-hosting':
			return {
				title: __( 'Activate hosting features' ),
				body: createInterpolateElement(
					__(
						'When your plan previously expired, your site lost access to hosting features, including plugins. <supportLink>Follow these steps to continue using your previous features</supportLink>, by re-activating hosting configuration. No further action is needed if you do not need hosting features.'
					),
					{ supportLink }
				),
				actionLabel: __( 'Activate hosting features' ),
				supportMessage: getSiteRevertedNotice().supportMessage,
			};
		case 'restore-backup':
			return {
				title: __( 'Restore a backup' ),
				body: createInterpolateElement(
					__(
						'When your plan previously expired, your site reverted. <supportLink>Follow these steps to restore a backup</supportLink>, restoring your site to how it looked before the plan expired. No further action is needed if you do not need to restore from a backup.'
					),
					{ supportLink }
				),
				actionLabel: __( 'Restore a backup' ),
				supportMessage: __(
					'My site was reverted after my plan expired, and I need help restoring it from a backup.'
				),
			};
	}
}

/** Skipping the step's view on My Home hides every step on both surfaces for good. */
function useAtomicRevivalDismissal(
	siteId: number,
	step: AtomicRevivalStep,
	recordTracksEvent: AtomicRevivalNoticeProps[ 'recordTracksEvent' ]
) {
	const [ isDismissed, setIsDismissed ] = useState( false );
	const { mutate: skip } = useMutation( siteHomeLayoutSkipMutation( siteId ) );

	const dismiss = ( eventProperties: Record< string, unknown > ) => {
		setIsDismissed( true );
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_dismiss', eventProperties );
		skip( ATOMIC_REVIVAL_VIEWS[ step ], {
			onError: ( error ) => {
				setIsDismissed( false );
				recordTracksEvent( 'calypso_purchases_plan_expiry_notice_dismiss_failed', {
					...eventProperties,
					error_message: error instanceof Error ? error.message : String( error ),
				} );
			},
		} );
	};

	return { isDismissed, dismiss };
}

export interface AtomicRevivalNoticeProps {
	siteId: number;
	state: SiteExpiryRevivalState;
	surface: string;
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
	eventProperties?: Record< string, unknown >;
	renewPlanUrl?: string;
	activateHostingUrl?: string;
	restoreBackupUrl?: string;
	onContactSupport?: ( message: string ) => void;
}

export function AtomicRevivalNotice( {
	siteId,
	state,
	surface,
	recordTracksEvent,
	eventProperties: extraEventProperties,
	renewPlanUrl,
	activateHostingUrl,
	restoreBackupUrl,
	onContactSupport,
}: AtomicRevivalNoticeProps ) {
	const { step, revertedAt } = state;
	const { isDismissed, dismiss } = useAtomicRevivalDismissal( siteId, step, recordTracksEvent );

	const daysRemaining =
		revertedAt === undefined ? undefined : getCalendarDaysUntil( new Date( revertedAt ) );
	const extraEventPropertiesKey = JSON.stringify( extraEventProperties ?? {} );
	const stage: PlanExpiryEventStage = 'post-grace';
	const eventProperties = useMemo(
		() => ( {
			...extraEventProperties,
			surface,
			stage,
			state: getExpiryStateName( stage ),
			...( daysRemaining === undefined ? {} : { days_remaining: daysRemaining } ),
			revival_step: step,
		} ),
		// eslint-disable-next-line react-hooks/exhaustive-deps -- extraEventPropertiesKey stands in for extraEventProperties.
		[ surface, daysRemaining, step, extraEventPropertiesKey ]
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_impression', eventProperties );
	}, [ recordTracksEvent, eventProperties ] );

	const recordClick = ( action: string, cta: 'primary' | 'secondary' | 'link' ) =>
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_click', {
			...eventProperties,
			action,
			cta,
		} );

	if ( isDismissed ) {
		return null;
	}

	const content = getStepContent(
		step,
		<Link
			openInNewTab
			href={ localizeUrl( ATOMIC_REVIVAL_SUPPORT_URL ) }
			onClick={ () => recordClick( 'support-doc', 'link' ) }
		/>
	);
	const selfServeUrl = {
		'renew-plan': renewPlanUrl,
		'activate-hosting': activateHostingUrl,
		'restore-backup': restoreBackupUrl,
	}[ step ];

	const primary = selfServeUrl && (
		<NoticeActionLinkButton
			variant="solid"
			href={ selfServeUrl }
			onClick={ () => recordClick( step, 'primary' ) }
		>
			{ content.actionLabel }
		</NoticeActionLinkButton>
	);
	const secondary = onContactSupport && (
		<NoticeActionButton
			variant="outline"
			onClick={ () => {
				recordClick( 'contact-support', 'secondary' );
				onContactSupport( content.supportMessage );
			} }
		>
			{ __( 'Contact support' ) }
		</NoticeActionButton>
	);

	return (
		<Notice
			variant="error"
			title={ content.title }
			onClose={ () => dismiss( eventProperties ) }
			actions={
				( primary || secondary ) && (
					<>
						{ primary }
						{ secondary }
					</>
				)
			}
		>
			{ content.body }
		</Notice>
	);
}
