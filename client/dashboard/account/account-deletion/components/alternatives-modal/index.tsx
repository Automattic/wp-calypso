import { localizeUrl } from '@automattic/i18n-utils';
import { Button, Modal } from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import { chevronLeft, chevronRight, help } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import ActionList from '../../../../components/action-list';
import { ButtonStack } from '../../../../components/button-stack';
import RouterLinkButton from '../../../../components/router-link-button';
import { Text } from '../../../../components/text';
import { wpcomLink } from '../../../../utils/link';

interface AlternativeOption {
	text: string;
	to: string;
	supportLink?: string;
	useRouterButton?: boolean;
}

interface AlternativesModalProps {
	onClose: () => void;
	onContinue: () => void;
	siteCount?: number;
}

export default function AlternativesModal( {
	onClose,
	onContinue,
	siteCount = 0,
}: AlternativesModalProps ) {
	const alternativeOptions: AlternativeOption[] = [
		...( siteCount > 0
			? [
					{
						text: __( 'Change your site’s address' ),
						to: '/domains',
						supportLink: localizeUrl( 'https://wordpress.com/support/changing-site-address/' ),
						useRouterButton: true,
					},
					{
						text: __( 'Delete a site' ),
						to: '/sites',
						supportLink: localizeUrl( 'https://wordpress.com/support/delete-site/' ),
						useRouterButton: true,
					},
				]
			: [] ),
		{
			text: __( 'Start a new site' ),
			to: wpcomLink( '/start?ref=me-account-close' ),
			supportLink: localizeUrl( 'https://wordpress.com/support/create-a-blog/' ),
			useRouterButton: false,
		},
		{
			text: __( 'Change your username' ),
			to: '/me/account',
			supportLink: localizeUrl( 'https://wordpress.com/support/change-your-username/' ),
			useRouterButton: true,
		},
		{
			text: __( 'Change your password' ),
			to: '/me/security',
			supportLink: localizeUrl( 'https://wordpress.com/support/passwords/' ),
			useRouterButton: true,
		},
	];

	return (
		<Modal title={ __( 'Are you sure?' ) } onRequestClose={ onClose }>
			<Stack direction="column" gap="xl">
				<Text>
					{ __( 'Here’s a few options to try before you permanently delete your account.' ) }
				</Text>
				<ActionList>
					{ alternativeOptions.map( ( option ) => (
						<ActionList.ActionItem
							key={ option.to }
							title={ option.text }
							actions={
								<Stack align="center" justify="space-between">
									{ option.supportLink && (
										<Button
											variant="tertiary"
											icon={ help }
											size="compact"
											href={ option.supportLink }
											target="_blank"
											rel="noopener noreferrer"
											aria-label={ __( 'Get help' ) }
										/>
									) }
									{ option.useRouterButton ? (
										<RouterLinkButton
											__next40pxDefaultSize
											variant="tertiary"
											icon={ isRTL() ? chevronLeft : chevronRight }
											size="compact"
											to={ option.to }
											rel="noopener noreferrer"
											aria-label={ option.text }
										/>
									) : (
										<Button
											variant="tertiary"
											icon={ isRTL() ? chevronLeft : chevronRight }
											size="compact"
											href={ option.to }
											rel="noopener noreferrer"
											aria-label={ option.text }
										/>
									) }
								</Stack>
							}
						/>
					) ) }
				</ActionList>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
						{ __( 'Cancel' ) }
					</Button>
					<Button __next40pxDefaultSize variant="primary" onClick={ onContinue }>
						{ __( 'Continue' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
