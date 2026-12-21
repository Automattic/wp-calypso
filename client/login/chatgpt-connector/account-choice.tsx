import { Button, Flex } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import FormattedHeader from 'calypso/components/formatted-header';

type Props = {
	username: string;
	onContinue: () => void;
	onSwitch: () => void;
	onCancel: () => void;
};

export default function AccountChoice( { username, onContinue, onSwitch, onCancel }: Props ) {
	return (
		<Flex direction="column" align="center" justify="start" gap={ 4 }>
			<FormattedHeader
				brandFont
				headerText={ __( 'Choose a WordPress.com account' ) }
				subHeaderText={ sprintf(
					/* translators: %s is the current WordPress.com username. */
					__( 'You’re logged in as %s. You’ll review what ChatGPT can access before you connect.' ),
					username
				) }
			/>
			<Button __next40pxDefaultSize variant="primary" onClick={ onContinue }>
				{ __( 'Continue with this account' ) }
			</Button>
			<Button __next40pxDefaultSize variant="secondary" onClick={ onSwitch }>
				{ __( 'Log out and use another account' ) }
			</Button>
			<Button __next40pxDefaultSize variant="tertiary" onClick={ onCancel }>
				{ __( 'Cancel' ) }
			</Button>
		</Flex>
	);
}
