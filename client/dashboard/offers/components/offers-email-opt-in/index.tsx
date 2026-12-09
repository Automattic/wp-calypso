import {
	userNotificationsSettingsMutation,
	userNotificationsSettingsQuery,
} from '@automattic/api-queries';
import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../app/analytics';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';

/**
 * Opt in to news and offers by email. It is the account's own Promotions and Newsletter email
 * settings, the same ones as in the account's notification settings, so changing it here changes it
 * there. Hidden until the settings load.
 */
export function OffersEmailOptIn() {
	const { recordTracksEvent } = useAnalytics();
	const { data } = useQuery( userNotificationsSettingsQuery() );
	const { mutate: updateSettings } = useMutation(
		withSnackbar( userNotificationsSettingsMutation(), {
			success: ( _data, variables ) =>
				variables.data.wpcom?.promotion
					? __( 'You’ll get news and offers by email.' )
					: __( 'You won’t get news and offers by email.' ),
			error: __( 'Failed to save your email preferences.' ),
		} )
	);
	const isMutating =
		useIsMutating( { mutationKey: userNotificationsSettingsMutation().mutationKey } ) > 0;

	const wpcom = data?.wpcom;
	if ( ! wpcom || typeof wpcom.promotion !== 'boolean' ) {
		return null;
	}

	return (
		<ToggleControl
			__nextHasNoMarginBottom
			className="dashboard-offers__opt-in"
			label={ __( 'Receive news and offers by email' ) }
			checked={ !! wpcom.promotion || !! wpcom.news }
			disabled={ isMutating }
			onChange={ ( nextValue ) =>
				updateSettings(
					{ data: { wpcom: { promotion: nextValue, news: nextValue } } },
					{
						onSuccess: () =>
							recordTracksEvent( 'calypso_dashboard_offers_email_opt_in_updated', {
								setting_value: nextValue,
							} ),
					}
				)
			}
		/>
	);
}
