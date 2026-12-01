import {
	siteEdgeRulesRestoreAllMutation,
	siteEdgeRulesSuspendAllMutation,
} from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useState } from 'react';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { ActionList } from '../../../components/action-list';
import ConfirmModal from '../../../components/confirm-modal';
import RouterLink from '../../../components/router-link';

export default function EdgeRulesTroubleshooting( {
	siteId,
	hasRules,
	logsUrl,
}: {
	siteId: number;
	hasRules: boolean;
	logsUrl?: string;
} ) {
	const [ confirming, setConfirming ] = useState< 'suspend' | 'restore' | null >( null );

	const suspendAll = useMutation(
		withSnackbar( siteEdgeRulesSuspendAllMutation( siteId ), {
			success: ( { suspended } ) =>
				suspended === 0
					? __( 'There were no active rules to suspend.' )
					: sprintf(
							/* translators: %d: number of rules */
							_n(
								'%d rule suspended. It can take a few minutes to stop.',
								'%d rules suspended. It can take a few minutes for them to stop.',
								suspended
							),
							suspended
						),
			error: { source: 'server' },
		} )
	);
	const restoreAll = useMutation(
		withSnackbar( siteEdgeRulesRestoreAllMutation( siteId ), {
			success: ( { restored } ) =>
				restored === 0
					? __( 'There were no suspended rules to restore.' )
					: sprintf(
							/* translators: %d: number of rules */
							_n(
								'%d rule restored. It can take a few minutes to go live.',
								'%d rules restored. It can take a few minutes for them to go live.',
								restored
							),
							restored
						),
			error: { source: 'server' },
		} )
	);

	const isBusy = suspendAll.isPending || restoreAll.isPending;
	const onSettled = () => setConfirming( null );

	return (
		<>
			<ActionList title={ __( 'Troubleshooting' ) }>
				<ActionList.ActionItem
					title={ __( 'Suspend all rules' ) }
					description={ __(
						'Pause all of your rules at once, for example if one blocks you from your site. Rules managed by WordPress.com stay on.'
					) }
					actions={
						<Button
							variant="secondary"
							size="compact"
							disabled={ ! hasRules || isBusy }
							accessibleWhenDisabled
							onClick={ () => setConfirming( 'suspend' ) }
						>
							{ __( 'Suspend all' ) }
						</Button>
					}
				/>
				<ActionList.ActionItem
					title={ __( 'Restore all rules' ) }
					description={ __( 'Turn back on the rules you suspended.' ) }
					actions={
						<Button
							variant="secondary"
							size="compact"
							disabled={ ! hasRules || isBusy }
							accessibleWhenDisabled
							onClick={ () => setConfirming( 'restore' ) }
						>
							{ __( 'Restore all' ) }
						</Button>
					}
				/>
				<ActionList.ActionItem
					title={ __( 'Blocked requests don’t reach your site' ) }
					description={
						logsUrl
							? createInterpolateElement(
									__(
										'Requests a rule blocks or challenges stop at the edge, so they aren’t in your <logsLink>site logs</logsLink>.'
									),
									{ logsLink: <RouterLink to={ logsUrl } /> }
								)
							: __(
									'Requests a rule blocks or challenges stop at the edge, so they aren’t in your site logs.'
								)
					}
					actions={ null }
				/>
				<ActionList.ActionItem
					title={ __( 'Changes take a few minutes to go live' ) }
					description={ __(
						'A new or changed rule shows “Activating…” until the edge applies it. Use “Check it works” to see its current state.'
					) }
					actions={ null }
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
				{ __(
					'Suspend all rules? Your site will run without them until you restore them. It can take a few minutes to apply.'
				) }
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
				{ __(
					'Restore all suspended rules? They will apply to your site again in a few minutes.'
				) }
			</ConfirmModal>
		</>
	);
}
