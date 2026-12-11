import { __, sprintf } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import { useLocale } from '../../../../app/locale';
import { formatDate } from '../../../../utils/datetime';
import { isSshKeyExpired, isStudioSshKey } from '../../utils';
import type { UserSshKey } from '@automattic/api-core';

type SshKeyStatus = Pick< UserSshKey, 'managed_by' | 'expires_at' >;

export function SshKeyStudioBadge( { sshKey }: { sshKey: SshKeyStatus } ) {
	if ( ! isStudioSshKey( sshKey ) ) {
		return null;
	}

	return (
		<Badge intent="none">
			{
				/* translators: WordPress Studio, the local development app. */
				__( 'Studio' )
			}
		</Badge>
	);
}

export function SshKeyExpiryBadge( { sshKey }: { sshKey: SshKeyStatus } ) {
	const locale = useLocale();

	if ( isSshKeyExpired( sshKey ) ) {
		return <Badge intent="high">{ __( 'Expired' ) }</Badge>;
	}

	const expiresOn = sshKey.expires_at
		? formatDate( new Date( sshKey.expires_at ), locale, { dateStyle: 'long', timeStyle: 'short' } )
		: '';
	if ( ! expiresOn ) {
		return null;
	}

	return (
		<Badge intent="low">
			{ sprintf(
				/* translators: %s is the date and time the SSH key expires. */
				__( 'Expires on %s' ),
				expiresOn
			) }
		</Badge>
	);
}
