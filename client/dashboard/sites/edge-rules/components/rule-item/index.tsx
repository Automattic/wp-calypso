import {
	siteEdgeRuleDeleteMutation,
	siteEdgeRuleDisableMutation,
	siteEdgeRuleEnableMutation,
} from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import {
	DropdownMenu,
	MenuGroup,
	MenuItem,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { moreVertical } from '@wordpress/icons';
import { Icon, Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import ConfirmModal from '../../../../components/confirm-modal';
import RouterLinkMenuItem from '../../../../components/router-link-menu-item';
import { Text } from '../../../../components/text';
import { formatDate } from '../../../../utils/datetime';
import { useRecordEdgeRulesEvent } from '../../hooks/use-record-edge-rules-event';
import { describeRule, getRuleTypeLabel } from '../../utils/describe-rule';
import { canEditInWizard } from '../../utils/rule-form';
import { getRuleTypeIcon } from '../../utils/rule-type-icon';
import RuleStatusBadge from './rule-status-badge';
import type { EdgeRule } from '@automattic/api-core';

function getScopeLabel( rule: EdgeRule ) {
	switch ( rule.scope ) {
		case 'site':
			return __( 'All domains' );
		case 'domain':
			return rule.domain_name;
		default:
			return __( 'Managed by WordPress.com' );
	}
}

export default function RuleItem( {
	siteId,
	siteSlug,
	rule,
}: {
	siteId: number;
	siteSlug: string;
	rule: EdgeRule;
} ) {
	const locale = useLocale();
	const [ isConfirmingDelete, setIsConfirmingDelete ] = useState( false );
	const isDesktop = useViewportMatch( 'medium' );

	const recordEvent = useRecordEdgeRulesEvent( siteId );
	const enableOptions = withSnackbar( siteEdgeRuleEnableMutation( siteId ), {
		success: __( 'Rule enabled.' ),
		error: { source: 'server' },
	} );
	const enableMutation = useMutation( {
		...enableOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_rule_enabled', { rule_key: rule.rule_key } );
			return enableOptions.onSuccess?.( ...args );
		},
	} );
	const disableOptions = withSnackbar( siteEdgeRuleDisableMutation( siteId ), {
		success: __( 'Rule disabled.' ),
		error: { source: 'server' },
	} );
	const disableMutation = useMutation( {
		...disableOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_rule_disabled', { rule_key: rule.rule_key } );
			return disableOptions.onSuccess?.( ...args );
		},
	} );
	const deleteOptions = withSnackbar( siteEdgeRuleDeleteMutation( siteId ), {
		success: __( 'Rule deleted.' ),
		error: { source: 'server' },
	} );
	const deleteMutation = useMutation( {
		...deleteOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_rule_deleted', { rule_key: rule.rule_key } );
			return deleteOptions.onSuccess?.( ...args );
		},
	} );

	const sentence = describeRule( rule, locale );
	const isSuspended = rule.desired_state === 'suspended' && rule.edge_state !== 'invalid';
	const canEnable = rule.desired_state !== 'enabled' && rule.edge_state !== 'invalid';
	const canDisable = rule.desired_state !== 'disabled';
	const isBusy = enableMutation.isPending || disableMutation.isPending || deleteMutation.isPending;

	const meta = [
		getRuleTypeLabel( rule.rule_key ),
		getScopeLabel( rule ),
		rule.created_at &&
			sprintf(
				/* translators: %s: date the rule was added, e.g. "Nov 20, 2026" */
				__( 'Added %s' ),
				formatDate( new Date( rule.created_at ), locale )
			),
	].filter( Boolean );

	const Layout = isDesktop ? HStack : VStack;

	return (
		<Layout alignment="topLeft" justify="space-between" spacing={ 4 }>
			<Stack gap="sm" align="flex-start" justify="flex-start">
				<Icon icon={ getRuleTypeIcon( rule.rule_key ) } style={ { flexShrink: 0 } } />
				<Stack direction="column" gap="xs">
					<Text variant="heading-md">{ sentence }</Text>
					<Text variant="body-sm" tone="muted">
						{ meta.join( ' · ' ) }
					</Text>
					{ rule.description && (
						<Text tone="muted">
							{ sprintf(
								/* translators: %s: the reason the rule was added, written by the site owner */
								__( 'Why: %s' ),
								rule.description
							) }
						</Text>
					) }
					{ isSuspended && (
						<Text tone="muted">
							{ __( 'Paused by Suspend all. Restore all will turn this rule back on.' ) }
						</Text>
					) }
				</Stack>
			</Stack>
			<Stack
				gap="sm"
				align="center"
				justify={ isDesktop ? 'flex-end' : 'flex-start' }
				style={ { flexShrink: 0 } }
			>
				<RuleStatusBadge rule={ rule } />
				{ rule.editable && (
					<DropdownMenu
						icon={ moreVertical }
						label={ sprintf(
							/* translators: %s: what the rule does, e.g. "Skip the edge cache where the path is /wp-login.php" */
							__( 'Actions for “%s”' ),
							sentence
						) }
						toggleProps={ { size: 'compact', disabled: isBusy } }
						popoverProps={ { placement: 'bottom-end' } }
					>
						{ ( { onClose } ) => (
							<MenuGroup>
								{ rule.edge_state !== 'invalid' && canEditInWizard( rule ) && (
									<RouterLinkMenuItem
										to={ `/sites/${ siteSlug }/edge-rules/${ rule.atomic_edge_rule_id }/edit` }
										onClick={ onClose }
									>
										{ __( 'Edit' ) }
									</RouterLinkMenuItem>
								) }
								{ canEnable && (
									<MenuItem
										onClick={ () => {
											enableMutation.mutate( rule.atomic_edge_rule_id );
											onClose();
										} }
									>
										{ __( 'Enable' ) }
									</MenuItem>
								) }
								{ canDisable && (
									<MenuItem
										onClick={ () => {
											disableMutation.mutate( rule.atomic_edge_rule_id );
											onClose();
										} }
									>
										{ __( 'Disable' ) }
									</MenuItem>
								) }
								<MenuItem
									isDestructive
									onClick={ () => {
										setIsConfirmingDelete( true );
										onClose();
									} }
								>
									{ __( 'Delete' ) }
								</MenuItem>
							</MenuGroup>
						) }
					</DropdownMenu>
				) }
			</Stack>
			<ConfirmModal
				isOpen={ isConfirmingDelete }
				confirmButtonProps={ {
					label: __( 'Delete' ),
					isBusy: deleteMutation.isPending,
					disabled: deleteMutation.isPending,
					isDestructive: true,
				} }
				onCancel={ () => setIsConfirmingDelete( false ) }
				onConfirm={ () =>
					deleteMutation.mutate( rule.atomic_edge_rule_id, {
						onSettled: () => setIsConfirmingDelete( false ),
					} )
				}
			>
				{ sprintf(
					/* translators: %s: what the rule does, e.g. "Skip the edge cache where the path is /wp-login.php" */
					__( 'Delete this rule? “%s” will stop applying to your site.' ),
					sentence
				) }
			</ConfirmModal>
		</Layout>
	);
}
