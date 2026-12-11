import { useI18n } from '@wordpress/react-i18n';
import { Button, ButtonLink, Dialog } from '@wordpress/ui';
import { useRef } from 'react';

interface NamePulseRestrictedPremiumDialogProps {
	domainName: string;
	open: boolean;
	onClose: () => void;
	/** Opens support in place; without it, the button links to the contact page. */
	onContactSupport?: () => void;
}

/**
 * Explains that a premium name is bought through support rather than online,
 * as the classic page does.
 */
export const NamePulseRestrictedPremiumDialog = ( {
	domainName,
	open,
	onClose,
	onContactSupport,
}: NamePulseRestrictedPremiumDialogProps ) => {
	const { __ } = useI18n();
	const popupRef = useRef< HTMLDivElement >( null );

	return (
		<Dialog.Root open={ open } onOpenChange={ ( isOpen ) => ! isOpen && onClose() }>
			<Dialog.Popup
				size="small"
				ref={ popupRef }
				initialFocus={ popupRef }
				portal={ <Dialog.Portal className="name-pulse-dialog-portal" /> }
			>
				<Dialog.Header>
					<Dialog.Title>{ domainName }</Dialog.Title>
					<Dialog.CloseIconButton />
				</Dialog.Header>
				<Dialog.Content>
					<Dialog.Description>
						{ __(
							"This premium domain is currently not available at WordPress.com. Please contact support if you're interested in this domain."
						) }
					</Dialog.Description>
				</Dialog.Content>
				<Dialog.Footer>
					<Dialog.Action variant="minimal">{ __( 'Cancel' ) }</Dialog.Action>
					{ onContactSupport ? (
						<Button
							onClick={ () => {
								onClose();
								onContactSupport();
							} }
						>
							{ __( 'Contact support' ) }
						</Button>
					) : (
						<ButtonLink
							className="name-pulse-restricted-premium-dialog__support"
							href="https://wordpress.com/help/contact"
						>
							{ __( 'Contact support' ) }
						</ButtonLink>
					) }
				</Dialog.Footer>
			</Dialog.Popup>
		</Dialog.Root>
	);
};
