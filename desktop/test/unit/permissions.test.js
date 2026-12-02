import { vi } from 'vitest';
import registerPermissions, {
	isPermissionAllowed,
	requestHandler,
	checkHandler,
	deviceHandler,
} from '../../app/app-handlers/permissions';

const { mockApp, mockSession, mockLog } = vi.hoisted( () => ( {
	mockApp: { on: vi.fn() },
	mockSession: {
		setPermissionRequestHandler: vi.fn(),
		setPermissionCheckHandler: vi.fn(),
		setDevicePermissionHandler: vi.fn(),
	},
	mockLog: { info: vi.fn() },
} ) );

vi.mock( 'electron', () => ( {
	app: mockApp,
	session: { defaultSession: mockSession },
} ) );

vi.mock( '../../app/lib/logger', () => ( {
	default: () => mockLog,
} ) );

const webContentsAt = ( url ) => ( { getURL: () => url } );

describe( 'permissions', () => {
	it( 'registers all three handlers on the default session when the app is ready', () => {
		registerPermissions();
		expect( mockApp.on ).toHaveBeenCalledWith( 'ready', expect.any( Function ) );
		mockApp.on.mock.calls[ 0 ][ 1 ]();
		expect( mockSession.setPermissionRequestHandler ).toHaveBeenCalledWith( requestHandler );
		expect( mockSession.setPermissionCheckHandler ).toHaveBeenCalledWith( checkHandler );
		expect( mockSession.setDevicePermissionHandler ).toHaveBeenCalledWith( deviceHandler );
	} );

	it.each( [ 'clipboard-sanitized-write', 'fullscreen' ] )(
		'allows %s for any page',
		( permission ) => {
			expect( isPermissionAllowed( permission, { requestingUrl: 'https://example.com/' } ) ).toBe(
				true
			);
		}
	);

	it.each( [ 'https://wordpress.com/read', 'https://my.wordpress.com/sites' ] )(
		'allows notifications for %s',
		( url ) => {
			expect( isPermissionAllowed( 'notifications', { requestingUrl: url } ) ).toBe( true );
		}
	);

	it.each( [
		'https://example.com/',
		'https://example.wordpress.com/',
		'https://wordpress.com.example.com/',
		'http://wordpress.com/',
		'file:///app/index.html',
		'',
	] )( 'denies notifications for %o', ( url ) => {
		expect( isPermissionAllowed( 'notifications', { requestingUrl: url } ) ).toBe( false );
	} );

	it( 'denies notifications to a WordPress.com frame inside a third-party page', () => {
		expect(
			isPermissionAllowed( 'notifications', {
				requestingUrl: 'https://wordpress.com/',
				topLevelUrl: 'https://example.com/',
			} )
		).toBe( false );
	} );

	it.each( [ 'media', 'geolocation', 'clipboard-read', 'hid', 'serial', 'usb', 'midiSysex' ] )(
		'denies %s even for WordPress.com',
		( permission ) => {
			expect( isPermissionAllowed( permission, { requestingUrl: 'https://wordpress.com/' } ) ).toBe(
				false
			);
			expect( isPermissionAllowed( permission, { requestingUrl: 'https://example.com/' } ) ).toBe(
				false
			);
		}
	);

	it.each( [ 'mailto:help@example.com', 'tel:+15555550100', 'sms:+15555550100' ] )(
		'lets any page open %s in another app',
		( externalUrl ) => {
			expect(
				isPermissionAllowed( 'openExternal', {
					requestingUrl: 'https://example.com/',
					externalUrl,
				} )
			).toBe( true );
		}
	);

	it.each( [ 'zoommtg://zoom.us/join', 'file:///etc/hosts', 'wpdesktop://auth', undefined ] )(
		'does not open %o in another app',
		( externalUrl ) => {
			expect(
				isPermissionAllowed( 'openExternal', {
					requestingUrl: 'https://wordpress.com/',
					externalUrl,
				} )
			).toBe( false );
		}
	);

	it( 'answers permission requests from the requesting and top-level URLs', () => {
		const callback = vi.fn();
		const wpcom = webContentsAt( 'https://wordpress.com/read' );

		requestHandler( webContentsAt( 'https://example.com/' ), 'notifications', callback, {
			requestingUrl: 'https://example.com/',
		} );
		expect( callback ).toHaveBeenLastCalledWith( false );
		expect( mockLog.info ).toHaveBeenLastCalledWith(
			"Denied permission 'notifications' requested by 'https://example.com/'"
		);

		requestHandler( wpcom, 'notifications', callback, { requestingUrl: 'https://wordpress.com/' } );
		expect( callback ).toHaveBeenLastCalledWith( true );

		requestHandler( webContentsAt( 'https://example.com/' ), 'notifications', callback, {
			requestingUrl: 'https://wordpress.com/',
		} );
		expect( callback ).toHaveBeenLastCalledWith( false );

		requestHandler( wpcom, 'media', callback, { requestingUrl: 'https://wordpress.com/' } );
		expect( callback ).toHaveBeenLastCalledWith( false );

		requestHandler( wpcom, 'openExternal', callback, {
			requestingUrl: 'https://wordpress.com/',
			externalURL: 'mailto:help@example.com',
		} );
		expect( callback ).toHaveBeenLastCalledWith( true );
	} );

	it( 'answers permission checks from the requesting and embedding origins', () => {
		expect( checkHandler( null, 'clipboard-read', 'https://example.com', {} ) ).toBe( false );
		expect( checkHandler( null, 'notifications', 'https://wordpress.com', {} ) ).toBe( true );
		expect(
			checkHandler( null, 'notifications', 'https://wordpress.com', {
				embeddingOrigin: 'https://example.com',
			} )
		).toBe( false );
	} );

	it( 'denies device access', () => {
		expect( deviceHandler() ).toBe( false );
	} );
} );
