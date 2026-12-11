import {
	getSshKeyComment,
	hasReachedSshKeyLimit,
	isSshKeyExpired,
	isSshKeyValid,
	MAX_SSH_KEYS,
} from '../utils';

describe( 'isSshKeyValid', () => {
	test.each( [
		'ssh-rsa AAAAB3NzaC1yc2E user@host',
		'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5 user@host',
		'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTY= user@host',
		'sk-ssh-ed25519@openssh.com AAAAGnNrLXNzaC1lZDI1NTE5QG9wZW5zc2guY29t user@host',
	] )( 'accepts %s', ( key ) => {
		expect( isSshKeyValid( key ) ).toBe( true );
	} );

	test.each( [
		'',
		'ssh-dss AAAAB3NzaC1kc3M user@host',
		'ssh-ed25519',
		'sk-ssh-ed25519@openssh.com',
		'sk-ssh-ed25519@opensshXcom AAAAGnNrLXNzaC1lZDI1NTE5QG9wZW5zc2guY29t user@host',
	] )( 'rejects %s', ( key ) => {
		expect( isSshKeyValid( key ) ).toBe( false );
	} );
} );

describe( 'getSshKeyComment', () => {
	test( 'returns the comment after the key', () => {
		expect( getSshKeyComment( 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5 user@host' ) ).toBe( 'user@host' );
	} );

	test( 'keeps comments with spaces', () => {
		expect( getSshKeyComment( '  ssh-rsa AAAAB3NzaC1yc2E  Work   laptop \n' ) ).toBe(
			'Work laptop'
		);
	} );

	test( 'cuts long comments to the label length limit', () => {
		expect( getSshKeyComment( `ssh-rsa AAAAB3NzaC1yc2E ${ 'a'.repeat( 60 ) }` ) ).toHaveLength(
			50
		);
	} );

	test.each( [ '', 'ssh-rsa AAAAB3NzaC1yc2E', 'not-a-key AAAA user@host' ] )(
		'returns an empty string for %p',
		( key ) => {
			expect( getSshKeyComment( key ) ).toBe( '' );
		}
	);
} );

describe( 'isSshKeyExpired', () => {
	const now = new Date( '2026-12-08T12:00:00Z' ).getTime();

	test( 'is false for a key without an expiry date', () => {
		expect( isSshKeyExpired( {}, now ) ).toBe( false );
	} );

	test( 'is false for a key that expires later', () => {
		expect( isSshKeyExpired( { expires_at: '2026-12-09T12:00:00+00:00' }, now ) ).toBe( false );
	} );

	test( 'is true for a key whose expiry date has passed', () => {
		expect( isSshKeyExpired( { expires_at: '2026-12-07T12:00:00+00:00' }, now ) ).toBe( true );
	} );
} );

describe( 'hasReachedSshKeyLimit', () => {
	const userKeys = Array.from( { length: MAX_SSH_KEYS - 1 }, () => ( {} ) );

	test( 'counts keys the user added', () => {
		expect( hasReachedSshKeyLimit( userKeys ) ).toBe( false );
		expect( hasReachedSshKeyLimit( [ ...userKeys, {} ] ) ).toBe( true );
	} );

	test( 'leaves Studio keys out', () => {
		expect( hasReachedSshKeyLimit( [ ...userKeys, { managed_by: 'studio' } ] ) ).toBe( false );
	} );
} );
