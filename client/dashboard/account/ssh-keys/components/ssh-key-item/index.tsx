import { formatNumber } from '@automattic/number-formatters';
import {
	DropdownMenu,
	MenuGroup,
	MenuItem,
	__experimentalText as Text,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { moreVertical } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { useLocale } from '../../../../app/locale';
import { ActionList } from '../../../../components/action-list';
import { formatDate } from '../../../../utils/datetime';
import { getSshKeyLabel } from '../../utils';
import { SshKeyExpiryBadge, SshKeyStudioBadge } from '../ssh-key-badges';
import type { UserSshKey } from '@automattic/api-core';

export default function SshKeyItem( {
	sshKey,
	onEdit,
	onDelete,
}: {
	sshKey: UserSshKey;
	onEdit: () => void;
	onDelete: () => void;
} ) {
	const locale = useLocale();
	const label = getSshKeyLabel( sshKey );
	const siteCount = sshKey.site_ids?.length ?? 0;

	const addedOn = sprintf(
		/* translators: %s is the date the SSH key was added. */
		__( 'Added on %s' ),
		formatDate( new Date( sshKey.created_at ), locale, { dateStyle: 'long' } )
	);

	const attachedTo = siteCount
		? sprintf(
				/* translators: %s is the number of sites. */
				_n( 'Attached to %s site', 'Attached to %s sites', siteCount ),
				formatNumber( siteCount )
			)
		: __( 'Not attached to any sites' );

	return (
		<ActionList.ActionItem
			title={ label }
			description={
				<Stack direction="column" gap="sm" align="flex-start">
					<Text variant="muted" lineHeight="20px" size="13px" style={ { wordBreak: 'break-all' } }>
						{ sshKey.sha256 }
					</Text>
					<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
						<SshKeyStudioBadge sshKey={ sshKey } />
						<Badge intent="informational">{ addedOn }</Badge>
						<SshKeyExpiryBadge sshKey={ sshKey } />
						<Badge intent={ siteCount ? 'stable' : 'draft' }>{ attachedTo }</Badge>
					</Stack>
				</Stack>
			}
			actions={
				<DropdownMenu
					toggleProps={ { __next40pxDefaultSize: true, size: 'compact' } }
					icon={ moreVertical }
					label={ sprintf(
						/* translators: %s is the SSH key label. */
						__( 'Actions for %s' ),
						label
					) }
				>
					{ ( { onClose } ) => (
						<MenuGroup>
							<MenuItem
								onClick={ () => {
									onEdit();
									onClose();
								} }
							>
								{ __( 'Edit' ) }
							</MenuItem>
							<MenuItem
								isDestructive
								onClick={ () => {
									onDelete();
									onClose();
								} }
							>
								{ __( 'Delete' ) }
							</MenuItem>
						</MenuGroup>
					) }
				</DropdownMenu>
			}
		/>
	);
}
