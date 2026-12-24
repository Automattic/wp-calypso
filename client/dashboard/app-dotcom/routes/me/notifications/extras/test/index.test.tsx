/**
 * @vitest-environment jsdom
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import Snackbars from '../../../../../../app/snackbars';
import { renderLoaded } from '../../../../../../test-utils';
import MeNotificationsExtrasScreen from '../index';
import type { UserNotificationSettings, WpcomNotificationSettings } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', async () => {
	const actual = await vi.importActual< typeof import( '@automattic/calypso-config' ) >(
		'@automattic/calypso-config'
	);
	return {
		...actual,
		isEnabled: ( flag: string ) => flag === 'me/email-tracking-consent' || actual.isEnabled( flag ),
	};
} );

const defaultWpcomSettings: WpcomNotificationSettings = {
	marketing: false,
	research: false,
	affiliates: false,
	community: false,
	promotion: false,
	news: false,
	digest: false,
	reports: false,
	news_developer: false,
	wpcom_spain: false,
	scheduled_updates: false,
	learn: false,
	a4a_agencies: false,
	jetpack_agencies: false,
	jetpack_manage_onboarding: false,
	jetpack_marketing: false,
	jetpack_research: false,
	jetpack_promotion: false,
	jetpack_news: false,
	jetpack_reports: false,
	akismet_marketing: false,
	woopay_marketing: false,
	gravatar_onboarding: false,
	ai_tips: false,
	wp_studio: false,
};

const defaultUserSettings: UserNotificationSettings = {
	blogs: [],
	other: {
		timeline: { comment_like: false, comment_reply: false },
		email: { comment_like: false, comment_reply: false },
		devices: [],
	},
	wpcom: defaultWpcomSettings,
};

const mockGetNotificationSettingsApi = (
	settings: UserNotificationSettings = defaultUserSettings
) => {
	return nock( 'https://public-api.wordpress.com:443' )
		.get( '/rest/v1.1/me/notifications/settings' )
		.reply( 200, settings );
};

const mockSaveNotificationSettingsApi = (
	expectedSettings: Partial< WpcomNotificationSettings >
) => {
	return nock( 'https://public-api.wordpress.com:443' )
		.post( '/rest/v1.1/me/notifications/settings', {
			wpcom: expectedSettings,
		} )
		.reply( 200, { wpcom: expectedSettings } );
};

const mockGetPreferencesApi = ( preferences: Record< string, unknown > = {} ) => {
	return nock( 'https://public-api.wordpress.com:443' )
		.get( '/rest/v1.1/me/preferences' )
		.reply( 200, { calypso_preferences: preferences } );
};

const notificationSnackBar = () => {
	// Snackbar requires a custom matcher because its aria-live is not supported by the testing library
	return document.getElementById( 'a11y-speak-polite' );
};

describe( '<MeNotificationsExtrasScreen>', () => {
	test( 'renders the page header and sections correctly', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			expect( screen.getByText( 'Extras' ) ).toBeVisible();
		} );

		expect(
			screen.getByText( /Get curated extras like reports, digests, and community updates/ )
		).toBeVisible();

		expect( screen.getByText( 'Email from WordPress.com' ) ).toBeVisible();
		expect( screen.getByText( 'Email from Jetpack' ) ).toBeVisible();

		expect(
			screen.getByText(
				'Jetpack is a suite of tools connected to your WordPress site, like backups, security, and performance reports.'
			)
		).toBeVisible();
	} );

	test( 'displays all WordPress.com notification options', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			expect( screen.getByText( 'Email from WordPress.com' ) ).toBeVisible();
		} );

		// Get the WordPress.com section and scope assertions within it
		const wpcomSection = screen
			.getByRole( 'heading', { name: 'Email from WordPress.com' } )
			.closest( '[class*="card"]' );
		expect( wpcomSection ).toBeInTheDocument();

		// TypeScript assertion: we know this is an HTMLElement since the test above passed
		const wpcomSectionQueries = within( wpcomSection as HTMLElement );
		expect( wpcomSectionQueries.getByLabelText( 'Suggestions' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Research' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Community' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Promotions' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Newsletter' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Digests' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Reports' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Developer Newsletter' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'AI Tips' ) ).toBeVisible();
		expect( wpcomSectionQueries.getByLabelText( 'Scheduled updates' ) ).toBeVisible();
	} );

	test( 'displays all Jetpack notification options', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			expect( screen.getByText( 'Email from Jetpack' ) ).toBeVisible();
		} );

		// Get the Jetpack section and scope assertions within it
		const jetpackSection = screen
			.getByRole( 'heading', { name: 'Email from Jetpack' } )
			.closest( '[class*="card"]' );
		expect( jetpackSection ).toBeInTheDocument();

		// TypeScript assertion: we know this is an HTMLElement since the test above passed
		const jetpackSectionQueries = within( jetpackSection as HTMLElement );
		expect( jetpackSectionQueries.getByLabelText( 'Suggestions' ) ).toBeVisible();
		expect( jetpackSectionQueries.getByLabelText( 'Research' ) ).toBeVisible();
		expect( jetpackSectionQueries.getByLabelText( 'Promotions' ) ).toBeVisible();
		expect( jetpackSectionQueries.getByLabelText( 'Newsletter' ) ).toBeVisible();
		expect( jetpackSectionQueries.getByLabelText( 'Reports' ) ).toBeVisible();
	} );

	test( 'shows current settings correctly', async () => {
		const customSettings: UserNotificationSettings = {
			...defaultUserSettings,
			wpcom: {
				...defaultWpcomSettings,
				marketing: true,
				research: true,
				jetpack_marketing: true,
				jetpack_news: true,
			},
		};

		mockGetNotificationSettingsApi( customSettings );
		mockGetPreferencesApi();

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			// WordPress.com section - first Suggestions toggle should be checked
			const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
			expect( wpcomSuggestions ).toBeChecked();
		} );

		// WordPress.com toggles - verify enabled ones are checked
		const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
		const wpcomResearch = screen.getAllByLabelText( 'Research' )[ 0 ];
		expect( wpcomSuggestions ).toBeChecked();
		expect( wpcomResearch ).toBeChecked();

		// WordPress.com toggles - verify disabled ones are unchecked
		expect( screen.getByLabelText( 'Community' ) ).not.toBeChecked();
		expect( screen.getAllByLabelText( 'Promotions' )[ 0 ] ).not.toBeChecked();
		expect( screen.getAllByLabelText( 'Newsletter' )[ 0 ] ).not.toBeChecked();
		expect( screen.getByLabelText( 'Digests' ) ).not.toBeChecked();
		expect( screen.getAllByLabelText( 'Reports' )[ 0 ] ).not.toBeChecked();
		expect( screen.getByLabelText( 'Developer Newsletter' ) ).not.toBeChecked();
		expect( screen.getByLabelText( 'AI Tips' ) ).not.toBeChecked();
		expect( screen.getByLabelText( 'Scheduled updates' ) ).not.toBeChecked();

		// Jetpack toggles - verify enabled ones are checked
		const jetpackSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 1 ];
		const jetpackNewsletter = screen.getAllByLabelText( 'Newsletter' )[ 1 ];
		expect( jetpackSuggestions ).toBeChecked();
		expect( jetpackNewsletter ).toBeChecked();

		// Jetpack toggles - verify disabled ones are unchecked
		expect( screen.getAllByLabelText( 'Research' )[ 1 ] ).not.toBeChecked();
		expect( screen.getAllByLabelText( 'Promotions' )[ 1 ] ).not.toBeChecked();
		expect( screen.getAllByLabelText( 'Reports' )[ 1 ] ).not.toBeChecked();
	} );

	test( 'renders the On this day and Achievements toggles', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			expect( screen.getByLabelText( 'On this day' ) ).toBeVisible();
		} );

		expect( screen.getByText( 'Reminders about your posts from past years.' ) ).toBeVisible();
		expect( screen.getByLabelText( 'Achievements' ) ).toBeVisible();
		expect(
			screen.getByText( /Receive notifications when you unlock new achievements\./ )
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'site-level settings' } ) ).toBeVisible();
	} );

	test( 'saves the On this day setting when toggled', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();
		nock( 'https://public-api.wordpress.com:443' )
			.post( '/rest/v1.1/me/notifications/settings', {
				other: { timeline: { on_this_day: true } },
			} )
			.reply( 200, { other: { timeline: { on_this_day: true } } } );

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		const onThisDayToggle = await screen.findByLabelText( 'On this day' );
		expect( onThisDayToggle ).not.toBeChecked();

		await userEvent.click( onThisDayToggle );

		await waitFor( () => {
			const snackbar = notificationSnackBar();
			expect( snackbar ).toBeVisible();
			expect( snackbar ).toHaveTextContent( '"On this day" settings saved.' );
		} );
	} );

	test( 'shows the Achievements toggle as unchecked when notifications are disabled', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi( { 'achievements-global-notifications': 'disabled' } );

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		const achievementsToggle = await screen.findByLabelText( 'Achievements' );
		expect( achievementsToggle ).not.toBeChecked();
	} );

	test( 'saves the Achievements setting when toggled', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();
		nock( 'https://public-api.wordpress.com:443' )
			.post( '/rest/v1.1/me/preferences', {
				calypso_preferences: { 'achievements-global-notifications': 'disabled' },
			} )
			.reply( 200, {
				calypso_preferences: { 'achievements-global-notifications': 'disabled' },
			} );

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		const achievementsToggle = await screen.findByLabelText( 'Achievements' );
		expect( achievementsToggle ).toBeChecked();

		await userEvent.click( achievementsToggle );

		await waitFor( () => {
			const snackbar = notificationSnackBar();
			expect( snackbar ).toBeVisible();
			expect( snackbar ).toHaveTextContent( '"Achievements" settings saved.' );
		} );
	} );

	test( 'shows snackbar notification on single setting change', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();
		mockSaveNotificationSettingsApi( { marketing: true } );

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
			expect( wpcomSuggestions ).not.toBeChecked();
		} );

		// Click the WordPress.com Suggestions toggle
		const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
		await userEvent.click( wpcomSuggestions );

		await waitFor( () => {
			const snackbar = notificationSnackBar();
			expect( snackbar ).toBeVisible();
			expect( snackbar ).toHaveTextContent( '"Suggestions" settings saved.' );
		} );
	} );

	test( 'shows snackbar notification when all settings are saved', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();
		mockSaveNotificationSettingsApi( {
			marketing: true,
			research: true,
			community: true,
			promotion: true,
			news: true,
			digest: true,
			reports: true,
			news_developer: true,
			ai_tips: true,
			wp_studio: true,
			scheduled_updates: true,
		} );

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		const subscribeAllToggle = await screen.findAllByRole( 'checkbox', {
			name: 'Subscribe to all',
		} );

		await userEvent.click( subscribeAllToggle[ 0 ] );

		await waitFor( () => {
			const snackbar = notificationSnackBar();
			expect( snackbar ).toBeVisible();
			expect( snackbar ).toHaveTextContent( 'Subscriptions settings saved.' );
		} );
	} );

	test( 'disables controls while saving', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();
		// Don't mock the save API to simulate a pending request
		nock( 'https://public-api.wordpress.com:443' )
			.post( '/rest/v1.1/me/notifications/settings' )
			.delay( 1000 ) // Simulate slow response
			.reply( 200, { wpcom: { marketing: true } } );

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
			expect( wpcomSuggestions ).toBeEnabled();
		} );

		// Click a toggle to trigger save
		const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
		await userEvent.click( wpcomSuggestions );

		// Controls should be disabled while saving
		await waitFor( () => {
			expect( wpcomSuggestions ).toBeDisabled();
			expect( screen.getAllByLabelText( 'Research' )[ 0 ] ).toBeDisabled();
		} );
	} );

	test( 'shows error message when save fails', async () => {
		mockGetNotificationSettingsApi();
		mockGetPreferencesApi();
		nock( 'https://public-api.wordpress.com:443' )
			.post( '/rest/v1.1/me/notifications/settings' )
			.reply( 500, { error: 'Internal server error' } );

		await renderLoaded(
			<>
				<Snackbars />
				<MeNotificationsExtrasScreen />
			</>
		);

		await waitFor( () => {
			const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
			expect( wpcomSuggestions ).toBeEnabled();
		} );

		// Click a toggle to trigger save
		const wpcomSuggestions = screen.getAllByLabelText( 'Suggestions' )[ 0 ];
		await userEvent.click( wpcomSuggestions );

		await waitFor( () => {
			const snackbar = notificationSnackBar();
			expect( snackbar ).toBeVisible();
			expect( snackbar ).toHaveTextContent( 'Failed to save subscription settings.' );
		} );
	} );

	describe( 'Email tracking', () => {
		const settingsWithEmailTracking: UserNotificationSettings = {
			...defaultUserSettings,
			wpcom: { ...defaultWpcomSettings, email_tracking: true },
		};

		test( 'hides the toggle when the API does not return the setting', async () => {
			mockGetNotificationSettingsApi();
			mockGetPreferencesApi();

			await renderLoaded( <MeNotificationsExtrasScreen /> );

			await screen.findByText( 'Email from WordPress.com' );
			expect( screen.queryByLabelText( /^Track email opens and clicks/ ) ).not.toBeInTheDocument();
		} );

		test( 'saves the setting when turned off', async () => {
			mockGetNotificationSettingsApi( settingsWithEmailTracking );
			mockGetPreferencesApi();
			mockSaveNotificationSettingsApi( { email_tracking: false } );

			const { recordTracksEvent } = await renderLoaded(
				<>
					<Snackbars />
					<MeNotificationsExtrasScreen />
				</>
			);

			const toggle = await screen.findByLabelText( /^Track email opens and clicks/ );
			expect( toggle ).toBeChecked();

			await userEvent.click( toggle );

			await waitFor( () => {
				expect( notificationSnackBar() ).toHaveTextContent( 'Email tracking turned off.' );
			} );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_notifications_email_tracking_updated',
				{ setting_value: false, source: 'extras' }
			);
		} );

		test( 'does not record the change when saving fails', async () => {
			mockGetNotificationSettingsApi( settingsWithEmailTracking );
			mockGetPreferencesApi();
			nock( 'https://public-api.wordpress.com:443' )
				.post( '/rest/v1.1/me/notifications/settings' )
				.reply( 500, { error: 'Internal server error' } );

			const { recordTracksEvent } = await renderLoaded(
				<>
					<Snackbars />
					<MeNotificationsExtrasScreen />
				</>
			);

			await userEvent.click( await screen.findByLabelText( /^Track email opens and clicks/ ) );

			await waitFor( () => {
				expect( notificationSnackBar() ).toHaveTextContent(
					'Failed to save email tracking settings.'
				);
			} );
			expect( recordTracksEvent ).not.toHaveBeenCalledWith(
				'calypso_dashboard_notifications_email_tracking_updated',
				expect.anything()
			);
		} );

		test( 'is not changed by "Unsubscribe from all"', async () => {
			mockGetNotificationSettingsApi( {
				...settingsWithEmailTracking,
				wpcom: { ...settingsWithEmailTracking.wpcom, marketing: true },
			} );
			mockGetPreferencesApi();
			// nock matches the body exactly, so an email_tracking key would fail the request.
			mockSaveNotificationSettingsApi( { marketing: false } );

			await renderLoaded(
				<>
					<Snackbars />
					<MeNotificationsExtrasScreen />
				</>
			);

			const [ unsubscribeAll ] = await screen.findAllByRole( 'checkbox', {
				name: 'Unsubscribe from all',
			} );
			await userEvent.click( unsubscribeAll );

			await waitFor( () => {
				expect( notificationSnackBar() ).toHaveTextContent( 'Subscriptions settings saved.' );
			} );
		} );
	} );
} );
