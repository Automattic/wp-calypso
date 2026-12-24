import { siteOwnerTransferMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import React, { useState } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Heading } from '../../../../components/heading';
import Notice from '../../../../components/notice';
import { SectionHeader } from '../../../../components/section-header';
import type { Site, SiteOwnerTransferContext } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

export type StartSiteTransferFormData = {
	accept_authorization: boolean;
	accept_transfer: boolean;
	accept_undone: boolean;
};

const fields: Field< StartSiteTransferFormData >[] = [
	{
		id: 'accept_authorization',
		label: __( 'I understand the changes that will be made once I authorize this transfer.' ),
		type: 'boolean' as const,
		Edit: 'checkbox',
	},
	{
		id: 'accept_transfer',
		label: __( 'I want to transfer the ownership of the site.' ),
		type: 'boolean' as const,
		Edit: 'checkbox',
	},
	{
		id: 'accept_undone',
		label: __( 'I understand that transferring a site cannot be undone.' ),
		type: 'boolean' as const,
		Edit: 'checkbox',
	},
];

const form = {
	layout: { type: 'regular' as const },
	fields: [ 'accept_authorization', 'accept_transfer', 'accept_undone' ],
};

const List = ( { title, children }: { title: string; children: React.ReactNode } ) => {
	return (
		<Stack direction="column" gap="sm">
			<Heading level={ 3 } variant="heading-md">
				{ title }
			</Heading>
			<ul style={ { paddingInlineStart: '20px', margin: 0 } }>{ children }</ul>
		</Stack>
	);
};

export function StartSiteTransferForm( {
	site,
	newOwnerEmail,
	context,
	onSubmit,
	onBack,
}: {
	site: Site;
	newOwnerEmail: string;
	context?: SiteOwnerTransferContext;
	onSubmit: () => void;
	onBack: () => void;
} ) {
	const [ formData, setFormData ] = useState( {
		accept_authorization: false,
		accept_transfer: false,
		accept_undone: false,
	} );

	const mutation = useMutation(
		withSnackbar( siteOwnerTransferMutation( site.ID ), { error: { source: 'server' } } )
	);

	const isSaveDisabled = Object.values( formData ).some( ( value ) => ! value );

	const renderSiteSlug = () => <strong>{ site.slug }</strong>;

	const renderNewOwnerEmail = () => <strong>{ newOwnerEmail }</strong>;

	const handleSubmit = ( event: React.FormEvent ) => {
		event.preventDefault();

		mutation.mutate(
			{ new_site_owner: newOwnerEmail, context },
			{
				onSuccess: () => {
					onSubmit();
				},
			}
		);
	};

	return (
		<form onSubmit={ handleSubmit }>
			<Stack direction="column" gap="lg">
				<SectionHeader title={ __( 'Start site transfer' ) } level={ 3 } />
				<Notice variant="warning">
					{ __( 'Please read the following carefully. Transferring a site cannot be undone.' ) }
				</Notice>
				<Stack direction="column" gap="xl">
					<List title={ __( 'Content and ownership' ) }>
						<li>
							{ createInterpolateElement(
								__(
									'You’ll be removed as owner of <siteSlug /> and <newOwnerEmail /> will be the new owner from now on.'
								),
								{
									siteSlug: renderSiteSlug(),
									newOwnerEmail: renderNewOwnerEmail(),
								}
							) }
						</li>
						<li>
							{ createInterpolateElement(
								__( 'You will keep your admin access unless <newOwnerEmail /> removes you.' ),
								{
									newOwnerEmail: renderNewOwnerEmail(),
								}
							) }
						</li>
						<li>
							{ createInterpolateElement(
								__( 'Your posts on <siteSlug /> will remain authored by your account.' ),
								{
									siteSlug: renderSiteSlug(),
								}
							) }
						</li>
						{ site.is_wpcom_atomic && ! site.is_wpcom_staging_site && (
							<li>
								{ createInterpolateElement(
									__(
										'If your site <siteSlug /> has a staging site, it will be transferred to <newOwnerEmail />.'
									),
									{
										siteSlug: renderSiteSlug(),
										newOwnerEmail: renderNewOwnerEmail(),
									}
								) }
							</li>
						) }
					</List>
					{ /* TODO: Check there is any active purchase on current user. */ }
					<List title={ __( 'Upgrades' ) }>
						<li>
							{ createInterpolateElement(
								__(
									'Your paid upgrades on <siteSlug /> will be transferred to <newOwnerEmail /> and will remain with the site.'
								),
								{
									siteSlug: renderSiteSlug(),
									newOwnerEmail: renderNewOwnerEmail(),
								}
							) }
						</li>
					</List>
					<List title={ __( 'Domains' ) }>
						<li>
							{ createInterpolateElement(
								__(
									'The domain name <siteSlug /> will be transferred to <newOwnerEmail /> and will remain working on the site.'
								),
								{
									siteSlug: renderSiteSlug(),
									newOwnerEmail: renderNewOwnerEmail(),
								}
							) }
						</li>
					</List>
				</Stack>
				<Heading level={ 3 } variant="heading-md">
					{ __( 'To transfer your site, review and accept the following statements:' ) }
				</Heading>
				<DataForm< StartSiteTransferFormData >
					data={ formData }
					fields={ fields }
					form={ form }
					onChange={ ( edits: Partial< StartSiteTransferFormData > ) => {
						setFormData( ( data ) => ( { ...data, ...edits } ) );
					} }
				/>
				<ButtonStack justify="flex-start">
					<Button
						variant="primary"
						type="submit"
						isBusy={ mutation.isPending }
						disabled={ isSaveDisabled }
					>
						{ __( 'Start transfer' ) }
					</Button>
					<Button variant="tertiary" onClick={ onBack } disabled={ mutation.isPending }>
						{ __( 'Back' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</form>
	);
}
