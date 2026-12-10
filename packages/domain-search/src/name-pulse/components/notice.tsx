import { useIsMutating } from '@tanstack/react-query';
import { Button, ExternalLink } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import { useState } from 'react';
import { ConnectedDomainMoveDialog } from '../../components/search-notice/connected-domain-move-notice';
import type { NamePulseNotice } from '../helpers';
import type { DomainAvailabilityStatus } from '@automattic/api-core';

interface NamePulseSearchNoticeProps {
	notice: NamePulseNotice;
	onTransferClick?: ( domainName: string ) => void;
	onSkipClick?: ( domainName: string, availabilityStatus: DomainAvailabilityStatus ) => void;
}

/**
 * Not `DomainSearchNotice`: the design needs a neutral tone and a trailing action.
 */
export const NamePulseSearchNotice = ( {
	notice,
	onTransferClick,
	onSkipClick,
}: NamePulseSearchNoticeProps ) => {
	const { __ } = useI18n();
	const [ isDismissed, setIsDismissed ] = useState( false );
	const [ isMoveOpen, setIsMoveOpen ] = useState( false );
	const isMutating = useIsMutating();

	if ( isDismissed ) {
		return null;
	}

	const { status, message, transferDomain, manageDomainUrl, skip, move, dismissible } = notice;
	let content = message;

	if ( move ) {
		content = createInterpolateElement(
			sprintf(
				/* translators: %(domain)s is the domain name, %(site)s is the other site domain */
				__(
					'<strong>%(domain)s</strong> is already connected to your site %(site)s. Do you want to <button>move it to your new site</button>?'
				),
				{ domain: move.domain_name, site: move.other_site_domain }
			),
			{
				strong: <strong />,
				button: <Button variant="link" onClick={ () => setIsMoveOpen( true ) } />,
			}
		);
	} else if ( skip && onSkipClick ) {
		content = createInterpolateElement(
			__(
				'This domain is already connected to a WordPress.com site. You can <button>skip the domain for now</button> and keep building.'
			),
			{
				button: (
					<Button
						variant="link"
						disabled={ !! isMutating }
						onClick={ () => onSkipClick( skip.domainName, skip.availabilityStatus ) }
					/>
				),
			}
		);
	}

	return (
		<div className={ `name-pulse-notice name-pulse-notice--${ status }` } role="status">
			<p className="name-pulse-notice__message">{ content }</p>
			{ transferDomain && onTransferClick && (
				<p className="name-pulse-notice__action">
					{ createInterpolateElement( __( 'Already yours? <button>Bring it over</button>' ), {
						button: <Button variant="link" onClick={ () => onTransferClick( transferDomain ) } />,
					} ) }
				</p>
			) }
			{ manageDomainUrl && (
				<p className="name-pulse-notice__action">
					<ExternalLink href={ manageDomainUrl }>{ __( 'Manage domain' ) }</ExternalLink>
				</p>
			) }
			{ dismissible && (
				<Button
					className="name-pulse-notice__dismiss"
					icon={ closeSmall }
					label={ __( 'Close' ) }
					size="small"
					onClick={ () => setIsDismissed( true ) }
				/>
			) }
			{ move && (
				<ConnectedDomainMoveDialog
					availability={ move }
					isOpen={ isMoveOpen }
					onClose={ () => setIsMoveOpen( false ) }
				/>
			) }
		</div>
	);
};
