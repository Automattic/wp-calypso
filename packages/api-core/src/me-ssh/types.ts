/**
 * List of allowed SSH key formats.
 *
 * We need to keep it in sync with \Openssh_Authorized_Key::VALID_TYPES_AND_BITS from WPCOM.
 */
export const SSHKeyTypes = {
	SSH_RSA: 'ssh-rsa',
	SSH_ED25519: 'ssh-ed25519',
	EC_DSA_SHA2_NISTP256: 'ecdsa-sha2-nistp256',
	EC_DSA_SHA2_NISTP384: 'ecdsa-sha2-nistp384',
	EC_DSA_SHA2_NISTP521: 'ecdsa-sha2-nistp521',
	SK_SSH_ED25519: 'sk-ssh-ed25519@openssh.com',
} as const;

export type SSHKeyType = ( typeof SSHKeyTypes )[ keyof typeof SSHKeyTypes ];

export interface UserSshKey {
	name: string;
	/**
	 * Missing for keys added before labels existed, and from backends that don't return it yet.
	 */
	label?: string;
	key: string;
	type: SSHKeyType;
	sha256: string;
	created_at: string;
	updated_at: string;
	site_ids: number[];
	/**
	 * Set for keys that WordPress Studio adds and removes on the user's behalf.
	 */
	managed_by?: 'studio';
	expires_at?: string;
}

export interface CreateSshKeyArgs {
	label?: string;
	key: string;
}

export interface UpdateSshKeyArgs {
	name: string;
	key?: string;
	label?: string;
}
