import {
	userNotificationsSettingsMutation,
	userNotificationsSettingsQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../app/analytics';
import { notificationsExtrasRoute } from '../../../app/router/me';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';

/**
 * An inline offer, for the end of the Offers intro line, to get news and offers by email. It is the
 * account's own Promotions and Newsletter email settings, the same ones as in the account's
 * notification settings. Nothing shows once the account is opted in, or while the settings load.
 */
export function OffersEmailOptIn() {
	const { recordTracksEvent } = useAnalytics();
	const navigate = useNavigate();
	const { data, isPending } = useQuery( userNotificationsSettingsQuery() );
	const { mutate: updateSettings, isPending: isSaving } = useMutation(
		withSnackbar( userNotificationsSettingsMutation(), {
			success: __( 'You’ll get news and offers by email.' ),
			error: __( 'Failed to save your email preferences.' ),
		} )
	);

	if ( isPending || data?.wpcom?.promotion || data?.wpcom?.news ) {
		return null;
	}

	return (
		<>
			{ ' ' }
			{ __( 'Get news and offers by email.' ) }{ ' ' }
			<Button
				variant="link"
				disabled={ isSaving }
				onClick={ () => {
					// Switch the setting on, then open the account's email preferences to show it.
					navigate( { to: notificationsExtrasRoute.fullPath } );
					updateSettings(
						{ data: { wpcom: { promotion: true, news: true } } },
						{
							onSuccess: () =>
								recordTracksEvent( 'calypso_dashboard_offers_email_opt_in_updated', {
									setting_value: true,
								} ),
						}
					);
				} }
			>
				{ __( 'Opt in' ) }
			</Button>
		</>
	);
}
