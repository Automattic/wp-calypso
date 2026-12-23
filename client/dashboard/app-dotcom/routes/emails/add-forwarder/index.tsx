import { EmailProvider } from '@automattic/api-core';
import {
	addEmailForwarderMutation,
	domainDnsQuery,
	domainQuery,
	userMailboxesQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button, CheckboxControl, FormTokenField, Spinner } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataForm, useFormValidity } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import emailValidator from 'email-validator';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import Breadcrumbs from '../../../../app/breadcrumbs';
import { useAppContext } from '../../../../app/context';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import ComboboxControl from '../../../../components/combobox-control';
import Notice from '../../../../components/notice';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { Text } from '../../../../components/text';
import AddNewDomain from '../../../../emails/components/add-new-domain';
import { DnsRequirementsNotice } from '../../../../emails/forwarding/components/dns-requirements-notice';
import {
	DEFAULT_MAX_DOMAIN_FORWARDS,
	useDomainMaxForwards,
} from '../../../../emails/forwarding/hooks/use-domain-max-forwards';
import { wpcomLink } from '../../../../utils/link';
import { emailsRoute } from '../route';
import type { Field } from '@wordpress/dataviews';

const SUPPORT_CONTACT_URL = wpcomLink( '/support/contact' );

export interface FormData {
	localPart: string;
	domain: string;
	forwardingAddresses: string[];
}

export default function EmailsAddForwarderScreen() {
	const { basePath } = useAppContext();
	const { recordTracksEvent } = useAnalytics();
	const isNarrow = useViewportMatch( 'small', '<' );

	const { mutate: addEmailForwarder, isPending: isAddingEmailForwarder } = useMutation(
		withSnackbar( addEmailForwarderMutation(), {
			success: __( 'Email forwarder added.' ),
			error: ( resp, variables ) => {
				const actions = [ { label: __( 'Support' ), url: SUPPORT_CONTACT_URL } ];
				if ( resp ) {
					const message =
						typeof resp.message === 'object' ? resp.message.error_message : resp.message;
					return {
						message: sprintf(
							/* Translators: %(emailAddress)s is the email address the user was attempting to add a forwarder for, %(message)s is the error message returned by the API. */
							__(
								'Failed to add email forwarder for %(emailAddress)s with message "%(message)s". Please try again or contact support.'
							),
							{
								emailAddress: variables.mailbox,
								message,
							}
						),
						actions,
					};
				}
				return {
					message: sprintf(
						/* Translators: %(emailAddress)s is the email address the user was attempting to add a forwarder for. */
						__(
							'Failed to add email forwarder for %(emailAddress)s. Please try again or contact support.'
						),
						{
							emailAddress: variables.mailbox,
						}
					),
					actions,
				};
			},
		} )
	);
	const navigate = useNavigate();

	const { data: allEmailAccounts, isLoading: isLoadingEmailAccounts } =
		useQuery( userMailboxesQuery() );

	// The endpoint emits a forwarding account for every domain that can host forwarding, whether
	// or not any forwarders exist on it yet, so this covers the first-forwarder case too.
	const eligibleDomains = useMemo( () => {
		const forwardingAccounts = ( allEmailAccounts ?? [] ).filter(
			( account ) => account.account_type === EmailProvider.Forwarding
		);

		return forwardingAccounts.flatMap( ( account ) =>
			account.domains.map( ( { domain } ) => domain )
		);
	}, [ allEmailAccounts ] );

	const [ formData, setFormData ] = useState< FormData >( {
		localPart: '',
		domain: '',
		forwardingAddresses: [],
	} );
	const mailbox = `${ formData.localPart }@${ formData.domain }`;
	const [ untokenizedInput, setUntokenizedInput ] = useState< string >( '' );
	const [ rejectedAddress, setRejectedAddress ] = useState< string >( '' );
	const didPressStartWhileDisabled = useRef( false );
	const isUntokenizedInputValidEmail = emailValidator.validate( untokenizedInput );
	const hasInvalidUntokenizedInput = untokenizedInput !== '' && ! isUntokenizedInputValidEmail;
	const forwardingAddresses = formData.forwardingAddresses.concat(
		isUntokenizedInputValidEmail ? [ untokenizedInput ] : []
	);

	// Verifying an address on one domain verifies it for all of the user's domains.
	const verifiedAddresses = useMemo(
		() =>
			new Set(
				( allEmailAccounts ?? [] )
					.flatMap( ( account ) => account.emails )
					.filter( ( email ) => email.is_verified )
					.map( ( email ) => email.target?.toLowerCase() )
			),
		[ allEmailAccounts ]
	);
	const unverifiedAddresses = forwardingAddresses.filter(
		( address ) => ! verifiedAddresses.has( address.toLowerCase() )
	);

	const {
		isLoading: isLoadingDomainMaxForwards,
		forwards,
		maxForwards,
	} = useDomainMaxForwards( formData.domain );

	const { data: domainData } = useQuery( {
		...domainQuery( formData.domain ),
		enabled: !! formData.domain,
	} );

	const { data: dnsData } = useQuery( {
		...domainDnsQuery( formData.domain ),
		enabled: !! formData.domain,
	} );

	const hasMxRecords = ( dnsData?.records ?? [] ).some( ( record ) => record.type === 'MX' );
	const showMxWarning = !! domainData?.has_wpcom_nameservers && hasMxRecords;

	const [ mxWarningAcknowledged, setMxWarningAcknowledged ] = useState( false );

	useEffect( () => {
		setMxWarningAcknowledged( false );
	}, [ formData.domain ] );

	const fields: Field< FormData >[] = useMemo(
		() => [
			{
				id: 'localPart',
				label: __( 'Email address' ),
				type: 'text',
				isValid: { required: true },
			},
			{
				elements: eligibleDomains.map( ( domain ) => ( { label: domain, value: domain } ) ),
				id: 'domain',
				label: __( 'Domain' ),
				type: 'text',
				isValid: { required: true },
				Edit: ( { data, field, onChange } ) => (
					<ComboboxControl
						label={ field.label }
						value={ data.domain }
						options={ field.elements ?? [] }
						onChange={ ( domain ) => onChange( { domain } ) }
						placeholder={ __( 'Select a domain' ) }
					/>
				),
			},
		],
		[ eligibleDomains ]
	);

	const form = {
		layout: { type: 'regular' as const },
		fields: [
			{
				children: [ 'localPart', 'domain' ],
				id: 'email_address',
				layout: isNarrow ? undefined : { type: 'row' as const, alignment: 'start' as const },
			},
			'forwardingAddresses',
		],
	};

	const isBusy = isAddingEmailForwarder || isLoadingEmailAccounts || isLoadingDomainMaxForwards;
	const allFieldsSet = !! formData.localPart && !! formData.domain && !! forwardingAddresses.length;
	const isDomainMaxForwardsReached =
		( forwards?.length ?? 0 ) >= ( maxForwards ?? DEFAULT_MAX_DOMAIN_FORWARDS );
	const willDomainMaxForwardsBeReached =
		( forwards?.length ?? 0 ) + forwardingAddresses.length >
		( maxForwards ?? DEFAULT_MAX_DOMAIN_FORWARDS );

	const duplicateForwardAddresses = forwardingAddresses.filter( ( addr ) =>
		forwards?.some(
			( { email, forward_address } ) => email === mailbox && forward_address === addr
		)
	);

	const { isValid: isFormValid } = useFormValidity( formData, fields, form );
	const isValid =
		isFormValid &&
		! hasInvalidUntokenizedInput &&
		! isDomainMaxForwardsReached &&
		! willDomainMaxForwardsBeReached &&
		! duplicateForwardAddresses.length &&
		( ! showMxWarning || mxWarningAcknowledged );
	const canSubmit = ! isBusy && allFieldsSet && isValid && !! domainData;

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();

		if ( ! canSubmit ) {
			return;
		}

		const { localPart, domain, forwardingAddresses } = formData;

		recordTracksEvent( 'calypso_dashboard_emails_add_forwarder_save_click' );
		const redirectPath = `${ ( basePath || '' ).replace( /\/$/, '' ) }${ emailsRoute.to }`;
		const redirectUrl =
			typeof window !== 'undefined'
				? new URL( redirectPath, window.location.origin ).href
				: redirectPath;

		addEmailForwarder(
			{
				domain,
				mailbox: `${ localPart }@${ domain }`,
				destinations: forwardingAddresses.concat(
					isUntokenizedInputValidEmail ? [ untokenizedInput ] : []
				),
				redirectUrl,
			},
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_emails_add_forwarder_save_success' );
					navigate( {
						to: '/emails',
					} );
				},
				onError: () => {
					recordTracksEvent( 'calypso_dashboard_emails_add_forwarder_save_error' );
				},
			}
		);
	};

	const handleForwardToKeyDown = ( event: React.KeyboardEvent ) => {
		if ( ! ( event.target instanceof HTMLInputElement ) ) {
			return;
		}

		// FormTokenField lets Enter submit the form when its input is empty.
		if ( event.key === 'Enter' ) {
			event.preventDefault();
		}

		// Both keys ask FormTokenField to add the address, and it ignores an invalid one.
		if ( ( event.key === 'Enter' || event.key === ',' ) && hasInvalidUntokenizedInput ) {
			setRejectedAddress( untokenizedInput );
		}
	};

	// FormTokenField empties an invalid input on blur without calling onInputChange.
	const handleForwardToBlur = () => {
		if ( hasInvalidUntokenizedInput ) {
			setRejectedAddress( untokenizedInput );
			setUntokenizedInput( '' );
		}
	};

	const handleSavePointerDown = () => {
		didPressStartWhileDisabled.current = ! canSubmit;
	};

	// Pressing the disabled Save button blurs "Forward to", which can enable Save before the
	// press ends. Ignore that click, so that the form doesn't save without the rejected address.
	// Keyboard clicks have no pointerdown and a detail of 0.
	const handleSaveClick = ( event: React.MouseEvent ) => {
		const shouldIgnoreClick = event.detail > 0 && didPressStartWhileDisabled.current;
		didPressStartWhileDisabled.current = false;

		if ( shouldIgnoreClick ) {
			event.preventDefault();
		}
	};

	if ( isLoadingEmailAccounts ) {
		return (
			<PageLayout header={ <PageHeader prefix={ <Breadcrumbs length={ 2 } /> } /> } size="small">
				<Spinner
					style={ {
						alignSelf: 'center',
						width: 24,
						height: 24,
						padding: '44px 4px 4px',
						margin: 0,
					} }
				/>
			</PageLayout>
		);
	}

	return (
		<PageLayout
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					description={ __( 'Set where your emails should be forwarded.' ) }
				/>
			}
			size="small"
		>
			{ formData.domain && domainData && (
				<DnsRequirementsNotice domainName={ formData.domain } domainData={ domainData } />
			) }
			{ eligibleDomains.length === 0 ? (
				<>
					<Text size={ 16 }>
						{ __( 'You do not have any domains eligible for email forwarding.' ) }
					</Text>
					<AddNewDomain origin="add-forwarder" />
				</>
			) : (
				<Card>
					<CardBody>
						<form onSubmit={ handleSubmit }>
							<Stack direction="column" gap="xl">
								<DataForm
									data={ formData }
									fields={ fields }
									form={ form }
									onChange={ ( edits: Partial< FormData > ) => {
										setFormData( ( data ) => ( { ...data, ...edits } ) );
									} }
								/>

								<div
									role="presentation"
									onKeyDown={ handleForwardToKeyDown }
									onBlur={ handleForwardToBlur }
								>
									<FormTokenField
										__next40pxDefaultSize
										__nextHasNoMarginBottom
										label={ __( 'Forward to' ) }
										__experimentalValidateInput={ ( token ) =>
											emailValidator.validate( token.trim() )
										}
										onInputChange={ ( val ) => {
											// FormTokenField ignores surrounding spaces, as in "a@example.com, b@example.com".
											setUntokenizedInput( val.trim() );
											setRejectedAddress( '' );
										} }
										value={ formData.forwardingAddresses }
										onChange={ ( newTokens ) => {
											// Clear the untokenized input if a new token was added (the value added is what was in the untokenized input)
											// A token is removed by clicking on Token component's X, so in that case we keep the untokenized input as-is
											const shouldClearUntokenizedInput =
												newTokens.length > formData.forwardingAddresses.length;

											if ( shouldClearUntokenizedInput ) {
												setUntokenizedInput( '' );
											}

											setFormData( ( data ) => ( {
												...data,
												forwardingAddresses: newTokens as string[],
											} ) );
										} }
									/>
								</div>

								{ rejectedAddress && (
									<Text intent="error" role="alert">
										{ sprintf(
											/* translators: %s is the text the user entered as a forwarding address. */
											__( '“%s” isn’t a valid email address.' ),
											rejectedAddress
										) }
									</Text>
								) }

								{ unverifiedAddresses.length > 0 && (
									<Notice>
										{ sprintf(
											/* Translators: %(emailAddresses)s is the comma-separated list of email addresses the user is attempting to add forwarders for. */
											_n(
												'You haven’t verified %(emailAddresses)s yet. After you save, look for a verification email to confirm that you have access to it.',
												'You haven’t verified %(emailAddresses)s yet. After you save, look for a verification email to confirm that you have access to them.',
												unverifiedAddresses.length
											),
											{
												emailAddresses: unverifiedAddresses.join( ', ' ),
											}
										) }
									</Notice>
								) }

								{ isDomainMaxForwardsReached && (
									<Notice variant="warning">
										{ sprintf(
											// translators: %(maxForwards)d is the maximum number of email forwards allowed for a domain.
											__(
												"You can't add another email forwarder for this domain because you've reached the maximum number %(maxForwards)d of Email Forwards allowed on it. Please delete an existing forwarder in order to add a new one."
											),
											{
												maxForwards: maxForwards ?? DEFAULT_MAX_DOMAIN_FORWARDS,
											}
										) }
									</Notice>
								) }

								{ ! isDomainMaxForwardsReached && willDomainMaxForwardsBeReached && (
									<Notice variant="warning">
										{ sprintf(
											// translators: %(forwardingAddressesCount)d is the number of new email forwards the user is attempting to add, %(maxForwards)d is the maximum number of email forwards allowed for a domain, %(existingForwardersCount)d is the number of existing email forwards already set up for the domain.
											__(
												'You are adding too many new email forwarders for this domain (%(forwardingAddressesCount)d); the maximum number is %(maxForwards)d and there are already %(existingForwardersCount)d before this change. Please edit your changes or delete any of the existing forwarders.'
											),
											{
												forwardingAddressesCount: forwardingAddresses.length,
												maxForwards: maxForwards ?? DEFAULT_MAX_DOMAIN_FORWARDS,
												existingForwardersCount: forwards?.length ?? 0,
											}
										) }
									</Notice>
								) }

								{ !! duplicateForwardAddresses.length && (
									<Notice variant="error">
										{ createInterpolateElement(
											sprintf(
												// translators: %(mailbox)s is the email address the user is attempting to add a forwarder for, %(forwardingAddress)s is the duplicate forwarding email address.
												_n(
													'There is already a forwarding set from <code>%(mailbox)s</code> to <code>%(forwardingAddress)s</code>. Please remove the duplicate and try again.',
													'There are already forwardings set from <code>%(mailbox)s</code> to <code>%(forwardingAddress)s</code>. Please remove the duplicates and try again.',
													duplicateForwardAddresses.length
												),
												{
													mailbox,
													forwardingAddress: duplicateForwardAddresses.join( ', ' ),
												}
											),
											{ code: <code /> }
										) }
									</Notice>
								) }

								{ showMxWarning && (
									<Notice variant="warning">
										<Stack direction="column" gap="md">
											<span>
												{ __(
													'Enabling email forwarding will replace your current MX records. If you are using an email service like Google Workspace or Microsoft 365, this will disable that email service.'
												) }
											</span>
											<CheckboxControl
												__nextHasNoMarginBottom
												checked={ mxWarningAcknowledged }
												onChange={ setMxWarningAcknowledged }
												label={ __(
													'I understand that adding email forwarding will replace my existing email configuration'
												) }
											/>
										</Stack>
									</Notice>
								) }

								{ ! allFieldsSet && (
									<Text variant="muted">
										{ __(
											'Enter an email address, select a domain, and add at least one forwarding address to continue.'
										) }
									</Text>
								) }

								<ButtonStack justify="flex-start">
									<Button
										variant="primary"
										type="submit"
										isBusy={ isBusy }
										disabled={ ! canSubmit }
										onPointerDown={ handleSavePointerDown }
										onClick={ handleSaveClick }
									>
										{ __( 'Save' ) }
									</Button>
								</ButtonStack>
							</Stack>
						</form>
					</CardBody>
				</Card>
			) }
		</PageLayout>
	);
}
