import {
	domainQuery,
	domainForwardingQuery,
	domainForwardingSaveMutation,
} from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { __, sprintf } from '@wordpress/i18n';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import DomainForwardingForm from '../../../../../../domains/forwarding/components/domain-forwarding-form';
import { DomainForwardingNotice } from '../../../../../../domains/forwarding/components/domain-forwarding-notice';
import { formDataToSubmitData } from '../../../../../../domains/forwarding/utils';
import { domainRoute } from '../../route';
import { domainForwardingRoute } from '../route';
import type { FormData } from '../../../../../../domains/forwarding/components/domain-forwarding-form';
import type { DomainForwardingSaveData } from '@automattic/api-core';

export default function DomainForwardingAddScreen() {
	const router = useRouter();
	const { domainName } = domainRoute.useParams();
	const saveMutation = useMutation(
		withSnackbar( domainForwardingSaveMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Domain forwarding rule for %s saved.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const { data: domainData } = useSuspenseQuery( domainQuery( domainName ) );
	const { data: forwardingData } = useSuspenseQuery( domainForwardingQuery( domainName ) );
	const forceSubdomainsOnly = domainData?.primary_domain && ! domainData?.is_domain_only_site;
	// Only one root domain forward can exist at a time.
	const hasRootForwarding = forwardingData.some( ( forwarding ) => ! forwarding.subdomain );

	const handleSubmit = ( formData: FormData ) => {
		const submitData: DomainForwardingSaveData = formDataToSubmitData( formData );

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
					description={ __( 'Set up domain forwarding to redirect visitors to another URL.' ) }
				/>
			}
		>
			<DomainForwardingNotice domainName={ domainName } domainData={ domainData } />
			<DomainForwardingForm
				domainName={ domainName }
				onSubmit={ handleSubmit }
				isSubmitting={ saveMutation.isPending }
				submitButtonText={ __( 'Add forwarding' ) }
				forceSubdomain={ forceSubdomainsOnly }
				defaultSourceType={ hasRootForwarding ? '' : 'root' }
			/>
		</PageLayout>
	);
}
