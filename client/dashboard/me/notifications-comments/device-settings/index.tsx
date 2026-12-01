import {
	userNotificationsSettingsQuery,
	userNotificationsSettingsMutation,
	userNotificationsDevicesQuery,
} from '@automattic/api-queries';
import { localizeUrl } from '@automattic/i18n-utils';
import { useSuspenseQuery, useMutation, useIsMutating } from '@tanstack/react-query';
import {
	__experimentalVStack as VStack,
	__experimentalHStack as HStack,
	SelectControl,
} from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Link } from '@wordpress/ui';
import { useState, useMemo } from 'react';
import { SettingsPanel, type SettingsOption } from '../../../../components/settings-panel';
import { useAnalytics } from '../../../app/analytics';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../components/card';
import { SectionHeader } from '../../../components/section-header';

export const DevicesSettings = () => {
	const { recordTracksEvent } = useAnalytics();
	const { data } = useSuspenseQuery( userNotificationsSettingsQuery() );
	const { createSuccessNotice } = useDispatch( noticesStore );
	const { mutate: updateSettings } = useMutation(
		withSnackbar( userNotificationsSettingsMutation(), {
			error: __( 'There was a problem saving your changes. Please, try again.' ),
		} )
	);

	//Currently, the update settings endpoint is taking a very long time to update the settings,
	//so we are using the useIsMutating hook to check if the mutation is in progress on by any component and block the UI to prevent
	//race conditions.
	const isMutating =
		useIsMutating( {
			mutationKey: userNotificationsSettingsMutation().mutationKey,
		} ) > 0;

	const { data: devices } = useSuspenseQuery( userNotificationsDevicesQuery() );
	const [ selectedDeviceId, setSelectedDeviceId ] = useState< string | undefined >(
		devices?.[ 0 ]?.device_id
	);

	const hasDevices = devices.length > 0;
	const settings = data.other.devices.find(
		( device ) => device.device_id.toString() === selectedDeviceId
	);

	const handleChange = ( updated: SettingsOption ) => {
		const updatedDevices = data?.other?.devices?.map( ( device ) => {
			if ( device.device_id.toString() === selectedDeviceId ) {
				return {
					...device,
					[ updated.id ]: updated.value,
				};
			}
			return device;
		} );

		recordTracksEvent( 'calypso_dashboard_notifications_devices_settings_updated', {
			device_id: selectedDeviceId,
			setting_name: updated.id,
			setting_value: updated.value,
		} );

		updateSettings(
			{
				data: {
					other: {
						devices: updatedDevices,
					},
				},
			},
			{
				onSuccess: () => {
					// eslint-disable-next-line no-restricted-syntax -- It names the setting from the change handler, and the mutation variables don't say which one changed.
					createSuccessNotice(
						sprintf(
							/* translators: %s is the name of the setting */
							__( '"%s" settings saved.' ),
							updated.label
						),
						{
							type: 'snackbar',
						}
					);
				},
			}
		);
	};

	const options = useMemo(
		() => [
			{
				id: 'comment_like',
				label: __( 'Likes on my comments' ),
				value: settings?.comment_like || false,
			},
			{
				id: 'comment_reply',
				label: __( 'Replies to my comments' ),
				value: settings?.comment_reply || false,
			},
		],
		[ settings ]
	);

	return (
		<Card>
			<CardBody>
				<VStack spacing={ 4 }>
					<HStack spacing={ 4 } alignment="left" justify="space-between">
						<SectionHeader
							level={ 3 }
							title={ __( 'Devices' ) }
							description={ createInterpolateElement(
								__(
									'Get instant notifications from your sites directly on your device. Just install the <link>Jetpack app</link>'
								),
								{
									link: (
										<Link
											openInNewTab
											href={ localizeUrl( 'https://apps.wordpress.com/mobile' ) }
											children={ null }
										/>
									),
								}
							) }
						/>
					</HStack>
					<SelectControl
						disabled={ isMutating || ! hasDevices }
						value={ selectedDeviceId }
						onChange={ ( value ) => setSelectedDeviceId( value ) }
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					>
						{ hasDevices &&
							devices.map( ( device ) => (
								<option key={ device.device_id } value={ device.device_id }>
									{ device.device_name }
								</option>
							) ) }
						{ ! hasDevices && <option value="">{ __( 'No devices found' ) }</option> }
					</SelectControl>
					<SettingsPanel
						options={ options }
						onChange={ handleChange }
						disabled={ isMutating || ! hasDevices }
					/>
				</VStack>
			</CardBody>
		</Card>
	);
};
