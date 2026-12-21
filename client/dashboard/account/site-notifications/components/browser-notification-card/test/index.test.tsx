/** @vitest-environment jsdom */
import {
	notificationDeviceQuery,
	notificationPushPermissionStateQuery,
} from '@automattic/api-queries';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { queryClient } from '../../../../../test-utils';
import { BrowserNotificationCard } from '../index';

describe( 'BrowserNotificationCard', () => {
	const mockServiceWorkState = ( state: 'granted' | 'denied' | 'prompt' | 'not-supported' ) => {
		queryClient.setQueryData( notificationPushPermissionStateQuery().queryKey, state );
	};

	const mockDeviceQuery = ( deviceId: string ) => {
		queryClient.setQueryData( notificationDeviceQuery().queryKey, {
			ID: deviceId,
		} );
	};

	beforeEach( () => {
		// jsdom has no push notifications, and the app checks for these before it asks for permission.
		vi.stubGlobal(
			'ServiceWorkerRegistration',
			class {
				showNotification() {}
			}
		);
		vi.stubGlobal( 'PushManager', class {} );
		Object.defineProperty( window, 'navigator', {
			value: {
				serviceWorker: {
					register: vi.fn(),
					ready: vi.fn(),
					getSubscription: vi.fn(),
				},
			},
		} );
	} );

	// The mutations update the app's query client, so the card has to read from it too.
	const renderCard = () =>
		render(
			<QueryClientProvider client={ queryClient }>
				<BrowserNotificationCard />
			</QueryClientProvider>
		);

	test( 'renders the option to enable browser notifications', async () => {
		mockServiceWorkState( 'granted' );
		renderCard();

		await waitFor( () => {
			expect(
				screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
			).toBeEnabled();
		} );
	} );

	test( 'renders the option to disable browser notification when status is denied', () => {
		mockServiceWorkState( 'denied' );
		renderCard();

		expect(
			screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
		).toBeDisabled();
	} );

	test( 'renders the option to disable browser notification when status is not supported', () => {
		mockServiceWorkState( 'not-supported' );

		renderCard();

		expect(
			screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
		).toBeDisabled();
	} );

	test( 'registers a device when the feature is enabled', async () => {
		mockServiceWorkState( 'granted' );

		const browserSubscription = {
			endpoint: 'https://fcm.googleapis.com/fcm/send/fcm_token',
			keys: {
				p256dh: 'p256dh_key',
				auth: 'auth_key',
			},
		};

		Object.defineProperty( window.navigator.serviceWorker, 'ready', {
			value: {
				pushManager: {
					permissionState: vi.fn().mockResolvedValue( 'granted' ),
					getSubscription: vi.fn().mockResolvedValue( null ),
					subscribe: vi.fn().mockResolvedValue( browserSubscription ),
				},
			},
		} );

		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/devices/new', {
				device_token: JSON.stringify( browserSubscription ),
				device_family: 'browser',
				device_name: 'Browser',
			} )
			.reply( 200, { ID: 'device_id_1' } );

		renderCard();

		await waitFor( () => {
			expect( screen.getByLabelText( 'Enable browser notifications' ) ).toBeEnabled();
		} );

		await userEvent.click(
			screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
		);

		await waitFor( () => {
			expect(
				screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
			).toBeChecked();
		} );
	} );

	test( 'removes a device when the checkbox is unchecked', async () => {
		const deviceId = 'device_id_2';

		mockServiceWorkState( 'granted' );
		mockDeviceQuery( deviceId );

		const removal = nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/devices/${ deviceId }/delete` )
			.reply( 200, {} );

		renderCard();

		const browserSubscription = {
			endpoint: 'https://fcm.googleapis.com/fcm/send/fcm_token',
			keys: {
				p256dh: 'p256dh_key',
				auth: 'auth_key',
			},
		};

		Object.defineProperty( window.navigator.serviceWorker, 'ready', {
			value: {
				pushManager: {
					permissionState: vi.fn().mockResolvedValue( 'granted' ),
					getSubscription: vi.fn().mockResolvedValue( browserSubscription ),
					subscribe: vi.fn().mockResolvedValue( null ),
				},
			},
		} );

		await waitFor( () => {
			expect(
				screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
			).toBeChecked();
		} );

		await userEvent.click(
			screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
		);

		await waitFor( () => {
			expect(
				screen.getByRole( 'checkbox', { name: 'Enable browser notifications' } )
			).not.toBeChecked();
		} );
		await waitFor( () => expect( removal.isDone() ).toBe( true ) );
	} );
} );
