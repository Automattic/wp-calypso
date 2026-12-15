import {
	domainQuery,
	domainConnectionSetupInfoQuery,
	startDomainInboundTransferMutation,
	purchaseQuery,
	siteByIdQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useSuspenseQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { __experimentalText as Text, Button, TextControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { useState } from 'react';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../../components/button-stack';
import { Card, CardBody, CardDivider } from '../../../../../components/card';
import InlineSupportLink from '../../../../../components/inline-support-link';
import Notice from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLink from '../../../../../components/router-link';
import DomainRegistrarBanner from '../../../../../domains/connection-setup/components/domain-registrar-banner';
import LegacyDomainTransferSetup from '../../../../../domains/connection-setup/components/legacy-domain-transfer-setup';
import SetupStep from '../../../../../domains/connection-setup/components/setup-step';
import { shouldShowRemoveAction } from '../../../../../domains/overview/utils/domain-actions';
import { purchaseSettingsRoute } from '../../../me/billing/purchases/purchase/route';
import { siteDomainsRoute } from '../../../sites/site/domains/route';
import { domainTransferSetupRoute } from './route';

export default function DomainTransferSetupScreen() {
	const { domainName } = domainTransferSetupRoute.useParams();
	const { step } = domainTransferSetupRoute.useSearch();

	if ( ! config.isEnabled( 'domain-transfer-redesign' ) ) {
		return <LegacyDomainTransferSetup domainName={ domainName } initialStepName={ step } />;
	}

	return <DomainTransferSetup domainName={ domainName } />;
}

function DomainTransferSetup( { domainName }: { domainName: string } ) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );
	const { data: domainConnectionSetupInfo } = useSuspenseQuery(
		domainConnectionSetupInfoQuery( domainName, domain.blog_id )
	);
	const { data: purchase } = useQuery( {
		...purchaseQuery( parseInt( domain.subscription_id ?? '0', 10 ) ),
		enabled: !! domain.subscription_id,
	} );
	const { data: site } = useQuery( siteByIdQuery( domain.blog_id ) );

	const registrar = domainConnectionSetupInfo?.registrar || null;
	const registrar_url = domainConnectionSetupInfo?.registrar_url || null;
	const isReseller = !! domainConnectionSetupInfo?.reseller;

	const [ firstStepCompleted, setFirstStepCompleted ] = useState( false );
	const [ stepsExpanded, setStepsExpanded ] = useState< boolean[] >( [ true, false ] );
	const [ authorizationCode, setAuthorizationCode ] = useState( '' );
	const [ error, setError ] = useState< string | null >( null );

	const { mutate: startTransfer, isPending } = useMutation(
		withSnackbar( startDomainInboundTransferMutation( domainName, domain.blog_id ), {
			success: sprintf(
				// translators: %s is a domain name
				__( 'Domain transfer for %s has started successfully.' ),
				domainName
			),
		} )
	);

	const buttonIsDisabled = isPending || ! firstStepCompleted || authorizationCode.length === 0;

	const steps = [
		{
			title: sprintf(
				// translators: %s is a domain name
				__( '1. Unlock %s' ),
				domainName
			),
			label: sprintf(
				// translators: %s is a domain name
				__( 'I have unlocked %s' ),
				domainName
			),
			content: (
				<Text>
					{ createInterpolateElement(
						// translators: <registrar/> is the domain's registrar, <domain/> is the domain name
						__(
							'Log in to <registrar/>, open the management page for <domain/>, and switch off the domain lock. Need help? <link>Follow our guide</link>'
						),

						{
							registrar:
								! isReseller && registrar_url ? (
									<Link openInNewTab href={ registrar_url }>
										{ ' ' }
										{ registrar }{ ' ' }
									</Link>
								) : (
									<>{ registrar || __( 'your domain name provider' ) }</>
								),
							domain: <>{ domainName }</>,
							link: <InlineSupportLink supportContext="transfer-domain-registrar-login" />,
						}
					) }
				</Text>
			),
		},
		{
			title: __( '2. Enter authorization code' ),
			content: (
				<Stack direction="column" gap="xl">
					<Text>
						{ sprintf(
							// translators: %s is a domain name
							'Once %s is unlocked, enter your unique authorization code below. It may also be called a transfer key, auth code, or EPP.',
							domainName
						) }
					</Text>

					<div style={ { width: '50%' } }>
						<TextControl
							label={ __( 'Authorization code' ) }
							value={ authorizationCode }
							onChange={ ( value ) => {
								setAuthorizationCode( value || '' );
								setError( null );
							} }
							type="password"
							autoComplete="off"
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</div>
					{ error && <Notice variant="error">{ error }</Notice> }
				</Stack>
			),
		},
	];

	// Only the first step has a checkbox
	const handleCheckboxChange = ( checked: boolean ) => {
		setFirstStepCompleted( checked );
		if ( checked ) {
			const newStepsExpanded = [ false, true ];
			setStepsExpanded( newStepsExpanded );
		}
	};

	const handleStepToggle = ( index: number, expanded: boolean ) => {
		setStepsExpanded( ( prev ) => {
			const newState = [ ...prev ];
			newState[ index ] = expanded;
			return newState;
		} );
	};

	const handleStartTransferClick = () => {
		setError( null );
		startTransfer( authorizationCode, {
			onSuccess: () => {
				queryClient.invalidateQueries( domainQuery( domainName ) );
				if ( site?.slug ) {
					navigate( {
						to: siteDomainsRoute.fullPath,
						params: {
							siteSlug: site.slug,
						},
					} );
				}
			},
			onError: ( err ) => {
				const errorMessage =
					err instanceof Error
						? err.message
						: __( 'An unexpected error occurred. Please try again.' );
				setError( errorMessage );
			},
		} );
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Transfer your domain name' ) }
					description={ __( 'Start your transfer in minutes. We’ll guide you through each step.' ) }
				/>
			}
		>
			<DomainRegistrarBanner
				domainName={ domainName }
				registrar={ registrar }
				registrar_url={ registrar_url }
				isReseller={ isReseller }
			/>
			<Stack direction="column" gap="xl">
				<Card>
					<CardBody>
						<Stack direction="column" gap="xl">
							<Text size="medium" weight={ 500 }>
								{ sprintf(
									// translators: %s is a domain name
									__( 'Transferring %s' ),
									domainName
								) }
							</Text>
							<Text>
								{ createInterpolateElement(
									__(
										// translators: <registrar/> is the domain's registrar
										'Domain name transfers typically take 5–7 days. If you want to use it quicker, <link>connect your domain name</link> first, then initiate the transfer from <registrar/> later.'
									),
									{
										link: <InlineSupportLink supportContext="map-domain-setup-instructions" />,
										registrar: <>{ registrar || __( 'your domain name provider' ) }</>,
									}
								) }
							</Text>
						</Stack>

						<Stack direction="column" gap="xl">
							<div>
								<SetupStep
									expanded={ stepsExpanded[ 0 ] }
									completed={ firstStepCompleted }
									onCheckboxChange={ ( checked ) => handleCheckboxChange( checked ) }
									onToggle={ ( expanded ) => handleStepToggle( 0, expanded ) }
									title={ steps[ 0 ].title }
									label={ steps[ 0 ].label }
								>
									{ steps[ 0 ].content }
								</SetupStep>
								<CardDivider />
								<SetupStep
									expanded={ stepsExpanded[ 1 ] }
									completed={ authorizationCode.length > 0 }
									onCheckboxChange={ () => {} } // This step doesn't have a checkbox
									onToggle={ ( expanded ) => handleStepToggle( 1, expanded ) }
									title={ steps[ 1 ].title }
								>
									{ steps[ 1 ].content }
								</SetupStep>
							</div>

							<ButtonStack justify="flex-start">
								<Button
									variant="primary"
									onClick={ handleStartTransferClick }
									isBusy={ isPending }
									disabled={ buttonIsDisabled }
								>
									{ __( 'Transfer domain' ) }
								</Button>
							</ButtonStack>

							<Text size="medium" weight={ 500 }>
								{ __( 'Need help?' ) }
							</Text>
							<Stack direction="column" gap="sm">
								<InlineSupportLink supportContext="transfer-domain-name-to-wordpress-com">
									{ __( 'Domain name transfer guide' ) }
								</InlineSupportLink>
								<InlineSupportLink supportContext="general-support-options">
									{ __( 'Contact support' ) }
								</InlineSupportLink>
								{ purchase && shouldShowRemoveAction( domain, purchase ) && (
									<RouterLink
										to={ purchaseSettingsRoute.fullPath }
										params={ { purchaseId: purchase.ID } }
									>
										{ __( 'Cancel transfer' ) }
									</RouterLink>
								) }
							</Stack>
						</Stack>
					</CardBody>
				</Card>
			</Stack>
		</PageLayout>
	);
}
