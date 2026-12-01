import { siteHomeLayoutSkipMutation, siteQueryFilter } from '@automattic/api-queries';
import { localizeUrl, translationExists } from '@automattic/i18n-utils';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useEffect, useMemo, useState } from 'react';
import Notice, { NoticeActionButton, NoticeActionLinkButton } from '../notice';
import { getExpiryStateName, getSiteRevertedNotice } from '../plan-expiry-notice';
import { ATOMIC_REVIVAL_VIEWS } from './get-atomic-revival-step';
import type { PlanExpiryEventStage } from '../plan-expiry-notice';
import type { AtomicRevivalStep } from './get-atomic-revival-step';
import type { SiteExpiryRevivalState } from './use-site-expiry-notice';
import type { Site } from '@automattic/api-core';
import type { ReactElement } from 'react';

const ATOMIC_REVIVAL_SUPPORT_URL =
	'https://wordpress.com/support/restore-your-site-after-the-plan-expires/';

/** Each step's title and body source strings, to tell whether they are translated yet. */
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

/**
 * Hides the notice at once and skips the step's My Home view. Once the skip
 * lands the cached site reads no step, as the server now does, so the notice
 * stays away on every page. It comes back if the skip fails.
 */
function useAtomicRevivalDismissal(
	siteId: number,
	step: AtomicRevivalStep,
	recordTracksEvent: AtomicRevivalNoticeProps[ 'recordTracksEvent' ]
) {
	const [ isDismissed, setIsDismissed ] = useState( false );
	const queryClient = useQueryClient();
	const { mutate: skip } = useMutation( siteHomeLayoutSkipMutation( siteId ) );

	const dismiss = ( eventProperties: Record< string, unknown > ) => {
		setIsDismissed( true );
		recordTracksEvent( 'calypso_purchases_plan_expiry_notice_dismiss', eventProperties );
		skip( ATOMIC_REVIVAL_VIEWS[ step ], {
			onSuccess: () => {
				queryClient.setQueriesData< Site >( siteQueryFilter( siteId ), ( site ) =>
					site?.options
						? { ...site, options: { ...site.options, atomic_revival_step: null } }
						: site
				);
			},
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
	/** Extra properties for every event this notice records. */
	eventProperties?: Record< string, unknown >;
	/** Each step's self-service destination; a step without one offers only support. */
	renewPlanUrl?: string;
	activateHostingUrl?: string;
	restoreBackupUrl?: string;
	/** Opens the host's Help Center with a prefilled message. Without it the action is not offered. */
	onContactSupport?: ( message: string ) => void;
}

/** The post-grace notice for a site coming back from the automatic revert, worded for its step. */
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
	const { step } = state;
	const { isDismissed, dismiss } = useAtomicRevivalDismissal( siteId, step, recordTracksEvent );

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
			{ content.title }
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
