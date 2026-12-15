import { isWpError } from '@automattic/api-core';
import { requestDpaMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button, Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { envelope } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';

export default function DpaCard() {
	const mutation = useMutation(
		withSnackbar( requestDpaMutation(), {
			success: {
				message: __( 'We’ve sent you our DPA via email.' ),
				icon: <Icon icon={ envelope } />,
			},
			error: ( error ) =>
				isWpError( error ) && error.error === 'too_many_requests'
					? error.message
					: __( 'There was an error requesting a DPA.' ),
		} )
	);

	const handleClick = () => {
		mutation.mutate();
	};

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={ __( 'Data processing addendum' ) }
						description={
							<Stack direction="column" gap="lg">
								<Text variant="muted" lineHeight="20px">
									{ __(
										'A Data Processing Addendum (DPA) allows web sites and companies to assure customers, vendors, and partners that their data handling complies with the law.'
									) }
								</Text>
								<Text variant="muted" lineHeight="20px">
									{ __( 'Note: Most free site owners or hobbyists do not need a DPA.' ) }
								</Text>
								<Text variant="muted" lineHeight="20px">
									{ __(
										'Having a DPA does not change any of our privacy and security practices for site visitors. Everyone using our service gets the same high standards of privacy and security.'
									) }
								</Text>
							</Stack>
						}
						level={ 3 }
					/>
					<ButtonStack justify="flex-start">
						<Button
							__next40pxDefaultSize
							variant="secondary"
							isBusy={ mutation.isPending }
							onClick={ handleClick }
						>
							{ __( 'Request a DPA' ) }
						</Button>
					</ButtonStack>
				</Stack>
			</CardBody>
		</Card>
	);
}
