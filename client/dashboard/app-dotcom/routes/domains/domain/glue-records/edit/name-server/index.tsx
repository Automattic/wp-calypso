import { DomainGlueRecord } from '@automattic/api-core';
import { domainGlueRecordsQuery, domainGlueRecordUpdateMutation } from '@automattic/api-queries';
import { useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { __, sprintf } from '@wordpress/i18n';
import { useAnalytics } from '../../../../../../../app/analytics';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../../../app/snackbars/with-snackbar';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import DomainGlueRecordsForm from '../../../../../../../domains/glue-records/components/domain-glue-records-form';
import { domainGlueRecordsRoute } from '../../route';
import { domainGlueRecordsEditRoute } from './route';

export default function DomainGlueRecordsEditScreen() {
	const navigate = useNavigate();
	const { domainName, nameServer } = domainGlueRecordsEditRoute.useParams();
	const { data: glueRecordsData } = useSuspenseQuery( domainGlueRecordsQuery( domainName ) );
	const updateMutation = useMutation(
		withSnackbar( domainGlueRecordUpdateMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Glue record for %s saved.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const { recordTracksEvent } = useAnalytics();
	const glueRecord = glueRecordsData.find(
		( glueRecord: DomainGlueRecord ) => glueRecord.nameserver === nameServer
	);

	const handleSubmit = ( updatedGlueRecord: DomainGlueRecord ) => {
		updateMutation.mutate( updatedGlueRecord, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_dashboard_domain_glue_records_update_record', {
					domain: domainName,
					nameserver: updatedGlueRecord.nameserver,
					address: updatedGlueRecord.ip_addresses[ 0 ],
				} );

				navigate( {
					to: domainGlueRecordsRoute.fullPath,
					params: { domainName },
				} );
			},
			onError: ( error: Error ) => {
				recordTracksEvent( 'calypso_dashboard_domain_glue_records_update_record_failure', {
					domain: domainName,
					nameserver: updatedGlueRecord.nameserver,
					address: updatedGlueRecord.ip_addresses[ 0 ],
					error_message: error.message,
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
					description={ __( 'Edit a glue record for your domain’s name servers.' ) }
				/>
			}
		>
			<DomainGlueRecordsForm
				domainName={ domainName }
				initialData={ glueRecord }
				onSubmit={ handleSubmit }
				isSubmitting={ updateMutation.isPending }
				isEdit
				submitButtonText={ __( 'Update record' ) }
			/>
		</PageLayout>
	);
}
