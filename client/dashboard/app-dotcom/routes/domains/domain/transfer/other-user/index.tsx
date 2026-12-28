import { DomainSubtype, type WpcomSiteUser } from '@automattic/api-core';
import {
	domainQuery,
	domainTransferToUserMutation,
	siteUsersWpcomQuery,
} from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Button, Modal } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import { useAuth } from '../../../../../../app/auth';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../../../components/button-stack';
import { Card, CardBody } from '../../../../../../components/card';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import Notice from '../../../../../../components/notice';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import { SectionHeader } from '../../../../../../components/section-header';
import { Text } from '../../../../../../components/text';
import { wpcomLink } from '../../../../../../utils/link';
import { domainsIndexRoute } from '../../../route';
import { domainRoute } from '../../route';
import type { Field } from '@wordpress/dataviews';

export type TransferFormData = {
	user: string;
};

const getWpcomUserId = ( user: WpcomSiteUser ) => user.linked_user_ID ?? user.ID;

const getUserDisplayName = ( user: WpcomSiteUser ) => {
	const { name, nice_name, email } = user;

	return name || nice_name || email;
};

const createFields = ( users: WpcomSiteUser[] ): Field< TransferFormData >[] => [
	{
		id: 'user',
		label: __( 'New owner' ),
		elements:
			users.length > 0
				? [
						{ value: '', label: __( 'Choose an administrator on this site' ) },
						...users.map( ( user ) => ( {
							value: getWpcomUserId( user ),
							label: getUserDisplayName( user ),
						} ) ),
					]
				: [ { value: '', label: '--' + __( 'Site has no other administrators' ) + '--' } ],
		isValid: {
			required: true,
		},
	},
];

const form = {
	layout: { type: 'regular' as const },
	fields: [ 'user' ],
};

export default function DomainTransferToOtherUserScreen() {
	const { domainName } = domainRoute.useParams();
	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );
	const { data: users } = useSuspenseQuery(
		siteUsersWpcomQuery( domain.blog_id, 'administrator' )
	);
	const { user: currentUser } = useAuth();
	const [ formData, setFormData ] = useState( {
		user: '',
	} );
	const router = useRouter();
	const [ isDialogOpen, setIsDialogOpen ] = useState( false );

	const availableUsers = useMemo( () => {
		return users.filter( ( user: WpcomSiteUser ) => {
			return getWpcomUserId( user ) !== currentUser.ID;
		} );
	}, [ users, currentUser.ID ] );
	const fields = useMemo( () => {
		return createFields( availableUsers );
	}, [ availableUsers ] );
	const selectedUser = useMemo( () => {
		if ( ! formData.user ) {
			return undefined;
		}
		return availableUsers.find(
			( user ) => getWpcomUserId( user ) === parseInt( formData.user, 10 )
		);
	}, [ availableUsers, formData.user ] );
	const { mutate: domainTransferToOtherUser, isPending: isDomainTransferringToOtherUser } =
		useMutation(
			withSnackbar( domainTransferToUserMutation( domainName, domain.blog_id ), {
				success: sprintf(
					/* Translators: %(selectedDomainName)s is the domain name, %(selectedUserDisplay)s is the selected user display */
					__( '%(selectedDomainName)s has been transferred to %(selectedUserDisplay)s' ),
					{
						selectedDomainName: domainName,
						selectedUserDisplay: selectedUser ? getUserDisplayName( selectedUser ) : '',
					}
				),
				error: sprintf(
					/* Translators: %(selectedDomainName)s is the domain name */
					__( 'Failed to transfer %(selectedDomainName)s, please try again or contact support.' ),
					{ selectedDomainName: domainName }
				),
			} )
		);

	const isMapping = domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION;

	const handleSubmit = ( event: React.FormEvent ) => {
		event.preventDefault();
		setIsDialogOpen( true );
	};

	const onConfirm = () => {
		domainTransferToOtherUser( formData.user, {
			onSuccess: () => {
				setIsDialogOpen( false );
				router.navigate( { to: domainsIndexRoute.fullPath, params: { domainName } } );
			},
			onError: () => {
				setIsDialogOpen( false );
			},
		} );
	};

	const renderTransferNotice = () => {
		return (
			<Notice variant="info">
				{ createInterpolateElement(
					__(
						'By clicking Transfer domain, you agree to the <domainRegistrationAgreement>Domain Registration Agreement</domainRegistrationAgreement> and confirm that the Transferee has agreed in writing to be bound by the same agreement. You authorize the respective registrar to act as your <designatedAgent>Designated Agent</designatedAgent>.'
					),
					{
						domainRegistrationAgreement: (
							<Link
								openInNewTab
								href="https://wordpress.com/automattic-domain-name-registration-agreement/"
								children={ null }
							/>
						),
						designatedAgent: <InlineSupportLink supportContext="domain-designated-agent" />,
					}
				) }
			</Notice>
		);
	};

	const renderTransferRegistrationMessage = () => {
		return (
			<Stack direction="column" gap="lg">
				<Text render={ <p /> }>
					{ createInterpolateElement(
						/* Translators: <domain/> is the domain name */
						__(
							'Transferring a domain to another user will give all the rights of the domain to that user. Please choose an administrator to transfer <domain/> to.'
						),
						{ domain: <strong>{ domainName }</strong> }
					) }
				</Text>
				<Text render={ <p /> }>
					{ createInterpolateElement(
						__(
							'You can transfer this domain to any administrator on this site. If the user you want to transfer is not currently an administrator, please <link>add them to the site first</link>.'
						),
						{
							link: <Link href={ wpcomLink( `/people/new/${ domain.site_slug }` ) } />,
						}
					) }
				</Text>
			</Stack>
		);
	};

	const renderTransferConnectionMessage = () => {
		return (
			<Stack direction="column" gap="lg">
				<Text render={ <p /> }>
					{ createInterpolateElement(
						/* Translators: domain is the domain name */
						__( 'Please choose an administrator to transfer domain connection of <domain/> to.' ),
						{ domain: <strong>{ domainName }</strong> }
					) }
				</Text>
				<Text render={ <p /> }>
					{ createInterpolateElement(
						__(
							'You can transfer this domain connection to any administrator on this site. If the user you want to transfer is not currently an administrator, please <link>add them to the site first</link>.'
						),
						{
							link: <Link href={ wpcomLink( `/people/new/${ domain.site_slug }` ) } />,
						}
					) }
				</Text>
			</Stack>
		);
	};

	const renderConfirmationDialog = () => {
		return (
			<Modal title={ __( 'Confirm transfer' ) } onRequestClose={ () => setIsDialogOpen( false ) }>
				<Stack direction="column" gap="xl">
					<Text>
						{ createInterpolateElement(
							isMapping
								? __(
										'Do you want to transfer the domain connection of <domainName/> to <selectedUserDisplay/>?'
									)
								: __(
										'Do you want to transfer the ownership of <domainName/> to <selectedUserDisplay/>?'
									),
							{
								domainName: <strong>{ domainName }</strong>,
								selectedUserDisplay: (
									<strong>{ selectedUser ? getUserDisplayName( selectedUser ) : '' }</strong>
								),
							}
						) }
					</Text>
					<ButtonStack justify="flex-end">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ () => setIsDialogOpen( false ) }
							disabled={ isDomainTransferringToOtherUser }
						>
							{ __( 'Cancel' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							isDestructive
							isBusy={ isDomainTransferringToOtherUser }
							onClick={ onConfirm }
							disabled={ isDomainTransferringToOtherUser }
						>
							{ __( 'Confirm transfer' ) }
						</Button>
					</ButtonStack>
				</Stack>
			</Modal>
		);
	};

	const renderTransferForm = () => {
		return (
			<Stack direction="column" gap="2xl">
				<form onSubmit={ handleSubmit }>
					<Stack direction="column" gap="lg">
						<DataForm< TransferFormData >
							data={ formData }
							fields={ fields }
							form={ form }
							onChange={ ( edits: Partial< TransferFormData > ) => {
								setFormData( ( data ) => ( { ...data, ...edits } ) );
							} }
						/>
						{ renderTransferNotice() }
						<Stack gap="sm" align="center" justify="flex-start">
							<Button
								__next40pxDefaultSize
								variant="primary"
								type="submit"
								disabled={ formData.user === '' }
							>
								{ isMapping ? __( 'Transfer domain connection' ) : __( 'Transfer domain' ) }
							</Button>
						</Stack>
					</Stack>
				</form>
			</Stack>
		);
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 3 } /> }
					title={ __( 'Transfer to another user' ) }
					description={ __( 'Transfer this domain to any administrator on this site.' ) }
				/>
			}
		>
			<Card>
				<CardBody>
					<Stack direction="column" gap="md">
						<SectionHeader title={ __( 'Confirm new owner' ) } />
						<Stack direction="column" gap="lg">
							{ isMapping
								? renderTransferConnectionMessage()
								: renderTransferRegistrationMessage() }
							{ renderTransferForm() }
						</Stack>
					</Stack>
				</CardBody>
			</Card>
			{ isDialogOpen && renderConfirmationDialog() }
		</PageLayout>
	);
}
