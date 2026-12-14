import { type DomainAvailability } from '@automattic/api-core';
import { siteByIdQuery } from '@automattic/api-queries';
import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import {
	Button,
	Modal,
	Notice,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { useState, type ReactElement } from 'react';
import { convertAvailabilityToSuggestion } from '../../helpers/convert-availability-to-suggestion';
import { DomainPriceRule } from '../../hooks/use-suggestion';
import { useDomainSearch } from '../../page/context';
import { DomainSearchNotice } from '../../ui';

interface ConnectedDomainMoveNoticeProps {
	availability: DomainAvailability & { other_site_domain: string };
}

interface ConnectedDomainMoveDialogProps extends ConnectedDomainMoveNoticeProps {
	isOpen: boolean;
	onClose: () => void;
}

/**
 * Confirms the move and adds it to the cart. Mounted while closed, so the other
 * site's title is already loaded when it opens.
 */
export const ConnectedDomainMoveDialog = ( {
	availability,
	isOpen,
	onClose,
}: ConnectedDomainMoveDialogProps ) => {
	const { cart, events } = useDomainSearch();

	const domain = availability.domain_name;
	const site = availability.other_site_domain;

	const { data: otherSite } = useQuery( {
		...siteByIdQuery( availability.will_remove_from_site ?? 0 ),
		enabled: !! availability.will_remove_from_site,
	} );
	const otherSiteName = otherSite?.name || site;

	// The FQDN is the only result offered here, so it takes the first position.
	const suggestion = {
		...convertAvailabilityToSuggestion( availability ),
		position: 0,
		price_rule: DomainPriceRule.DOMAIN_MOVE_PRICE,
	};

	const {
		mutate: moveDomain,
		isPending,
		error,
		reset,
	} = useMutation( {
		mutationFn: () => cart.onAddItem( suggestion ),
		onSuccess: () => {
			events.onAddDomainToCart(
				domain,
				suggestion.position,
				suggestion.is_premium ?? false,
				suggestion.vendor
			);
			onClose();
		},
		networkMode: 'always',
		retry: false,
	} );

	// Another add-to-cart in flight would leave the move with a stale list of cart items.
	const isMutating = !! useIsMutating();

	const closeConfirm = () => {
		onClose();
		reset();
	};

	if ( ! isOpen ) {
		return null;
	}

	return (
		<Modal
			size="medium"
			title={
				/* translators: %s is the domain name */
				sprintf( __( 'Move %s to your new site?' ), domain )
			}
			onRequestClose={ closeConfirm }
			isDismissible={ ! isPending }
			shouldCloseOnClickOutside={ ! isPending }
			shouldCloseOnEsc={ ! isPending }
		>
			<VStack spacing={ 4 }>
				<p>
					{ createInterpolateElement(
						sprintf(
							/* translators: %(site)s is the other site's title, or its domain when it has no title, %(domain)s is the domain name */
							__(
								'After checkout, <strong>%(site)s</strong> will stay online, but visitors won’t reach it at <strong>%(domain)s</strong> anymore.'
							),
							{ site: otherSiteName, domain }
						),
						{ strong: <strong /> }
					) }
				</p>
				{ availability.moves_email_subscriptions && (
					<p>
						{ sprintf(
							/* translators: %s is the domain name */
							__( 'Your email subscriptions for %s will move along with it.' ),
							domain
						) }
					</p>
				) }
				{ availability.requires_plan && <p>{ __( 'Connected domains require a paid plan.' ) }</p> }
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error.message }
					</Notice>
				) }
				<HStack justify="flex-end">
					<Button
						variant="tertiary"
						onClick={ closeConfirm }
						disabled={ isPending }
						__next40pxDefaultSize
					>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						variant="primary"
						onClick={ () => {
							events.onSuggestionInteract( suggestion );
							moveDomain();
						} }
						isBusy={ isPending }
						disabled={ isMutating }
						__next40pxDefaultSize
					>
						{ __( 'Use this domain' ) }
					</Button>
				</HStack>
			</VStack>
		</Modal>
	);
};

/** The offer to move the domain to the new site; `button` opens the confirmation dialog. */
export const getConnectedDomainMoveMessage = (
	availability: ConnectedDomainMoveNoticeProps[ 'availability' ],
	button: ReactElement
) =>
	createInterpolateElement(
		sprintf(
			/* translators: %(domain)s is the domain name, %(site)s is the other site domain */
			__(
				'<strong>%(domain)s</strong> is already connected to your site %(site)s. Do you want to <button>move it to your new site</button>?'
			),
			{ domain: availability.domain_name, site: availability.other_site_domain }
		),
		{ strong: <strong />, button }
	);

export const ConnectedDomainMoveNotice = ( { availability }: ConnectedDomainMoveNoticeProps ) => {
	const [ isConfirmOpen, setIsConfirmOpen ] = useState( false );

	return (
		<>
			<DomainSearchNotice status="info">
				{ getConnectedDomainMoveMessage(
					availability,
					<button onClick={ () => setIsConfirmOpen( true ) } />
				) }
			</DomainSearchNotice>
			<ConnectedDomainMoveDialog
				availability={ availability }
				isOpen={ isConfirmOpen }
				onClose={ () => setIsConfirmOpen( false ) }
			/>
		</>
	);
};
