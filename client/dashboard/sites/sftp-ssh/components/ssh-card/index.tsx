import { isWpError } from '@automattic/api-core';
import {
	siteSshAccessEnableMutation,
	siteSshAccessDisableMutation,
	siteSshKeysQuery,
	siteSshKeysAttachMutation,
	siteSshKeysDetachMutation,
	sshKeysQuery,
} from '@automattic/api-queries';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
	__experimentalText as Text,
	BaseControl,
	Button,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf, __ } from '@wordpress/i18n';
import { trash } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { Badge, Link, Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import {
	SshKeyExpiryBadge,
	SshKeyStudioBadge,
} from '../../../../account/ssh-keys/components/ssh-key-badges';
import {
	getSshKeyLabel,
	hasReachedSshKeyLimit,
	isSshKeyExpired,
	isStudioSshKey,
} from '../../../../account/ssh-keys/utils';
import { useAuth } from '../../../../app/auth';
import { useAppContext } from '../../../../app/context';
import { useIntlLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { securitySshKeyRoute } from '../../../../app-dotcom/routes/me/security/ssh-key/route';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import ClipboardInputControl from '../../../../components/clipboard-input-control';
import InlineSupportLink from '../../../../components/inline-support-link';
import RouterLinkButton from '../../../../components/router-link-button';
import { SectionHeader } from '../../../../components/section-header';
import { isDashboardBackport } from '../../../../utils/is-dashboard-backport';
import { reauthRequiredLink } from '../../../../utils/link';
import type { SftpUser, SiteSshKey, UserSshKey } from '@automattic/api-core';
import type { DataFormControlProps, Field } from '@wordpress/dataviews';

type SshCardFormData = {
	connection_command: string;
	ssh_key: string;
};

const getSiteSshKeyTitle = ( siteSshKey: SiteSshKey, currentUserLogin: string ) => {
	const label = getSshKeyLabel( siteSshKey );
	if ( siteSshKey.user_login === currentUserLogin ) {
		return label;
	}

	return sprintf(
		/* translators: %1$s is the SSH key label, %2$s is the username of the key owner. */
		__( '%1$s (%2$s)' ),
		label,
		siteSshKey.user_login
	);
};

const SshKeyCard = ( {
	siteSshKey,
	title,
	userLocale,
	isBusy,
	onDetach,
}: {
	siteSshKey: SiteSshKey;
	title: string;
	userLocale: string;
	isBusy: boolean;
	onDetach: ( siteSshKey: SiteSshKey ) => void;
} ) => {
	return (
		<Card size="small">
			<CardBody>
				<Stack gap="lg" align="flex-start" justify="space-between">
					<Stack direction="column" gap="md" align="flex-start">
						<Stack direction="column" gap="xs">
							<Text>{ title }</Text>
							<Text variant="muted">{ siteSshKey.sha256 }</Text>
						</Stack>
						<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
							<SshKeyStudioBadge sshKey={ siteSshKey } />
							<Badge intent="informational" style={ { height: '24px' } }>
								{ sprintf(
									/* translators: %s is when the SSH key was attached. */
									__( 'Attached on %s' ),
									new Intl.DateTimeFormat( userLocale, {
										dateStyle: 'long',
										timeStyle: 'medium',
									} ).format( new Date( siteSshKey.attached_at ) )
								) }
							</Badge>
							<SshKeyExpiryBadge sshKey={ siteSshKey } />
						</Stack>
					</Stack>
					<Button
						icon={ trash }
						label={ __( 'Detach' ) }
						isBusy={ isBusy }
						style={ { margin: '-6px' } }
						onClick={ () => onDetach( siteSshKey ) }
					/>
				</Stack>
			</CardBody>
		</Card>
	);
};

const AddSshKeyButton = () => {
	const { supports } = useAppContext();

	if ( isDashboardBackport() ) {
		return (
			<Button variant="secondary" target="_blank" href="/me/security/ssh-key" rel="noreferrer">
				{ __( 'Add new SSH key ↗' ) }
			</Button>
		);
	}

	// The SSH key settings page only exists in dashboards that register the
	// `/me/security` routes.
	if ( ! ( supports.me && supports.me.security ) ) {
		return null;
	}

	return (
		<RouterLinkButton
			to={ securitySshKeyRoute.fullPath }
			search={ { back_to: 'site-settings-sftp-ssh' } }
			variant="secondary"
		>
			{ __( 'Add new SSH key' ) }
		</RouterLinkButton>
	);
};

export default function SshCard( {
	siteId,
	sftpUsers,
	sshEnabled,
}: {
	siteId: number;
	sftpUsers: SftpUser[];
	sshEnabled: boolean;
} ) {
	const { user } = useAuth();
	const queryClient = useQueryClient();
	const { data: siteSshKeys } = useQuery( siteSshKeysQuery( siteId ) );
	const {
		data: userSshKeys,
		error: userSshKeysError,
		isFetchedAfterMount: isUserSshKeysFetchedAfterMount,
	} = useQuery( {
		...sshKeysQuery(),
		enabled: sshEnabled,
	} );
	// Enabling shows its own notice once the keys have loaded.
	const disabledNotice = ( { setting }: { setting: string } ) =>
		setting === 'ssh'
			? undefined
			: __( 'SSH access has been successfully disabled for this site.' );
	const toggleSshAccessMutation = useMutation(
		! sshEnabled
			? withSnackbar( siteSshAccessEnableMutation( siteId ), {
					success: disabledNotice,
					error: __(
						'Sorry, we had a problem enabling SSH access for this site. Please refresh the page and try again.'
					),
				} )
			: withSnackbar( siteSshAccessDisableMutation( siteId ), {
					success: disabledNotice,
					error: __(
						'Sorry, we had a problem disabling SSH access for this site. Please refresh the page and try again.'
					),
				} )
	);
	const attachSshKeyMutation = useMutation(
		withSnackbar( siteSshKeysAttachMutation( siteId ), {
			error: __(
				'Sorry, we had a problem attaching SSH key to this site. Please refresh the page and try again.'
			),
		} )
	);
	const detachSshKeyMutation = useMutation(
		withSnackbar( siteSshKeysDetachMutation( siteId ), {
			error: __(
				'Sorry, we had a problem detaching SSH key from this site. Please refresh the page and try again.'
			),
		} )
	);
	const { createSuccessNotice } = useDispatch( noticesStore );
	const userLocale = useIntlLocale();
	// Studio keys can't be attached to a site: `POST /sites/{id}/hosting/ssh-keys` refuses them.
	const attachableUserSshKeys = useMemo(
		() => ( userSshKeys ?? [] ).filter( ( userSshKey ) => ! isStudioSshKey( userSshKey ) ),
		[ userSshKeys ]
	);
	const hasUserSshKeys = attachableUserSshKeys.length > 0;
	// Take opportunity while showing the sshEnabled loading state to also fetch the user SSH keys.
	const isLoadingUserSshKeys = sshEnabled && ! isUserSshKeysFetchedAfterMount;
	const showSshSettings = sshEnabled && ! isLoadingUserSshKeys;
	const [ sshKey, setSshKey ] = useState( 'default' );

	const unattachedUserSshKeys = useMemo(
		() =>
			attachableUserSshKeys.filter(
				( userSshKey: UserSshKey ) =>
					! isSshKeyExpired( userSshKey ) &&
					! siteSshKeys?.some(
						( siteSshKey: SiteSshKey ) =>
							siteSshKey.user_login === user.username && siteSshKey.name === userSshKey.name
					)
			),
		[ attachableUserSshKeys, siteSshKeys, user.username ]
	);

	// Fall back to the first key that can still be attached, for example after the selected key was attached.
	const selectedSshKey = unattachedUserSshKeys.some( ( { name } ) => name === sshKey )
		? sshKey
		: ( unattachedUserSshKeys[ 0 ]?.name ?? '' );
	const showAttachSshKey = ! hasUserSshKeys || unattachedUserSshKeys.length > 0;
	const showAddSshKey = ! hasReachedSshKeyLimit( userSshKeys ?? [] );

	const handleCopy = ( label?: React.ReactNode ) => {
		if ( ! label ) {
			return;
		}

		createSuccessNotice(
			sprintf(
				/* translators: %s is the copied field */
				__( 'Copied %s to clipboard.' ),
				String( label )
			),
			{
				type: 'snackbar',
			}
		);
	};

	const handleToggleSshAccess = () => {
		toggleSshAccessMutation.mutate( undefined, {
			onSuccess: async ( { setting } ) => {
				if ( setting === 'ssh' ) {
					// Don't show snackbar until we know ssh keys have finished loading, so that
					// the snackbar doesn't pop up moments before the ssh settings form.
					try {
						await queryClient.fetchQuery( sshKeysQuery() );
					} catch ( error ) {
						if ( isWpError( error ) && error.code === 'reauthorization_required' ) {
							// We will redirect, so show no notice.
							return;
						}
					}
					// eslint-disable-next-line no-restricted-syntax -- It waits for the SSH keys to load, and is skipped when the user is sent to reauthorize.
					createSuccessNotice( __( 'SSH access has been successfully enabled for this site.' ), {
						type: 'snackbar',
					} );
				}
			},
		} );
	};

	const handleAttachSshKey = () => {
		attachSshKeyMutation.mutate( selectedSshKey );
	};

	const handleDetachSshKey = ( siteSshKey: SiteSshKey ) => {
		detachSshKeyMutation.mutate( siteSshKey );
	};

	const SshKeysControl = < Item, >( { field }: DataFormControlProps< Item > ) => (
		<BaseControl label={ field.label }>
			<Stack direction="column" gap="sm">
				{ siteSshKeys?.map( ( siteSshKey: SiteSshKey ) => (
					<SshKeyCard
						key={ `${ siteSshKey.user_login }-${ siteSshKey.name }` }
						siteSshKey={ siteSshKey }
						title={ getSiteSshKeyTitle( siteSshKey, user.username ) }
						userLocale={ userLocale }
						isBusy={ detachSshKeyMutation.isPending }
						onDetach={ handleDetachSshKey }
					/>
				) ) }
			</Stack>
		</BaseControl>
	);

	const fields: Field< SshCardFormData >[] = [
		{
			id: 'connection_command',
			label: __( 'Connection command' ),
			Edit: ( { field, data } ) => {
				return (
					<ClipboardInputControl
						label={ field.label }
						value={ field.getValue( { item: data } ) }
						readOnly
						onCopy={ handleCopy }
					/>
				);
			},
		},
		{
			id: 'ssh_key',
			label: __( 'SSH keys' ),
			Edit: ( { data, field, onChange, hideLabelFromVision } ) => {
				const hasSiteSshKeys = siteSshKeys && siteSshKeys.length > 0;
				const sshKeysControl = (
					<SshKeysControl
						data={ data }
						field={ field }
						onChange={ onChange }
						hideLabelFromVision={ hideLabelFromVision }
					/>
				);

				const selectControl = (
					<SelectControl
						label={ hasSiteSshKeys ? __( 'Attach another SSH key' ) : __( 'SSH key' ) }
						value={ field.getValue( { item: data } ) ?? '' }
						help={ field.description }
						options={ field.elements }
						disabled={ ! hasUserSshKeys }
						onChange={ ( newValue: any ) =>
							onChange( {
								[ field.id ]: newValue,
							} )
						}
						hideLabelFromVision={ hideLabelFromVision }
					/>
				);

				if ( ! hasSiteSshKeys ) {
					return selectControl;
				}

				return (
					<Stack direction="column" gap="lg">
						{ sshKeysControl }
						{ showAttachSshKey && selectControl }
					</Stack>
				);
			},
			elements: hasUserSshKeys
				? unattachedUserSshKeys.map( ( userSshKey: UserSshKey ) => ( {
						label: getSshKeyLabel( userSshKey ),
						value: userSshKey.name,
					} ) )
				: [
						{
							label: __( 'No SSH keys available' ),
							value: '',
						},
					],
		},
	];

	const form = {
		layout: { type: 'regular' as const },
		fields: [ 'connection_command', 'ssh_key' ],
	};

	if ( isWpError( userSshKeysError ) && userSshKeysError.code === 'reauthorization_required' ) {
		window.location.href = reauthRequiredLink();
		return null;
	}

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={ __( 'SSH' ) }
						description={ createInterpolateElement(
							__(
								'SSH lets you access your site’s backend via a terminal, so you can manage files and use <wpCliLink>WP-CLI</wpCliLink> for quick changes and troubleshooting. <learnMoreLink/>'
							),
							{
								wpCliLink: <Link openInNewTab href="https://wp-cli.org/" children={ null } />,
								learnMoreLink: <InlineSupportLink supportContext="hosting-connect-to-ssh" />,
							}
						) }
						level={ 3 }
					/>
					<ToggleControl
						label={ __( 'Enable SSH access for this site' ) }
						checked={ sshEnabled }
						disabled={ toggleSshAccessMutation.isPending || isLoadingUserSshKeys }
						onChange={ handleToggleSshAccess }
					/>
					{ showSshSettings && (
						<DataForm< SshCardFormData >
							data={ {
								connection_command: `ssh ${ sftpUsers[ 0 ]?.username }@ssh.wp.com`,
								ssh_key: selectedSshKey,
							} }
							fields={ fields }
							form={ form }
							onChange={ ( edits: Partial< SshCardFormData > ) => {
								if ( edits.ssh_key !== undefined ) {
									setSshKey( edits.ssh_key );
								}
							} }
						/>
					) }
					{ showSshSettings && ( showAttachSshKey || showAddSshKey ) && (
						<ButtonStack justify="flex-start">
							{ showAttachSshKey && (
								<Button
									variant="primary"
									isBusy={ attachSshKeyMutation.isPending }
									disabled={ ! hasUserSshKeys || attachSshKeyMutation.isPending }
									onClick={ handleAttachSshKey }
								>
									{ __( 'Attach SSH key to site' ) }
								</Button>
							) }
							{ showAddSshKey && <AddSshKeyButton /> }
						</ButtonStack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
