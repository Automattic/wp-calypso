import { domainForwardingDeleteMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';
import type { DomainForwarding } from '@automattic/api-core';

interface DomainForwardingDeleteModalProps {
	domainName: string;
	domainForwarding: DomainForwarding;
	onClose?: () => void;
}

const DomainForwardingDeleteModal = ( {
	domainName,
	domainForwarding,
	onClose,
}: DomainForwardingDeleteModalProps ) => {
	const deleteMutation = useMutation(
		withSnackbar( domainForwardingDeleteMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Domain forwarding rule for %s deleted.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const { recordTracksEvent } = useAnalytics();

	const onConfirm = () => {
		deleteMutation.mutate( domainForwarding.domain_redirect_id, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_dashboard_domain_forwarding_delete_record', {
					domain: domainName,
					fqdn: domainForwarding.fqdn,
					target_host: domainForwarding.target_host,
				} );

				onClose?.();
			},
			onError: ( error: Error ) => {
				recordTracksEvent( 'calypso_dashboard_domain_forwarding_delete_record_failure', {
					domain: domainName,
					fqdn: domainForwarding.fqdn,
					target_host: domainForwarding.target_host,
					error_message: error.message,
				} );

				onClose?.();
			},
		} );
	};

	return (
		<Stack direction="column" gap="xl">
			<Text>{ __( 'Are you sure you want to delete this domain forwarding rule?' ) }</Text>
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

export default DomainForwardingDeleteModal;
