import { Tooltip } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Text } from '../../../../components/text';
import type { Email } from '../../../types';
import type { Field } from '@wordpress/dataviews';

export const statusField: Field< Email > = {
	id: 'status',
	label: __( 'Status' ),
	render: ( { item }: { item: Email } ) => {
		if ( item.status === 'active' ) {
			return <Text intent="success">{ __( 'Active' ) }</Text>;
		}

		if ( item.status === 'unverified_forwards' ) {
			return <Text intent="warning">{ __( 'Pending verification' ) }</Text>;
		}

		if ( item.status === 'domain_not_connected' ) {
			return (
				<Tooltip
					text={ __(
						'This domain is no longer on WordPress.com. Your mailbox keeps working as long as the domain’s email DNS records stay in place.'
					) }
				>
					<Text intent="warning" tabIndex={ 0 } className="emails-status-with-tooltip">
						{ __( 'Domain removed' ) }
					</Text>
				</Tooltip>
			);
		}

		if ( item.status === 'mx_records_missing' ) {
			return (
				<Tooltip
					text={ __(
						'The MX records of this domain do not point to Professional Email, so these mailboxes do not receive email. Add the Professional Email MX records at your DNS host.'
					) }
				>
					<Text intent="error" tabIndex={ 0 } className="emails-status-with-tooltip">
						{ __( 'Not receiving email' ) }
					</Text>
				</Tooltip>
			);
		}

		if ( item.status === 'google_pending_tos_acceptance' ) {
			return <Text intent="warning">{ __( 'Action required' ) }</Text>;
		}

		if ( item.status === 'suspended' ) {
			return <Text intent="error">{ __( 'Expired' ) }</Text>;
		}

		// We can't handle un used mailboxes from a mailbox row because it's tied to the account.
		if ( item.status === 'unused_mailboxes' ) {
			return <Text intent="success">{ __( 'Active' ) }</Text>;
		}

		if ( item.status === 'no_subscription' ) {
			return <Text intent="error">{ __( 'No subscription' ) }</Text>;
		}

		if ( item.status === 'pending_deletion' ) {
			return <Text intent="warning">{ __( 'Pending deletion' ) }</Text>;
		}

		if ( item.status === 'deletion_refused' ) {
			return (
				<Tooltip text={ item.deletionRefusedMessage }>
					<Text intent="error" tabIndex={ 0 } className="emails-status-with-tooltip">
						{ __( 'Action required' ) }
					</Text>
				</Tooltip>
			);
		}

		return <Text>{ item.status }</Text>;
	},
	getValue: ( { item }: { item: Email } ) => item.status,
	// map to display values for filtering UI
	elements: [
		{ value: 'active', label: __( 'Active' ) },
		{ value: 'unverified_forwards', label: __( 'Pending verification' ) },
		{ value: 'google_pending_tos_acceptance', label: __( 'Finish setup' ) },
		{ value: 'suspended', label: __( 'Expired' ) },
		{ value: 'domain_not_connected', label: __( 'Domain removed' ) },
		{ value: 'mx_records_missing', label: __( 'Not receiving email' ) },
	],
};
