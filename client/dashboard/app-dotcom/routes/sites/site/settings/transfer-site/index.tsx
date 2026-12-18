import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import React, { useState } from 'react';
import { useAuth } from '../../../../../../app/auth';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { useConsumeSearchParams } from '../../../../../../app/hooks/use-consume-search-params';
import { Card, CardBody } from '../../../../../../components/card';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import {
	ConfirmNewOwnerForm,
	ConfirmNewOwnerFormData,
} from '../../../../../../sites/site-transfer/components/confirm-new-owner-form';
import { EmailConfirmation } from '../../../../../../sites/site-transfer/components/email-confirmation';
import { InvitationEmailSent } from '../../../../../../sites/site-transfer/components/invitation-email-sent';
import { StartSiteTransferForm } from '../../../../../../sites/site-transfer/components/start-site-transfer-form';
import type { SiteOwnerTransferContext } from '@automattic/api-core';

const MIN_STEP = 0;

const MAX_STEP = 2;

const SettingsTransferSitePageLayout = ( { children }: { children: React.ReactNode } ) => {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Transfer site' ) }
					description={ createInterpolateElement(
						__(
							'Transfer this site to a new or existing site member with just a few clicks. <learnMoreLink />'
						),
						{
							learnMoreLink: <InlineSupportLink supportContext="site-transfer" />,
						}
					) }
				/>
			}
		>
			{ children }
		</PageLayout>
	);
};

interface SiteSettingsTransferSiteScreenProps {
	siteSlug: string;
	context?: SiteOwnerTransferContext;
}

export default function SiteSettingsTransferSiteScreen(
	props: SiteSettingsTransferSiteScreenProps
) {
	// The route stays mounted when the site changes, so start over for each site.
	return <TransferSite key={ props.siteSlug } { ...props } />;
}

// TODO: Use Stepper component when the design is ready.
function TransferSite( { siteSlug, context }: SiteSettingsTransferSiteScreenProps ) {
	const { user } = useAuth();
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const [ newOwnerEmail, setNewOwnerEmail ] = useState( '' );
	const [ currentStep, setCurrentStep ] = useState( 0 );
	// Reloading with the hash would send the invitation again, even after the owner revoked it.
	const { 'site-transfer-confirm': confirmationHash } = useConsumeSearchParams( [
		'site-transfer-confirm',
	] );

	const handleBack = () => setCurrentStep( ( step ) => Math.max( step - 1, MIN_STEP ) );

	const handleForward = () => setCurrentStep( ( step ) => Math.min( step + 1, MAX_STEP ) );

	const handleConfirmNewOwner = ( data: ConfirmNewOwnerFormData ) => {
		setNewOwnerEmail( data.email );
		handleForward();
	};

	const handleStartSiteTransfer = () => {
		handleForward();
	};

	if ( confirmationHash ) {
		return (
			<SettingsTransferSitePageLayout>
				<InvitationEmailSent site={ site } confirmationHash={ confirmationHash } />
			</SettingsTransferSitePageLayout>
		);
	}

	return (
		<SettingsTransferSitePageLayout>
			<Card>
				<CardBody>
					{ currentStep === 0 && (
						<ConfirmNewOwnerForm
							site={ site }
							newOwnerEmail={ newOwnerEmail }
							onSubmit={ handleConfirmNewOwner }
						/>
					) }
					{ currentStep === 1 && (
						<StartSiteTransferForm
							newOwnerEmail={ newOwnerEmail }
							site={ site }
							context={ context }
							onSubmit={ handleStartSiteTransfer }
							onBack={ handleBack }
						/>
					) }
					{ currentStep === 2 && <EmailConfirmation userEmail={ user.email } /> }
				</CardBody>
			</Card>
		</SettingsTransferSitePageLayout>
	);
}
