import { domainGlueRecordDeleteMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';
import type { DomainGlueRecord } from '@automattic/api-core';

interface DomainGlueRecordDeleteModalProps {
	glueRecord: DomainGlueRecord;
	domainName: string;
	onClose?: () => void;
}

const DomainGlueRecordDeleteModal = ( {
	glueRecord,
	domainName,
	onClose,
}: DomainGlueRecordDeleteModalProps ) => {
	const deleteMutation = useMutation(
		withSnackbar( domainGlueRecordDeleteMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Glue record for %s deleted.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const { recordTracksEvent } = useAnalytics();

	const onConfirm = () => {
		deleteMutation.mutate( glueRecord, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_dashboard_domain_glue_records_delete_record', {
					domain: domainName,
					nameserver: glueRecord.nameserver,
					address: glueRecord.ip_addresses[ 0 ],
				} );

				onClose?.();
			},
			onError: ( error: Error ) => {
				recordTracksEvent( 'calypso_dashboard_domain_glue_records_delete_record_failure', {
					domain: domainName,
					nameserver: glueRecord.nameserver,
					address: glueRecord.ip_addresses[ 0 ],
					error_message: error.message,
				} );

				onClose?.();
			},
		} );
	};

	return (
		<Stack direction="column" gap="xl">
			<Text>{ __( 'Are you sure you want to delete this glue record?' ) }</Text>
			<ButtonStack justify="flex-end">
				<Button onClick={ onClose } disabled={ deleteMutation.isPending }>
					{ __( 'Cancel' ) }
				</Button>
				<Button
					onClick={ onConfirm }
					isBusy={ deleteMutation.isPending }
					disabled={ deleteMutation.isPending }
					variant="primary"
				>
					{ __( 'Delete' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
};

export default DomainGlueRecordDeleteModal;
