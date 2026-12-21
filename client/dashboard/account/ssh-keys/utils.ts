import { SSHKeyTypes } from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import type { UserSshKey } from '@automattic/api-core';

/**
 * The backend enforces both limits. We need to keep them in sync with `POST /me/ssh-keys` in WPCOM.
 */
export const MAX_SSH_KEYS = 10;

export const SSH_KEY_LABEL_MAX_LENGTH = 50;

const escapeRegExp = ( value: string ) => value.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );

const sshKeyValidation = new RegExp(
	`^(?:${ Object.values( SSHKeyTypes ).map( escapeRegExp ).join( '|' ) })\\s.+`
);

export const isSshKeyValid = ( key: string ) => sshKeyValidation.test( key );

export const isStudioSshKey = ( sshKey: Pick< UserSshKey, 'managed_by' > ) =>
	sshKey.managed_by === 'studio';

export const isSshKeyExpired = ( sshKey: Pick< UserSshKey, 'expires_at' >, now = Date.now() ) =>
	!! sshKey.expires_at && new Date( sshKey.expires_at ).getTime() <= now;

/**
 * Studio keys don't count toward `MAX_SSH_KEYS`: the backend leaves them out of the limit.
 */
export const hasReachedSshKeyLimit = ( sshKeys: Pick< UserSshKey, 'managed_by' >[] ) =>
	sshKeys.filter( ( sshKey ) => ! isStudioSshKey( sshKey ) ).length >= MAX_SSH_KEYS;

export const getSshKeyLabel = ( sshKey: Pick< UserSshKey, 'name' | 'label' > ) =>
	sshKey.label || sshKey.name;

/**
 * Returns the comment at the end of a public key (for example `user@host`), cut to the label
 * length limit. The server drops the comment when it stores the key, so only the UI can read it.
 */
export const getSshKeyComment = ( key: string ) => {
	const trimmedKey = key.trim();
	if ( ! isSshKeyValid( trimmedKey ) ) {
		return '';
	}
	return trimmedKey
		.split( /\s+/ )
		.slice( 2 )
		.join( ' ' )
		.slice( 0, SSH_KEY_LABEL_MAX_LENGTH )
		.trim();
};

export const getSshKeyHelpText = () =>
	__(
		'Paste your SSH public key here. It should begin with ssh-rsa, ssh-ed25519, ecdsa-sha2-nistp256, ecdsa-sha2-nistp384, ecdsa-sha2-nistp521 or sk-ssh-ed25519@openssh.com…'
	);

export const getInvalidSshKeyMessage = () =>
	__(
		'Invalid SSH public key. It should begin with ssh-rsa, ssh-ed25519, ecdsa-sha2-nistp256, ecdsa-sha2-nistp384, ecdsa-sha2-nistp521, or sk-ssh-ed25519@openssh.com.'
	);
