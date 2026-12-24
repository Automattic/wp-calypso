/**
 * @vitest-environment jsdom
 */
import { Reader, SubscriptionManager } from '@automattic/data-stores';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import wpcomRequest from 'wpcom-proxy-request';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { UserSettings } from '../';

vi.mock( '@wordpress/a11y', () => ( { speak: vi.fn() } ) );
vi.mock( 'wpcom-proxy-request', () => ( { default: vi.fn() } ) );

const savedSettings: Reader.SubscriptionManagerUserSettings = {
	mail_option: 'html',
	delivery_day: 0,
	delivery_hour: 0,
	blocked: false,
	email: 'reader@example.com',
};

const SettingsFromApi = () => {
	const { data } = SubscriptionManager.useUserSettingsQuery();
	return data ? <UserSettings value={ data } /> : null;
};

const renderSettings = (
	settings: Reader.SubscriptionManagerUserSettings,
	{ failFirstSave = false } = {}
) => {
	const saves: object[] = [];
	let current = settings;
	vi.mocked( wpcomRequest ).mockImplementation( async ( { path, method, body } ) => {
		if ( path === '/me' ) {
			return { ID: 1, username: 'reader' };
		}
		if ( method === 'POST' ) {
			const { switch_current_subscriptions, block_all_emails, ...changes } =
				body as Reader.SubscriptionManagerUserSettingsUpdate;
			saves.push( body as object );
			current = {
				...current,
				...changes,
				blocked: block_all_emails ?? changes.blocked ?? current.blocked,
			};
			if ( switch_current_subscriptions ) {
				current.current_subscriptions_off = switch_current_subscriptions === 'off';
			}
			if ( failFirstSave && saves.length === 1 ) {
				return { settings: { errors: { update_failed: [ 'Update failed.' ] } } };
			}
		}
		return { settings: current };
	} );

	renderWithProvider( <SettingsFromApi /> );
	return saves;
};

describe( 'UserSettings', () => {
	it( 'keeps unsaved edits when emails are turned off, and leaves the block out of the save', async () => {
		const user = userEvent.setup();
		const saves = renderSettings( { ...savedSettings, current_subscriptions_off: false } );
		const { blocked, ...otherSettings } = savedSettings;

		await user.selectOptions( await screen.findByLabelText( 'Email format' ), 'text' );
		await user.click(
			screen.getByRole( 'button', { name: 'Turn off emails for all current subscriptions' } )
		);
		await screen.findByRole( 'button', { name: 'Turn them back on' } );
		await user.click( screen.getByRole( 'button', { name: 'Save changes' } ) );
		await screen.findByText( 'Settings saved' );

		expect( saves ).toEqual( [
			{ switch_current_subscriptions: 'off' },
			{ ...otherSettings, mail_option: 'text' },
		] );
	} );

	it( 'ends the block when a blocked reader unticks it and saves', async () => {
		const user = userEvent.setup();
		const saves = renderSettings( {
			...savedSettings,
			blocked: true,
			current_subscriptions_off: false,
		} );

		await user.click( await screen.findByRole( 'checkbox', { name: /Block all emails/ } ) );
		await user.click( screen.getByRole( 'button', { name: 'Save changes' } ) );
		await screen.findByText( 'Settings saved' );

		expect( saves ).toHaveLength( 1 );
		expect( saves[ 0 ] ).toHaveProperty( 'block_all_emails', false );
	} );

	it( 'turns emails back on for a reader who turned them off earlier', async () => {
		const user = userEvent.setup();
		const saves = renderSettings( { ...savedSettings, current_subscriptions_off: true } );

		await user.click( await screen.findByRole( 'button', { name: 'Turn them back on' } ) );
		await screen.findByText( 'Your subscription emails are back on.' );

		expect( saves ).toEqual( [ { switch_current_subscriptions: 'on' } ] );
	} );

	it( 'sends the block again when a failed save had already set it', async () => {
		const user = userEvent.setup();
		const saves = renderSettings(
			{ ...savedSettings, current_subscriptions_off: false },
			{ failFirstSave: true }
		);

		await user.click( await screen.findByRole( 'checkbox', { name: /Block all emails/ } ) );
		await user.click( screen.getByRole( 'button', { name: 'Save changes' } ) );
		await screen.findByText( 'Something went wrong.' );
		await user.click( screen.getByRole( 'button', { name: 'Save changes' } ) );
		await screen.findByText( 'Settings saved' );

		expect( saves ).toHaveLength( 2 );
		expect( saves[ 1 ] ).toHaveProperty( 'block_all_emails', true );
	} );

	it( 'keeps the pause checkbox when the API has no separate switch', async () => {
		const user = userEvent.setup();
		const saves = renderSettings( { ...savedSettings, current_subscriptions_off: null } );

		const pause = await screen.findByRole( 'checkbox', { name: /Pause/ } );
		expect( screen.queryByRole( 'button', { name: /Turn off emails/ } ) ).not.toBeInTheDocument();
		await user.click( pause );
		await user.click( screen.getByRole( 'button', { name: 'Save changes' } ) );
		await screen.findByText( 'Settings saved' );

		expect( saves ).toEqual( [ { ...savedSettings, blocked: true } ] );
	} );
} );
