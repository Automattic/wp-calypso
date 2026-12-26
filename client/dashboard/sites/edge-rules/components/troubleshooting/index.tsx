import {
	siteEdgeRulesRestoreAllMutation,
	siteEdgeRulesSuspendAllMutation,
} from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useState } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../../components/action-list';
import ConfirmModal from '../../../../components/confirm-modal';
import { useRecordEdgeRulesEvent } from '../../hooks/use-record-edge-rules-event';

export default function EdgeRulesTroubleshooting( {
	siteId,
	canSuspend,
	canRestore,
}: {
	siteId: number;
	canSuspend: boolean;
	canRestore: boolean;
} ) {
	const [ confirming, setConfirming ] = useState< 'suspend' | 'restore' | null >( null );

	const recordEvent = useRecordEdgeRulesEvent( siteId );
	const suspendAllOptions = withSnackbar( siteEdgeRulesSuspendAllMutation( siteId ), {
		success: ( { suspended } ) =>
			suspended === 0
				? __( 'There were no active rules to suspend.' )
				: sprintf(
						/* translators: %d: number of rules */
						_n( '%d rule suspended.', '%d rules suspended.', suspended ),
						suspended
					),
		error: { source: 'server' },
	} );
	const suspendAll = useMutation( {
		...suspendAllOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_all_suspended' );
			return suspendAllOptions.onSuccess?.( ...args );
		},
	} );
	const restoreAllOptions = withSnackbar( siteEdgeRulesRestoreAllMutation( siteId ), {
		success: ( { restored } ) =>
			restored === 0
				? __( 'There were no suspended rules to restore.' )
				: sprintf(
						/* translators: %d: number of rules */
						_n( '%d rule restored.', '%d rules restored.', restored ),
						restored
					),
		error: { source: 'server' },
	} );
	const restoreAll = useMutation( {
		...restoreAllOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_all_restored' );
			return restoreAllOptions.onSuccess?.( ...args );
		},
	} );

	const isBusy = suspendAll.isPending || restoreAll.isPending;
	const onSettled = () => setConfirming( null );

	return (
		<>
			<ActionList title={ __( 'Troubleshooting' ) }>
				<ActionList.ActionItem
					title={ __( 'Suspend or restore all rules' ) }
					description={ __(
						'Pause all of your rules at once, for example if one blocks you from your site, and turn them back on later. Rules managed by WordPress.com stay on.'
					) }
					actions={
						<>
							<Button
								variant="secondary"
								size="compact"
								disabled={ ! canSuspend || isBusy }
								accessibleWhenDisabled
								onClick={ () => setConfirming( 'suspend' ) }
							>
								{ __( 'Suspend all' ) }
							</Button>
							<Button
								variant="secondary"
								size="compact"
								disabled={ ! canRestore || isBusy }
								accessibleWhenDisabled
								onClick={ () => setConfirming( 'restore' ) }
							>
								{ __( 'Restore all' ) }
							</Button>
						</>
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
						'A rule you add or change shows “Activating…” until it’s live everywhere. Wait for “Active” before you test it.'
					) }
				/>
			</ActionList>
			<ConfirmModal
				isOpen={ confirming === 'suspend' }
				confirmButtonProps={ {
					label: __( 'Suspend all' ),
					isBusy: suspendAll.isPending,
					disabled: isBusy,
					isDestructive: true,
				} }
				onCancel={ () => setConfirming( null ) }
				onConfirm={ () => suspendAll.mutate( undefined, { onSettled } ) }
			>
				{ __( 'Suspend all rules? Your site will run without them until you restore them.' ) }
			</ConfirmModal>
			<ConfirmModal
				isOpen={ confirming === 'restore' }
				confirmButtonProps={ {
					label: __( 'Restore all' ),
					isBusy: restoreAll.isPending,
					disabled: isBusy,
				} }
				onCancel={ () => setConfirming( null ) }
				onConfirm={ () => restoreAll.mutate( undefined, { onSettled } ) }
			>
				{ __( 'Restore all suspended rules? They will apply to your site again.' ) }
			</ConfirmModal>
		</>
	);
}
