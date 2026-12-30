import { updateReadShareInviteMutation, userSettingsQuery } from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ToggleControl } from '@wordpress/components';
import { DataForm, Field } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';

type ShareInviteFormData = { share_invite_enabled: boolean };

export default function ShareInviteCard() {
	const { data: userSettings } = useQuery( userSettingsQuery() );
	const mutation = useMutation(
		withSnackbar( updateReadShareInviteMutation(), {
			success: ( _data, { share_invite_enabled } ) =>
				share_invite_enabled
					? __( 'Links you share will show your name.' )
					: __( 'Your links won’t show your name.' ),
			error: () => __( 'Couldn’t change your sharing setting. Please try again.' ),
		} )
	);

	const fields: Field< ShareInviteFormData >[] = [
		{
			id: 'share_invite_enabled',
			label: __( 'Show me on links I share' ),
			Edit: ( { field, onChange, data, hideLabelFromVision } ) => {
				const { id, label, getValue } = field;
				return (
					<ToggleControl
						__nextHasNoMarginBottom
						label={ hideLabelFromVision ? '' : label }
						checked={ !! getValue( { item: data } ) }
						disabled={ mutation.isPending }
						onChange={ () => onChange( { [ id ]: ! getValue( { item: data } ) } ) }
					/>
				);
			},
		},
	];

	const form = {
		layout: { type: 'regular' as const },
		fields: [ 'share_invite_enabled' ],
	};

	// Unset means the default, which is on.
	const data = { share_invite_enabled: userSettings?.share_invite_enabled !== false };

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={ __( 'Shared links' ) }
						description={
							<Text tone="muted">
								{ __(
									'Links you share from Reader include your username, show your public name and invite people to subscribe to your blog. If you turn this off, links you’ve already shared stop showing the invitation, but still contain your username.'
								) }
							</Text>
						}
						level={ 3 }
					/>
					<DataForm< ShareInviteFormData >
						data={ data }
						fields={ fields }
						form={ form }
						onChange={ ( { share_invite_enabled } ) => mutation.mutate( { share_invite_enabled } ) }
					/>
				</Stack>
			</CardBody>
		</Card>
	);
}
