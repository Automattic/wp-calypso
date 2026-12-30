import {
	siteEdgeRulesPauseAllMutation,
	siteEdgeRulesResumeAllMutation,
} from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useState } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../../components/action-list';
import ConfirmModal from '../../../../components/confirm-modal';
import RouterLinkButton from '../../../../components/router-link-button';
import { wpcomLink } from '../../../../utils/link';
import { useRecordEdgeRulesEvent } from '../../hooks/use-record-edge-rules-event';

export default function EdgeRulesTroubleshooting( {
	siteId,
	siteSlug,
	canPause,
	canResume,
}: {
	siteId: number;
	siteSlug: string;
	canPause: boolean;
	canResume: boolean;
} ) {
	const [ confirming, setConfirming ] = useState< 'pause' | 'resume' | null >( null );

	const recordEvent = useRecordEdgeRulesEvent( siteId );
	const pauseAllOptions = withSnackbar( siteEdgeRulesPauseAllMutation( siteId ), {
		success: ( { suspended: paused } ) =>
			paused === 0
				? __( 'There were no enabled rules to pause.' )
				: sprintf(
						/* translators: %d: number of rules */
						_n( '%d rule paused.', '%d rules paused.', paused ),
						paused
					),
		error: { source: 'server' },
	} );
	const pauseAll = useMutation( {
		...pauseAllOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_all_paused' );
			return pauseAllOptions.onSuccess?.( ...args );
		},
	} );
	const resumeAllOptions = withSnackbar( siteEdgeRulesResumeAllMutation( siteId ), {
		success: ( { restored: resumed } ) =>
			resumed === 0
				? __( 'There were no paused rules to resume.' )
				: sprintf(
						/* translators: %d: number of rules */
						_n( '%d rule resumed.', '%d rules resumed.', resumed ),
						resumed
					),
		error: { source: 'server' },
	} );
	const resumeAll = useMutation( {
		...resumeAllOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_all_resumed' );
			return resumeAllOptions.onSuccess?.( ...args );
		},
	} );

	const isBusy = pauseAll.isPending || resumeAll.isPending;
	const onSettled = () => setConfirming( null );

	return (
		<>
			<ActionList title={ __( 'Troubleshooting' ) }>
				<ActionList.ActionItem
					title={ __( 'Pause or resume all rules' ) }
					description={ __(
						'Pause all of your rules at once, for example if one blocks you from your site, and resume them later. Rules managed by WordPress.com stay on.'
					) }
					actions={
						<>
							<Button
								variant="secondary"
								size="compact"
								disabled={ ! canPause || isBusy }
								accessibleWhenDisabled
								onClick={ () => setConfirming( 'pause' ) }
							>
								{ __( 'Pause all' ) }
							</Button>
							<Button
								variant="secondary"
								size="compact"
								disabled={ ! canResume || isBusy }
								accessibleWhenDisabled
								onClick={ () => setConfirming( 'resume' ) }
							>
								{ __( 'Resume all' ) }
							</Button>
						</>
					}
				/>
				<ActionList.ActionItem
					title={ __( 'A service or crawler can’t reach your site' ) }
					description={ createInterpolateElement(
						__(
							'Pause your rules to check whether one of them stops it. If that doesn’t help, WordPress.com’s own protection might be stopping it, and edge rules can’t change that. Check defensive mode, or <link>contact support</link>.'
						),
						{ link: <Link openInNewTab href={ wpcomLink( '/support/contact' ) } /> }
					) }
					actions={
						<RouterLinkButton
							variant="secondary"
							size="compact"
							to={ `/sites/${ siteSlug }/settings/defensive-mode` }
						>
							{ __( 'Defensive mode' ) }
						</RouterLinkButton>
					}
				/>
				<ActionList.ActionItem
					title={ __( 'Blocked requests don’t reach your site' ) }
					description={ __(
						'The edge answers them, so they don’t show up in your site’s logs or in plugins that track visits.'
					) }
				/>
				<ActionList.ActionItem
					title={ __( 'Changes take a few minutes to go live' ) }
					description={ __(
						'A rule you add or change shows “Enabling…” until it’s live everywhere. Wait for “Enabled” before you test it.'
					) }
				/>
			</ActionList>
			<ConfirmModal
				isOpen={ confirming === 'pause' }
				confirmButtonProps={ {
					label: __( 'Pause all' ),
					isBusy: pauseAll.isPending,
					disabled: isBusy,
					isDestructive: true,
				} }
				onCancel={ () => setConfirming( null ) }
				onConfirm={ () => pauseAll.mutate( undefined, { onSettled } ) }
			>
				{ __( 'Pause all rules? Your site will run without them until you resume them.' ) }
			</ConfirmModal>
			<ConfirmModal
				isOpen={ confirming === 'resume' }
				confirmButtonProps={ {
					label: __( 'Resume all' ),
					isBusy: resumeAll.isPending,
					disabled: isBusy,
				} }
				onCancel={ () => setConfirming( null ) }
				onConfirm={ () => resumeAll.mutate( undefined, { onSettled } ) }
			>
				{ __( 'Resume all paused rules? They will apply to your site again.' ) }
			</ConfirmModal>
		</>
	);
}
