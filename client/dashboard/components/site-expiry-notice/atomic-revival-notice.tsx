import { localizeUrl } from '@automattic/i18n-utils';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useEffect, useMemo } from 'react';
import Notice, { NoticeActionButton, NoticeActionLinkButton } from '../notice';
import { getExpiryStateName, getSiteRevertedNotice } from '../plan-expiry-notice';
import { useExpiryNoticeDismissal } from './use-expiry-notice-dismissal';
import type { PlanExpiryEventStage } from '../plan-expiry-notice';
import type { AtomicRevivalStep } from './get-atomic-revival-step';
import type { SiteExpiryRevivalState } from './use-site-expiry-notice';
import type { ReactElement } from 'react';

const ATOMIC_REVIVAL_SUPPORT_URL =
	'https://wordpress.com/support/restore-your-site-after-the-plan-expires/';

function getStepContent( step: AtomicRevivalStep, supportLink: ReactElement ) {
	switch ( step ) {
		case 'renew-plan':
			return {
				title: __( 'Renew your plan' ),
				body: createInterpolateElement(
					__(
						'Your plan expired and your site reverted to the Free plan. <supportLink>Follow these steps to continue using your previous features</supportLink>, beginning with purchasing a plan that includes backups. No further action is needed if you wish to continue with the Free plan.'
					),
					{ supportLink }
				),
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
				supportMessage: __(
					'My site was reverted after my plan expired, and I need help restoring it from a backup.'
				),
			};
	}
}

export interface AtomicRevivalNoticeProps {
	siteId: number;
	state: SiteExpiryRevivalState;
	surface: string;
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
	eventProperties?: Record< string, unknown >;
	/** Self-service links for the steps. A step without one offers only support. */
	renewPlanUrl?: string;
	restoreBackupUrl?: string;
	onActivateHosting?: () => void;
	/** Opens the Help Center with a prefilled message. The action is hidden without it. */
	onContactSupport?: ( message: string ) => void;
}

/**
 * Notice for a site reverted after its plan expired, worded for its revival step.
 * It shares wp-admin's dismissal meta key, and one dismissal hides every step.
 */
export function AtomicRevivalNotice( {
	siteId,
	state,
	surface,
	recordTracksEvent,
	eventProperties: extraEventProperties,
	renewPlanUrl,
	restoreBackupUrl,
	onActivateHosting,
	onContactSupport,
}: AtomicRevivalNoticeProps ) {
	const { step, dismissMetaKey } = state;
	const { isDismissed, dismiss } = useExpiryNoticeDismissal(
		siteId,
		dismissMetaKey,
		recordTracksEvent
	);

	const extraEventPropertiesKey = JSON.stringify( extraEventProperties ?? {} );
	const stage: PlanExpiryEventStage = 'post-grace';
	const eventProperties = useMemo(
		() => ( {
			...extraEventProperties,
			surface,
			stage,
			state: getExpiryStateName( stage ),
			revival_step: step,
		} ),
		// eslint-disable-next-line react-hooks/exhaustive-deps -- extraEventPropertiesKey stands in for extraEventProperties.
		[ surface, step, extraEventPropertiesKey ]
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_impression', eventProperties );
	}, [ recordTracksEvent, eventProperties ] );

	const recordClick = ( action: string, cta: 'primary' | 'support' | 'link' ) =>
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_click', {
			...eventProperties,
			action,
			cta,
		} );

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
		'activate-hosting': undefined,
		'restore-backup': restoreBackupUrl,
	}[ step ];
	const selfServeAction = step === 'activate-hosting' ? onActivateHosting : undefined;

	let primary = null;
	if ( selfServeAction ) {
		primary = (
			<NoticeActionButton
				variant="solid"
				onClick={ () => {
					recordClick( step, 'primary' );
					selfServeAction();
				} }
			>
				{ content.title }
			</NoticeActionButton>
		);
	} else if ( selfServeUrl ) {
		primary = (
			<NoticeActionLinkButton
				variant="solid"
				href={ selfServeUrl }
				onClick={ () => recordClick( step, 'primary' ) }
			>
				{ content.title }
			</NoticeActionLinkButton>
		);
	}
	const secondary = onContactSupport && (
		<NoticeActionButton
			variant="outline"
			onClick={ () => {
				recordClick( 'contact-support', 'support' );
				onContactSupport( content.supportMessage );
			} }
		>
			{ __( 'Contact support' ) }
		</NoticeActionButton>
	);

	if ( isDismissed ) {
		return null;
	}

	return (
		<Notice
			variant="error"
			title={ content.title }
			onClose={ dismiss && ( () => dismiss( eventProperties ) ) }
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
