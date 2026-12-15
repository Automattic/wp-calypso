import { DomainSubtype } from '@automattic/api-core';
import { domainQuery, disconnectDomainMutation, purchaseQuery } from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { Button, __experimentalConfirmDialog as ConfirmDialog } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useCallback, useState } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { domainRoute } from '../../../../app-dotcom/routes/domains/domain/route';
import { domainTransferRoute } from '../../../../app-dotcom/routes/domains/domain/transfer/route';
import { billingPurchaseCancelRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/cancel/route';
import { ActionList } from '../../../../components/action-list';
import InlineSupportLink from '../../../../components/inline-support-link';
import RouterLinkButton from '../../../../components/router-link-button';
import { SectionHeader } from '../../../../components/section-header';
import { useTrackOverviewItem } from '../../hooks/use-track-overview-item';
import {
	shouldShowTransferAction,
	shouldShowDisconnectAction,
	shouldShowRemoveAction,
	shouldShowCancelAction,
	getDeleteTitle,
	getDeleteLabel,
	getDeleteDescription,
} from '../../utils/domain-actions';
import { DomainOverviewSectionHeader } from '../overview-section-header';
import type { SnackbarBackTo } from '../../../../app/snackbar-back-button';

import './style.scss';

function ActionTitle( { children }: { children: string } ) {
	return <span className="domain-overview-action-title">{ children }</span>;
}

export default function DangerZone( { isDisabled }: { isDisabled?: boolean } ) {
	const { domainName } = domainRoute.useParams();
	const { back_to: domainBackTo } = useSearch( { strict: false } ) as {
		back_to?: SnackbarBackTo;
	};
	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );
	const trackItem = useTrackOverviewItem( domain );
	const { data: purchase } = useQuery( {
		...purchaseQuery( parseInt( domain.subscription_id ?? '0', 10 ) ),
		enabled: !! domain.subscription_id,
	} );
	const { mutate: disconnectDomain, isPending: isDisconnecting } = useMutation(
		withSnackbar( disconnectDomainMutation( domainName ), {
			success: __( 'The domain will be detached from this site in a few minutes.' ),
			error: { source: 'server' },
		} )
	);
	const [ isDisconnectDialogOpen, setIsDisconnectDialogOpen ] = useState( false );

	const onDisconnectConfirm = useCallback(
		() =>
			disconnectDomain( undefined, {
				onSettled: () => {
					setIsDisconnectDialogOpen( false );
				},
			} ),
		[ disconnectDomain ]
	);

	const availableActions = {
		transfer: shouldShowTransferAction( domain ),
		disconnect: shouldShowDisconnectAction( domain ),
		remove: shouldShowRemoveAction( domain, purchase ),
		cancel: shouldShowCancelAction( domain, purchase ),
	};

	const cancelPurchaseSearch = {
		back_to: 'domain' as const,
		...( domainBackTo === 'site-overview' || domainBackTo === 'site-domains'
			? { domain_back_to: domainBackTo }
			: {} ),
	};

	// If none of the actions are available, don't render the actions section
	if ( Object.values( availableActions ).every( ( action ) => ! action ) ) {
		return null;
	}

	return (
		<Stack direction="column" gap="lg">
			<DomainOverviewSectionHeader title={ __( 'Danger zone' ) } />
			<ActionList>
				{ availableActions.transfer && (
					<ActionList.ActionItem
						title={ <ActionTitle>{ __( 'Transfer' ) }</ActionTitle> }
						description={
							domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION
								? __( 'Transfer this domain connection to another site or WordPress.com user.' )
								: __( 'Transfer this domain to another site or WordPress.com user.' )
						}
						actions={
							<RouterLinkButton
								size="compact"
								variant="secondary"
								to={ domainTransferRoute.fullPath }
								onClick={ () => trackItem( 'action-transfer' ) }
								params={ { domainName } }
								disabled={ isDisabled }
							>
								{ __( 'Transfer' ) }
							</RouterLinkButton>
						}
					/>
				) }
				{ availableActions.disconnect && (
					<ActionList.ActionItem
						title={ <ActionTitle>{ __( 'Detach' ) }</ActionTitle> }
						description={ sprintf(
							/* translators: %s is the site slug, e.g. "mysite.wordpress.com" */
							__( 'Detach this domain from %s.' ),
							domain.site_slug
						) }
						actions={
							<Button
								size="compact"
								variant="secondary"
								isBusy={ isDisconnecting }
								disabled={ isDisconnecting }
								onClick={ () => {
									trackItem( 'action-disconnect' );
									setIsDisconnectDialogOpen( true );
								} }
							>
								{ __( 'Detach' ) }
							</Button>
						}
					/>
				) }
				{ ( availableActions.remove || availableActions.cancel ) && purchase && (
					<ActionList.ActionItem
						title={ <ActionTitle>{ getDeleteTitle( domain ) }</ActionTitle> }
						description={ getDeleteDescription( domain ) }
						actions={
							<RouterLinkButton
								size="compact"
								variant="secondary"
								isDestructive
								to={ billingPurchaseCancelRoute.fullPath }
								onClick={ () => trackItem( 'action-remove' ) }
								params={ { purchaseId: purchase.ID } }
								search={ { intent: 'remove', ...cancelPurchaseSearch } }
							>
								{ getDeleteLabel( domain ) }
							</RouterLinkButton>
						}
					/>
				) }
			</ActionList>

			<ConfirmDialog
				isOpen={ isDisconnectDialogOpen }
				confirmButtonText={ __( 'Detach' ) }
				onCancel={ () => setIsDisconnectDialogOpen( false ) }
				onConfirm={ onDisconnectConfirm }
			>
				<SectionHeader
					title={ sprintf(
						/* translators: %s is the domain name */
						__( 'Detach %s' ),
						domainName
					) }
					description={ createInterpolateElement(
						sprintf(
							/* translators: %s is the site slug, e.g. "mysite.wordpress.com" */
							__( 'Are you sure you want to detach this domain from %s? <learnMoreLink />' ),
							domain.site_slug
						),
						{
							learnMoreLink: (
								<InlineSupportLink
									onClick={ () => setIsDisconnectDialogOpen( false ) }
									supportContext="domain-detach-from-site"
								/>
							),
						}
					) }
				/>
			</ConfirmDialog>
		</Stack>
	);
}
