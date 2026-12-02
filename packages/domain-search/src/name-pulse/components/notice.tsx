import { useIsMutating } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { closeSmall } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import { useState } from 'react';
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
	const isMutating = useIsMutating();

	if ( isDismissed ) {
		return null;
	}

	const { status, message, transferDomain, skip, dismissible } = notice;

	return (
		<div className={ `name-pulse-notice name-pulse-notice--${ status }` } role="status">
			<p className="name-pulse-notice__message">
				{ skip && onSkipClick
					? createInterpolateElement(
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
						)
					: message }
			</p>
			{ transferDomain && onTransferClick && (
				<p className="name-pulse-notice__action">
					{ createInterpolateElement( __( 'Already yours? <button>Bring it over</button>' ), {
						button: <Button variant="link" onClick={ () => onTransferClick( transferDomain ) } />,
					} ) }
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
		</div>
	);
};
