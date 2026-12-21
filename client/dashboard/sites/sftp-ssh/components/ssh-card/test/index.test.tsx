/**
 * @vitest-environment jsdom
 */

import { sshKeysQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch, select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { useState } from 'react';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { render } from '../../../../../test-utils';
import SshCard from '../index';

const siteId = 123;
const sftpUsers = [ { username: 'example.wordpress.com', password: '' } ];

describe( '<SshCard>', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ siteId }/hosting/ssh-keys` )
			.reply( 200, { ssh_keys: [] } );
	} );

	afterEach( () => {
		select( noticesStore )
			.getNotices()
			.forEach( ( notice ) => dispatch( noticesStore ).removeNotice( notice.id ) );
	} );

	test( 'keeps the SSH settings hidden and the toggle disabled while user SSH keys load', async () => {
		let resolveUserSshKeys: () => void = () => {};
		const userSshKeysLoaded = new Promise< void >( ( resolve ) => {
			resolveUserSshKeys = resolve;
		} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/ssh-keys' )
			.reply( async () => {
				await userSshKeysLoaded;
				return [ 200, [ { name: 'default', key: 'ssh-rsa AAAA', sha256: 'abc', created_at: '' } ] ];
			} );

		render( <SshCard siteId={ siteId } sftpUsers={ sftpUsers } sshEnabled /> );

		const toggle = screen.getByRole( 'checkbox', { name: 'Enable SSH access for this site' } );
		expect( toggle ).toBeDisabled();
		expect( screen.queryByText( 'Connection command' ) ).not.toBeInTheDocument();

		resolveUserSshKeys();

		expect( await screen.findByText( 'Connection command' ) ).toBeVisible();
		expect( toggle ).toBeEnabled();
	} );

	test( 'waits for user SSH keys to refetch even when they are already cached', async () => {
		let resolveUserSshKeys: () => void = () => {};
		const userSshKeysLoaded = new Promise< void >( ( resolve ) => {
			resolveUserSshKeys = resolve;
		} );
		const userSshKeysRequest = nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/ssh-keys' )
			.reply( async () => {
				await userSshKeysLoaded;
				return [ 200, [] ];
			} );
		const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
		queryClient.setQueryData( sshKeysQuery().queryKey, [] );

		render( <SshCard siteId={ siteId } sftpUsers={ sftpUsers } sshEnabled />, { queryClient } );

		await waitFor( () => expect( userSshKeysRequest.isDone() ).toBe( true ) );
		expect(
			screen.getByRole( 'checkbox', { name: 'Enable SSH access for this site' } )
		).toBeDisabled();
		expect( screen.queryByText( 'Connection command' ) ).not.toBeInTheDocument();

		resolveUserSshKeys();

		expect( await screen.findByText( 'Connection command' ) ).toBeVisible();
	} );

	test( 'does not load user SSH keys when SSH is disabled', async () => {
		render( <SshCard siteId={ siteId } sftpUsers={ sftpUsers } sshEnabled={ false } /> );

		expect( await screen.findByRole( 'link', { name: /Learn more/ } ) ).toBeVisible();
		expect(
			screen.getByRole( 'checkbox', { name: 'Enable SSH access for this site' } )
		).toBeEnabled();
		expect( screen.queryByText( 'Connection command' ) ).not.toBeInTheDocument();
	} );

	test( 'shows the enabled snackbar only after user SSH keys have loaded', async () => {
		const user = userEvent.setup();
		let resolveUserSshKeys: () => void = () => {};
		const userSshKeysLoaded = new Promise< void >( ( resolve ) => {
			resolveUserSshKeys = resolve;
		} );
		const enableRequest = nock( 'https://public-api.wordpress.com' )
			.post( `/wpcom/v2/sites/${ siteId }/hosting/ssh-access`, { setting: 'ssh' } )
			.reply( 200, { setting: 'ssh' } );
		const userSshKeysRequest = nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/ssh-keys' )
			.reply( async () => {
				await userSshKeysLoaded;
				return [ 200, [] ];
			} );

		render( <SshCard siteId={ siteId } sftpUsers={ sftpUsers } sshEnabled={ false } /> );

		await user.click( screen.getByRole( 'checkbox', { name: 'Enable SSH access for this site' } ) );
		await waitFor( () => expect( enableRequest.isDone() ).toBe( true ) );
		await waitFor( () => expect( userSshKeysRequest.isDone() ).toBe( true ) );
		expect( select( noticesStore ).getNotices() ).toEqual( [] );

		resolveUserSshKeys();

		await waitFor( () =>
			expect( select( noticesStore ).getNotices() ).toEqual( [
				expect.objectContaining( {
					content: 'SSH access has been successfully enabled for this site.',
				} ),
			] )
		);
	} );

	test( 'updates the connection command when the site changes', async () => {
		const stagingSiteId = 456;
		nock( 'https://public-api.wordpress.com' ).get( '/wpcom/v2/me/ssh-keys' ).reply( 200, [] );
		const stagingSshKeysRequest = nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ stagingSiteId }/hosting/ssh-keys` )
			.reply( 200, { ssh_keys: [] } );

		const SiteSwitcher = () => {
			const [ isStaging, setIsStaging ] = useState( false );
			return (
				<>
					<button onClick={ () => setIsStaging( true ) }>Switch to staging</button>
					<SshCard
						siteId={ isStaging ? stagingSiteId : siteId }
						sftpUsers={
							isStaging
								? [ { username: 'staging.example.wordpress.com', password: '' } ]
								: sftpUsers
						}
						sshEnabled
					/>
				</>
			);
		};
		const user = userEvent.setup();
		render( <SiteSwitcher /> );

		expect( await screen.findByRole( 'textbox', { name: 'Connection command' } ) ).toHaveValue(
			'ssh example.wordpress.com@ssh.wp.com'
		);

		await user.click( screen.getByRole( 'button', { name: 'Switch to staging' } ) );

		expect( screen.getByRole( 'textbox', { name: 'Connection command' } ) ).toHaveValue(
			'ssh staging.example.wordpress.com@ssh.wp.com'
		);
		await waitFor( () => expect( stagingSshKeysRequest.isDone() ).toBe( true ) );
	} );

	const userSshKey = (
		name: string,
		label?: string,
		overrides: { managed_by?: 'studio'; expires_at?: string } = {}
	) => ( {
		name,
		label,
		key: 'ssh-ed25519 AAAA',
		type: 'ssh-ed25519',
		sha256: `SHA256:${ name }`,
		created_at: '2026-10-01T00:00:00Z',
		updated_at: '2026-10-01T00:00:00Z',
		site_ids: [],
		...overrides,
	} );
	const siteSshKey = (
		user_login: string,
		name: string,
		label?: string,
		overrides: { managed_by?: 'studio'; expires_at?: string } = {}
	) => ( {
		user_login,
		name,
		label,
		sha256: `SHA256:${ user_login }-${ name }`,
		attached_at: '2026-10-02T00:00:00Z',
		...overrides,
	} );

	const renderCard = ( {
		userSshKeys,
		siteSshKeys,
	}: {
		userSshKeys: ReturnType< typeof userSshKey >[];
		siteSshKeys: ReturnType< typeof siteSshKey >[];
	} ) => {
		nock.cleanAll();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ siteId }/hosting/ssh-keys` )
			.reply( 200, { ssh_keys: siteSshKeys } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/ssh-keys' )
			.reply( 200, userSshKeys );

		return render( <SshCard siteId={ siteId } sftpUsers={ sftpUsers } sshEnabled />, {
			config: {
				...APP_CONTEXT_DEFAULT_CONFIG,
				supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, me: true },
			},
		} );
	};

	test( 'shows labels of attached keys, with the owner for other users’ keys', async () => {
		renderCard( {
			userSshKeys: [ userSshKey( 'laptop', 'Personal laptop' ) ],
			siteSshKeys: [
				siteSshKey( 'testuser', 'laptop', 'Personal laptop' ),
				siteSshKey( 'otheruser', 'ci', 'CI deploys' ),
				siteSshKey( 'otheruser', 'default' ),
			],
		} );

		expect( await screen.findByText( 'Personal laptop' ) ).toBeVisible();
		expect( screen.getByText( 'CI deploys (otheruser)' ) ).toBeVisible();
		expect( screen.getByText( 'default (otheruser)' ) ).toBeVisible();
	} );

	test( 'marks attached Studio keys and their expiry', async () => {
		renderCard( {
			userSshKeys: [],
			siteSshKeys: [
				siteSshKey( 'testuser', 'laptop', 'Personal laptop' ),
				siteSshKey( 'testuser', 'studio', 'Studio on MacBook', {
					managed_by: 'studio',
					expires_at: '2999-01-15T10:00:00Z',
				} ),
				siteSshKey( 'otheruser', 'studio', 'Studio on desktop', {
					managed_by: 'studio',
					expires_at: '2026-01-15T10:00:00Z',
				} ),
			],
		} );

		expect( await screen.findByText( 'Studio on MacBook' ) ).toBeVisible();
		expect( screen.getAllByText( 'Studio' ) ).toHaveLength( 2 );
		expect( screen.getByText( /^Expires on January 15, 2999 at / ) ).toBeVisible();
		expect( screen.getByText( 'Expired' ) ).toBeVisible();
	} );

	test( 'lets the user attach keys that are not attached yet', async () => {
		const user = userEvent.setup();
		renderCard( {
			userSshKeys: [
				userSshKey( 'laptop', 'Personal laptop' ),
				userSshKey( 'ci', 'CI deploys' ),
				userSshKey( 'desktop', 'Desktop' ),
			],
			siteSshKeys: [
				siteSshKey( 'testuser', 'laptop', 'Personal laptop' ),
				siteSshKey( 'otheruser', 'ci', 'CI deploys' ),
			],
		} );

		const select = await screen.findByRole( 'combobox', { name: 'Attach another SSH key' } );
		expect( screen.getAllByRole( 'option' ).map( ( option ) => option.textContent ) ).toEqual( [
			'CI deploys',
			'Desktop',
		] );
		expect( select ).toHaveValue( 'ci' );

		await user.selectOptions( select, 'desktop' );
		const attachRequest = nock( 'https://public-api.wordpress.com' )
			.post( `/wpcom/v2/sites/${ siteId }/hosting/ssh-keys`, { name: 'desktop' } )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ siteId }/hosting/ssh-keys` )
			.reply( 200, { ssh_keys: [] } );
		await user.click( screen.getByRole( 'button', { name: 'Attach SSH key to site' } ) );

		await waitFor( () => expect( attachRequest.isDone() ).toBe( true ) );
	} );

	test( 'offers the user’s keys when only other users’ keys are attached', async () => {
		renderCard( {
			userSshKeys: [ userSshKey( 'laptop', 'Personal laptop' ) ],
			siteSshKeys: [
				siteSshKey( 'otheruser', 'ci', 'CI deploys' ),
				siteSshKey( 'otheruser', 'desktop', 'Desktop' ),
			],
		} );

		expect( await screen.findByText( 'CI deploys (otheruser)' ) ).toBeVisible();
		expect( screen.getByRole( 'combobox', { name: 'Attach another SSH key' } ) ).toHaveValue(
			'laptop'
		);
	} );

	test( 'hides the attach form once every key of the user is attached', async () => {
		renderCard( {
			userSshKeys: [ userSshKey( 'laptop', 'Personal laptop' ), userSshKey( 'ci', 'CI deploys' ) ],
			siteSshKeys: [
				siteSshKey( 'testuser', 'laptop', 'Personal laptop' ),
				siteSshKey( 'testuser', 'ci', 'CI deploys' ),
			],
		} );

		expect( await screen.findByText( 'CI deploys' ) ).toBeVisible();
		expect( screen.queryByRole( 'combobox' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Attach SSH key to site' } )
		).not.toBeInTheDocument();
	} );

	test( 'does not offer expired keys to attach', async () => {
		renderCard( {
			userSshKeys: [
				userSshKey( 'laptop', 'Personal laptop' ),
				userSshKey( 'studio', 'Studio on MacBook', {
					managed_by: 'studio',
					expires_at: '2026-01-15T10:00:00Z',
				} ),
			],
			siteSshKeys: [],
		} );

		await screen.findByRole( 'combobox', { name: 'SSH key' } );
		expect( screen.getAllByRole( 'option' ).map( ( option ) => option.textContent ) ).toEqual( [
			'Personal laptop',
		] );
	} );

	test( 'does not offer Studio keys to attach', async () => {
		renderCard( {
			userSshKeys: [
				userSshKey( 'laptop', 'Personal laptop' ),
				userSshKey( 'studio', 'Studio on MacBook', {
					managed_by: 'studio',
					expires_at: '2999-01-15T10:00:00Z',
				} ),
			],
			siteSshKeys: [],
		} );

		await screen.findByRole( 'combobox', { name: 'SSH key' } );
		expect( screen.getAllByRole( 'option' ).map( ( option ) => option.textContent ) ).toEqual( [
			'Personal laptop',
		] );
	} );

	test( 'shows no keys to attach when the user only has Studio keys', async () => {
		renderCard( {
			userSshKeys: [
				userSshKey( 'studio', 'Studio on MacBook', {
					managed_by: 'studio',
					expires_at: '2999-01-15T10:00:00Z',
				} ),
			],
			siteSshKeys: [],
		} );

		expect( await screen.findByRole( 'combobox', { name: 'SSH key' } ) ).toBeDisabled();
		expect( screen.getAllByRole( 'option' ).map( ( option ) => option.textContent ) ).toEqual( [
			'No SSH keys available',
		] );
		expect( screen.getByRole( 'button', { name: 'Attach SSH key to site' } ) ).toBeDisabled();
	} );

	test( 'shows no keys to attach when only the user’s Studio key is attached', async () => {
		const studioKey = {
			managed_by: 'studio' as const,
			expires_at: '2999-01-15T10:00:00Z',
		};
		renderCard( {
			userSshKeys: [ userSshKey( 'studio', 'Studio on MacBook', studioKey ) ],
			siteSshKeys: [ siteSshKey( 'testuser', 'studio', 'Studio on MacBook', studioKey ) ],
		} );

		expect( await screen.findByText( 'Studio on MacBook' ) ).toBeVisible();
		expect( screen.getByRole( 'combobox', { name: 'Attach another SSH key' } ) ).toBeDisabled();
		expect( screen.getByRole( 'button', { name: 'Attach SSH key to site' } ) ).toBeDisabled();
	} );

	test( 'does not count Studio keys toward the limit', async () => {
		renderCard( {
			userSshKeys: [
				...Array.from( { length: 9 }, ( _, index ) => userSshKey( `key-${ index }` ) ),
				userSshKey( 'studio', 'Studio on MacBook', { managed_by: 'studio' } ),
			],
			siteSshKeys: [],
		} );

		expect( await screen.findByRole( 'link', { name: /Add new SSH key/ } ) ).toBeVisible();
	} );

	test( 'hides adding keys at the limit', async () => {
		renderCard( {
			userSshKeys: Array.from( { length: 10 }, ( _, index ) => userSshKey( `key-${ index }` ) ),
			siteSshKeys: [],
		} );

		await screen.findByRole( 'button', { name: 'Attach SSH key to site' } );
		expect( screen.queryByRole( 'link', { name: /Add new SSH key/ } ) ).not.toBeInTheDocument();
	} );
} );
