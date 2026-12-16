import {
	domainQuery,
	domainForwardingQuery,
	domainForwardingSaveMutation,
} from '@automattic/api-queries';
import { useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { notFound, useRouter } from '@tanstack/react-router';
import { __, sprintf } from '@wordpress/i18n';
import { useMemo } from 'react';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../../../app/snackbars/with-snackbar';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import DomainForwardingForm from '../../../../../../../domains/forwarding/components/domain-forwarding-form';
import { DomainForwardingNotice } from '../../../../../../../domains/forwarding/components/domain-forwarding-notice';
import { formDataToSubmitData } from '../../../../../../../domains/forwarding/utils';
import { domainForwardingRoute } from '../../route';
import { domainForwardingEditRoute } from './route';
import type { FormData } from '../../../../../../../domains/forwarding/components/domain-forwarding-form';
import type { DomainForwardingSaveData } from '@automattic/api-core';

export default function DomainForwardingEditScreen() {
	const router = useRouter();
	const { domainName, forwardingId } = domainForwardingEditRoute.useParams();
	const { data: forwardingData } = useSuspenseQuery( domainForwardingQuery( domainName ) );
	const saveMutation = useMutation(
		withSnackbar( domainForwardingSaveMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Domain forwarding rule for %s saved.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const { data: domainData } = useSuspenseQuery( domainQuery( domainName ) );
	const forceSubdomainsOnly = domainData?.primary_domain && ! domainData?.is_domain_only_site;

	// Find existing forwarding
	const existingForwarding = useMemo( () => {
		if ( ! forwardingData || ! forwardingId ) {
			throw notFound();
		}
		const existingForwarding = forwardingData.find(
			( f ) => f.domain_redirect_id === parseInt( forwardingId, 10 )
		);
		if ( ! existingForwarding ) {
			throw notFound();
		}
		return existingForwarding;
	}, [ forwardingData, forwardingId ] );

	const handleSubmit = ( formData: FormData ) => {
		if ( ! existingForwarding ) {
			return;
		}

		const submitData: DomainForwardingSaveData = formDataToSubmitData(
			formData,
			existingForwarding
		);

		saveMutation.mutate( submitData, {
			onSuccess: () => {
				router.navigate( {
					to: domainForwardingRoute.fullPath,
					params: { domainName },
				} );
			},
		} );
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 3 } /> }
					description={ __( 'Update where your domain redirects visitors.' ) }
				/>
			}
		>
			<DomainForwardingNotice domainName={ domainName } domainData={ domainData } />
			<DomainForwardingForm
				domainName={ domainName }
				initialData={ existingForwarding }
				onSubmit={ handleSubmit }
				isSubmitting={ saveMutation.isPending }
				submitButtonText={ __( 'Update' ) }
				forceSubdomain={ forceSubdomainsOnly && !! existingForwarding.subdomain }
			/>
		</PageLayout>
	);
}
