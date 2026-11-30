import {
	userNotificationsSettingsMutation,
	userNotificationsSettingsQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useAnalytics } from '../../app/analytics';
import Breadcrumbs from '../../app/breadcrumbs';
import { withSnackbar } from '../../app/snackbars/with-snackbar';
import { PageHeader } from '../../components/page-header';
import PageLayout from '../../components/page-layout';
import { Text } from '../../components/text';
import { AchievementsCard } from './achievements-card';
import { EmailTrackingCard } from './email-tracking-card';
import {
	WPCOM_OPTION_KEYS,
	WPCOM_TITLES,
	WPCOM_DESCRIPTIONS,
	JETPACK_OPTION_KEYS,
	JETPACK_TITLES,
	JETPACK_DESCRIPTIONS,
	getSettingsTitle,
} from './extras-config';
import { ExtrasToggleCard } from './extras-toggle-card';
import { OnThisDayCard } from './on-this-day-card';
import type { WpcomNotificationSettings } from '@automattic/api-core';

export default function NotificationsExtras() {
	const { data } = useSuspenseQuery( userNotificationsSettingsQuery() );
	const { recordTracksEvent } = useAnalytics();
	const { createSuccessNotice } = useDispatch( noticesStore );

	const { mutate: updateSettings, isPending: isSaving } = useMutation(
		withSnackbar( userNotificationsSettingsMutation(), {
			error: __( 'Failed to save subscription settings.' ),
		} )
	);

	const extraSettings: WpcomNotificationSettings = data.wpcom;
	const onMutate =
		( group: 'wpcom' | 'jetpack' ) =>
		(
			payload: Partial< WpcomNotificationSettings >,
			origin: 'subscribe-all' | 'unsubscribe-all' | 'single'
		) => {
			if ( origin === 'subscribe-all' ) {
				recordTracksEvent( 'calypso_dashboard_notifications_settings_subscribe_all', {
					settings_group: group,
				} );
			}

			if ( origin === 'unsubscribe-all' ) {
				recordTracksEvent( 'calypso_dashboard_notifications_settings_unsubscribe_all', {
					settings_group: group,
				} );
			}

			Object.entries( payload ).forEach( ( [ key, value ] ) => {
				recordTracksEvent( 'calypso_dashboard_notifications_settings_subscribe_update', {
					settings_name: key,
					settings_value: value as boolean,
					settings_group: group,
					update_mechanism: origin,
				} );
			} );

			updateSettings(
				{ data: { wpcom: payload } },
				{
					onSuccess: () => {
						if ( origin === 'single' ) {
							// eslint-disable-next-line no-restricted-syntax -- Whether it shows depends on which control the change came from (`origin`), which the mutation variables don't say.
							createSuccessNotice(
								sprintf(
									/* translators: %s is the name of the settings */ __( '"%s" settings saved.' ),
									getSettingsTitle( Object.keys( payload )[ 0 ] )
								),
								{ type: 'snackbar' }
							);
						}

						if ( origin === 'subscribe-all' || origin === 'unsubscribe-all' ) {
							// eslint-disable-next-line no-restricted-syntax -- The text depends on which control the change came from, which the mutation variables don't say.
							createSuccessNotice( __( 'Subscriptions settings saved.' ), {
								type: 'snackbar',
							} );
						}
					},
				}
			);
		};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Extras' ) }
					prefix={ <Breadcrumbs length={ 2 } /> }
					description={ __(
						'Get curated extras like reports, digests, and community updates, so you can stay tuned for what’s happening in the WordPress ecosystem.'
					) }
				/>
			}
		>
			<VStack spacing={ 8 }>
				<OnThisDayCard />

				<AchievementsCard />

				{ isEnabled( 'me/email-tracking-consent' ) && <EmailTrackingCard source="extras" /> }

				<ExtrasToggleCard
					extraSettings={ extraSettings }
					isSaving={ isSaving }
					onMutate={ onMutate( 'wpcom' ) }
					optionKeys={ WPCOM_OPTION_KEYS }
					titles={ WPCOM_TITLES }
					descriptions={ WPCOM_DESCRIPTIONS }
					sectionTitle={ __( 'Email from WordPress.com' ) }
				/>

				<ExtrasToggleCard
					extraSettings={ extraSettings }
					isSaving={ isSaving }
					onMutate={ onMutate( 'jetpack' ) }
					optionKeys={ JETPACK_OPTION_KEYS }
					titles={ JETPACK_TITLES }
					descriptions={ JETPACK_DESCRIPTIONS }
					sectionTitle={ __( 'Email from Jetpack' ) }
					sectionDescription={
						<Text variant="muted" lineHeight="20px">
							{ __(
								'Jetpack is a suite of tools connected to your WordPress site, like backups, security, and performance reports.'
							) }
						</Text>
					}
				/>
			</VStack>
		</PageLayout>
	);
}
