import {
	siteEdgeRuleDeleteMutation,
	siteEdgeRuleDisableMutation,
	siteEdgeRuleEnableMutation,
	siteEdgeRuleQuery,
	siteEdgeRulesQuery,
} from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
	Button,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useInstanceId, useViewportMatch } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { moreVertical } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { useState } from 'react';
import { useLocale } from '../../../app/locale';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import ConfirmModal from '../../../components/confirm-modal';
import { Text } from '../../../components/text';
import { formatDate } from '../../../utils/datetime';
import { describeRule, getRuleTypeLabel } from '../utils/describe-rule';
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

function getCheckMessage( rule: EdgeRule ) {
	switch ( rule.edge_state ) {
		case 'live':
			return __( 'The rule is live at the edge.' );
		case 'pending':
			return __( 'The rule is still being applied. Check again in a few minutes.' );
		case 'disabled':
			return __( 'The rule is paused, so it isn’t running at the edge.' );
		case 'invalid':
			return __( 'The edge rejected this rule, so it isn’t running. Disable or delete it.' );
		default:
			return __( 'We couldn’t read the rule’s status at the edge. Try again in a few minutes.' );
	}
}

export default function RuleItem( { siteId, rule }: { siteId: number; rule: EdgeRule } ) {
	const locale = useLocale();
	const queryClient = useQueryClient();
	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );
	const [ isConfirmingDelete, setIsConfirmingDelete ] = useState( false );
	const [ isChecking, setIsChecking ] = useState( false );
	const isDesktop = useViewportMatch( 'medium' );
	const sentenceId = useInstanceId( RuleItem, 'edge-rule-sentence' );

	const enableMutation = useMutation(
		withSnackbar( siteEdgeRuleEnableMutation( siteId ), {
			success: __( 'Rule enabled. It can take a few minutes to go live.' ),
			error: { source: 'server' },
		} )
	);
	const disableMutation = useMutation(
		withSnackbar( siteEdgeRuleDisableMutation( siteId ), {
			success: __( 'Rule disabled. It can take a few minutes to stop.' ),
			error: { source: 'server' },
		} )
	);
	const deleteMutation = useMutation(
		withSnackbar( siteEdgeRuleDeleteMutation( siteId ), {
			success: __( 'Rule deleted.' ),
			error: { source: 'server' },
		} )
	);

	const sentence = describeRule( rule, locale );
	const isEnabled = rule.desired_state === 'enabled';
	const isBusy = enableMutation.isPending || disableMutation.isPending || deleteMutation.isPending;

	const handleCheck = async () => {
		setIsChecking( true );
		try {
			const checked = await queryClient.fetchQuery( {
				...siteEdgeRuleQuery( siteId, rule.atomic_edge_rule_id, 'bypass' ),
				staleTime: 0,
			} );
			queryClient.invalidateQueries( siteEdgeRulesQuery( siteId ) );
			const notify =
				checked.edge_state === 'live' ||
				checked.edge_state === 'pending' ||
				checked.edge_state === 'disabled'
					? createSuccessNotice
					: createErrorNotice;
			notify( getCheckMessage( checked ), { type: 'snackbar' } );
		} catch {
			createErrorNotice( __( 'We couldn’t check the rule. Try again in a few minutes.' ), {
				type: 'snackbar',
			} );
		} finally {
			setIsChecking( false );
		}
	};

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
			<VStack spacing={ 1 }>
				<Text weight={ 500 } id={ sentenceId }>
					{ sentence }
				</Text>
				<Text variant="muted" size={ 12 }>
					{ meta.join( ' · ' ) }
				</Text>
				{ rule.description && (
					<Text variant="muted">
						{ sprintf(
							/* translators: %s: the reason the rule was added, written by the site owner */
							__( 'Why: %s' ),
							rule.description
						) }
					</Text>
				) }
			</VStack>
			<HStack
				spacing={ 2 }
				justify={ isDesktop ? 'flex-end' : 'flex-start' }
				expanded={ false }
				style={ { flexShrink: 0 } }
			>
				<RuleStatusBadge rule={ rule } />
				<Button
					variant="tertiary"
					size="compact"
					isBusy={ isChecking }
					disabled={ isChecking }
					accessibleWhenDisabled
					aria-describedby={ sentenceId }
					onClick={ handleCheck }
				>
					{ __( 'Check it works' ) }
				</Button>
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
								{ isEnabled ? (
									<MenuItem
										onClick={ () => {
											disableMutation.mutate( rule.atomic_edge_rule_id );
											onClose();
										} }
									>
										{ __( 'Disable' ) }
									</MenuItem>
								) : (
									rule.edge_state !== 'invalid' && (
										<MenuItem
											onClick={ () => {
												enableMutation.mutate( rule.atomic_edge_rule_id );
												onClose();
											} }
										>
											{ __( 'Enable' ) }
										</MenuItem>
									)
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
			</HStack>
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
					__( 'Delete this rule? “%s” will stop applying in a few minutes.' ),
					sentence
				) }
			</ConfirmModal>
		</Layout>
	);
}
