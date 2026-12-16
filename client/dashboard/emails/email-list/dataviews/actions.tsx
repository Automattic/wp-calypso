import { resendVerifyEmailForwardMutation } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useEffect } from 'react';
import { useAnalytics } from '../../../app/analytics';
import { billingPurchasesRoute } from '../../../app-dotcom/routes/me/billing/purchases/route';
import {
	buildTitanMailboxLink,
	buildGoogleMailboxLink,
	buildGoogleFinishSetupLink,
	buildGoogleManageWorkspaceLink,
} from '../../../utils/email-utils';
import { getTitanTierFromSlug, isHighestTitanTier } from '../../utils/titan-tiers';
import DeleteEmailForwardModal from '../components/delete-email-forward-modal';
import DeleteTitanMailboxModal from '../components/delete-titan-mailbox-modal';
import EditEmailForwardModal from '../components/edit-email-forward-modal';
import MailboxIcon from '../components/mailbox-icon';
import TitanControlPanelModal from '../components/titan-control-panel-modal';
import TitanDnsRecords from '../components/titan-dns-records';
import type { Email } from '../../types';
import type { Action } from '@wordpress/dataviews';

import './actions.scss';

const useViewMailboxAction = (): Action< Email > => {
	const { recordTracksEvent } = useAnalytics();

	return {
		id: 'view-mailbox',
		label: __( 'View mailbox ↗' ),
		icon: <MailboxIcon className="mailbox--icon" />,
		isPrimary: true,
		callback: ( items: Email[] ) => {
			recordTracksEvent( 'calypso_dashboard_emails_action_click', { action_id: 'view-mailbox' } );
			const item = items[ 0 ];
			if ( item.type === 'mailbox' && item.provider === 'titan' ) {
				const url = buildTitanMailboxLink( item.emailAddress );
				window.open( url, '_blank' );
			}

			if ( item.type === 'mailbox' && item.provider === 'google_workspace' ) {
				const url = buildGoogleMailboxLink( item.emailAddress, item.domainName );
				window.open( url, '_blank' );
			}
		},
		isEligible: ( item: Email ) => item.type === 'mailbox',
	};
};

const useFinishSetupAction = (): Action< Email > => {
	const { recordTracksEvent } = useAnalytics();

	return {
		id: 'finish-setup',
		label: __( 'Finish setup ↗' ),
		callback: ( [ item ]: Email[] ) => {
			recordTracksEvent( 'calypso_dashboard_emails_action_click', { action_id: 'finish-setup' } );
			if ( item && item.status === 'google_pending_tos_acceptance' ) {
				const url = buildGoogleFinishSetupLink( item.emailAddress, item.domainName );
				window.open( url, '_blank' );
			}
		},
		isEligible: ( item: Email ) => item.status === 'google_pending_tos_acceptance',
	};
};

const useManageGoogleWorkspaceAction = (): Action< Email > => {
	const { recordTracksEvent } = useAnalytics();

	return {
		id: 'manage-google-workspace',
		label: __( 'Manage Google Workspace ↗' ),
		callback: ( items: Email[] ) => {
			recordTracksEvent( 'calypso_dashboard_emails_action_click', {
				action_id: 'manage-google-workspace',
			} );
			const email = items[ 0 ];
			const url = buildGoogleManageWorkspaceLink( email.emailAddress, email.domainName );
			window.open( url, '_blank' );
		},
		isEligible: ( item: Email ) => item.type === 'mailbox' && item.provider === 'google_workspace',
	};
};

const useManageTitanMailboxesAction = (): Action< Email > => {
	return {
		id: 'manage-titan-mailboxes',
		label: __( 'Manage all mailboxes' ),
		modalHeader: __( 'Manage all mailboxes' ),
		// The modal lists the individual control panel destinations.
		callback: () => {},
		RenderModal: ( { items } ) => {
			const { recordTracksEvent } = useAnalytics();

			useEffect( () => {
				recordTracksEvent( 'calypso_dashboard_emails_action_click', {
					action_id: 'manage-titan-mailboxes',
				} );
			}, [ recordTracksEvent ] );

			return <TitanControlPanelModal domainName={ items[ 0 ].domainName } />;
		},
		isEligible: ( item: Email ) =>
			item.type === 'mailbox' &&
			item.provider === 'titan' &&
			item.status !== 'no_subscription' &&
			item.status !== 'domain_not_connected',
	};
};

const useViewTitanDnsRecordsAction = (): Action< Email > => {
	return {
		id: 'view-titan-dns-records',
		label: __( 'View DNS records' ),
		modalHeader: ( items ) =>
			sprintf(
				/* translators: %s is a domain name */
				__( 'DNS records for %s' ),
				items[ 0 ].domainName
			),
		modalSize: 'medium',
		callback: () => {},
		RenderModal: ( { items } ) => {
			const { recordTracksEvent } = useAnalytics();

			useEffect( () => {
				recordTracksEvent( 'calypso_dashboard_emails_action_click', {
					action_id: 'view-titan-dns-records',
				} );
			}, [ recordTracksEvent ] );

			return <TitanDnsRecords domain={ items[ 0 ].domainName } />;
		},
		isEligible: ( item: Email ) =>
			item.type === 'mailbox' &&
			item.provider === 'titan' &&
			item.status !== 'no_subscription' &&
			item.status !== 'domain_not_connected',
	};
};

const useUpgradeMailboxAction = (): Action< Email > => {
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();

	return {
		id: 'upgrade-mailbox',
		label: __( 'Upgrade mailbox' ),
		callback: ( [ item ]: Email[] ) => {
			recordTracksEvent( 'calypso_dashboard_emails_action_click', {
				action_id: 'upgrade-mailbox',
			} );
			navigate( {
				to: '/emails/choose-email-solution/$domain',
				params: { domain: item.domainName },
				search: { intent: 'upgrade' },
			} );
		},
		isEligible: ( item: Email ) => {
			if ( ! isEnabled( 'emails/titan-tiers' ) ) {
				return false;
			}

			if (
				item.type !== 'mailbox' ||
				item.provider !== 'titan' ||
				[
					'no_subscription',
					'suspended',
					'expired',
					'pending_deletion',
					'domain_not_connected',
				].includes( item.status )
			) {
				return false;
			}

			const tier = getTitanTierFromSlug( item.productSlug );
			return !! tier && ! isHighestTitanTier( tier );
		},
	};
};

const usePaymentDetailsAction = (): Action< Email > => {
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();

	return {
		id: 'payment-details',
		label: __( 'Manage billing and payments' ),
		callback: ( items: Email[] ) => {
			recordTracksEvent( 'calypso_dashboard_emails_action_click', {
				action_id: 'payment-details',
			} );
			const email = items[ 0 ];
			navigate( { to: billingPurchasesRoute.to + `/${ email.subscriptionId }` } );
		},
		isEligible: ( item: Email ) => item.type === 'mailbox',
	};
};

const useResendVerificationAction = (): Action< Email > => {
	const { mutateAsync: resendEmailForwardVerification } = useMutation(
		resendVerifyEmailForwardMutation()
	);
	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );
	const { recordTracksEvent } = useAnalytics();

	return {
		id: 'resend-verification',
		label: __( 'Resend verification' ),
		callback: ( items: Email[] ) => {
			recordTracksEvent( 'calypso_dashboard_emails_action_click', {
				action_id: 'resend-verification',
			} );
			const email = items[ 0 ];

			const mailbox = email.emailAddress.split( '@' )[ 0 ];

			resendEmailForwardVerification( {
				domainName: email.domainName,
				mailbox,
				destination: email.forwardingTo as string,
			} )
				.then( () => {
					recordTracksEvent( 'calypso_dashboard_emails_action_success', {
						action_id: 'resend-verification',
					} );
					createSuccessNotice(
						sprintf(
							/* translators: %1$s is the forwarding source email address, %2$s is the destination address. */
							__( 'Successfully sent confirmation email for %1$s to %2$s.' ),
							email.emailAddress,
							email.forwardingTo ?? ''
						),
						{ type: 'snackbar' }
					);
				} )
				.catch( () => {
					recordTracksEvent( 'calypso_dashboard_emails_action_error', {
						action_id: 'resend-verification',
					} );
					createErrorNotice(
						sprintf(
							/* translators: %1$s is the forwarding source email address, %2$s is the destination address. */
							__( 'Failed to send confirmation email for %1$s to %2$s. Please try again.' ),
							email.emailAddress,
							email.forwardingTo ?? ''
						),
						{ type: 'snackbar' }
					);
				} );
		},
		isEligible: ( item: Email ) =>
			item.type === 'forwarding' && item.status === 'unverified_forwards' && !! item.forwardingTo,
	};
};

const useEditEmailForwardAction = (): Action< Email > => {
	return {
		id: 'edit-email-forward',
		label: __( 'Edit forwarder' ),
		callback: () => {},
		RenderModal: EditEmailForwardModal,
		isEligible: ( item: Email ) => item.type === 'forwarding' && !! item.forwardingTo,
	};
};

const useDeleteTitanMailboxAction = (): Action< Email > => {
	return {
		id: 'delete-titan-mailbox',
		label: __( 'Delete mailbox' ),
		// Using a modal to confirm deletion
		callback: () => {},
		RenderModal: DeleteTitanMailboxModal,
		isEligible: ( item: Email ) =>
			item.type === 'mailbox' && item.provider === 'titan' && item.status !== 'pending_deletion',
	};
};

const useDeleteEmailForwardAction = (): Action< Email > => {
	return {
		id: 'delete-email-forward',
		label: __( 'Delete forwarder' ),
		callback: () => {},
		RenderModal: DeleteEmailForwardModal,
		isEligible: ( item: Email ) => item.type === 'forwarding' && !! item.forwardingTo,
	};
};

export function useActions(): Action< Email >[] {
	return [
		useViewMailboxAction(),
		useFinishSetupAction(),
		useManageGoogleWorkspaceAction(),
		useManageTitanMailboxesAction(),
		useViewTitanDnsRecordsAction(),
		useUpgradeMailboxAction(),
		usePaymentDetailsAction(),
		useResendVerificationAction(),
		useEditEmailForwardAction(),
		useDeleteTitanMailboxAction(),
		useDeleteEmailForwardAction(),
	];
}
