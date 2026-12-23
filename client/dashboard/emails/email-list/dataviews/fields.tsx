import { GoogleWorkspaceSlugs } from '@automattic/api-core';
import { isEnabled } from '@automattic/calypso-config';
import { Icon, Tooltip } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { next, wordpress } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../components/text';
import { TitanPlanTier } from '../../types';
import { getTitanTierFromSlug, getTitanTierName } from '../../utils/titan-tiers';
import GoogleLogo from '../components/google-logo';
import type { Email } from '../../types';
import type { Field } from '@wordpress/dataviews';

import './fields.scss';

const emailAddressField: Field< Email > = {
	id: 'emailAddress',
	label: __( 'Email address' ),
	enableGlobalSearch: true,
	render: ( { item }: { item: Email } ) => {
		let iconEl = <Icon icon={ wordpress } size={ 28 } className="professional-email-icon" />;
		if ( item.type === 'forwarding' ) {
			iconEl = <Icon icon={ next } size={ 28 } className="email-forwarder-icon" />;
		}

		if ( item.type === 'mailbox' && item.provider === 'google_workspace' ) {
			iconEl = <GoogleLogo size={ 24 } className="google-workspace-email-icon" />;
		}

		return (
			<Stack gap="lg" align="center" justify="flex-start">
				<div className="email-icon-wrapper">{ iconEl }</div>
				{ item.type === 'mailbox' ? (
					<span>{ item.emailAddress }</span>
				) : (
					<Stack direction="column" gap="sm" justify="flex-start" className="email-redirect-field">
						<span>{ item.emailAddress }</span>
						<Text variant="muted">
							{ sprintf(
								/* translators: %s is the email messages will be forwarded to. */
								__( 'forwards to %s' ),
								item.forwardingTo ?? ''
							) }
						</Text>
					</Stack>
				) }
			</Stack>
		);
	},
	getValue: ( { item }: { item: Email } ) => item.emailAddress,
};

const getDomainNameField = (
	domainNames: string[],
	domainNameFilter?: string
): Field< Email > => ( {
	id: 'domainName',
	label: __( 'Domain' ),
	getValue: ( { item }: { item: Email } ) => item.domainName,
	elements: domainNames.map( ( domain ) => ( { value: domain, label: domain } ) ),
	filterBy: {
		operators: [ 'isAny' ],
		...( domainNameFilter && { isPrimary: true } ),
	},
} );

const typeField: Field< Email > = {
	id: 'type',
	label: __( 'Type' ),
	render: ( { item }: { item: Email } ) =>
		item.type === 'mailbox' ? __( 'Mailbox' ) : __( 'Forwarder' ),
	getValue: ( { item }: { item: Email } ) => item.type,
	elements: [
		{ value: 'mailbox', label: __( 'Mailbox' ) },
		{ value: 'forwarding', label: __( 'Forwarder' ) },
	],
};

const GOOGLE_BUSINESS_STARTER = 'business_starter';

const GOOGLE_BUSINESS_STARTER_SLUGS: string[] = [
	GoogleWorkspaceSlugs.GOOGLE_WORKSPACE_BUSINESS_STARTER_MONTHLY,
	GoogleWorkspaceSlugs.GOOGLE_WORKSPACE_BUSINESS_STARTER_YEARLY,
];

const getPlan = ( item: Email ): string | undefined => {
	if ( item.provider === 'titan' ) {
		return getTitanTierFromSlug( item.productSlug );
	}

	if (
		item.provider === 'google_workspace' &&
		item.productSlug &&
		GOOGLE_BUSINESS_STARTER_SLUGS.includes( item.productSlug )
	) {
		return GOOGLE_BUSINESS_STARTER;
	}

	return undefined;
};

const getPlanElements = () => [
	...Object.values( TitanPlanTier ).map( ( tier ) => ( {
		value: tier as string,
		label: getTitanTierName( tier ),
	} ) ),
	{ value: GOOGLE_BUSINESS_STARTER, label: __( 'Business Starter' ) },
];

const planField: Field< Email > = {
	id: 'plan',
	label: __( 'Plan' ),
	enableSorting: false,
	render: ( { item }: { item: Email } ) => {
		const plan = getPlan( item );
		return getPlanElements().find( ( element ) => element.value === plan )?.label ?? null;
	},
	getValue: ( { item }: { item: Email } ) => getPlan( item ) ?? '',
	elements: getPlanElements(),
};

const statusField: Field< Email > = {
	id: 'status',
	label: __( 'Status' ),
	render: ( { item }: { item: Email } ) => {
		if ( item.status === 'active' ) {
			return <Text intent="success">{ __( 'Active' ) }</Text>;
		}

		if ( item.status === 'unverified_forwards' ) {
			return <Text intent="warning">{ __( 'Pending verification' ) }</Text>;
		}

		if ( item.status === 'domain_activating' ) {
			return (
				<Tooltip
					text={ __(
						'This domain is still activating. Mail sent to these addresses can bounce until activation finishes, usually within 30 minutes.'
					) }
				>
					<Text intent="warning" tabIndex={ 0 } className="emails-status-with-tooltip">
						{ __( 'Activating' ) }
					</Text>
				</Tooltip>
			);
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
			return <Text intent="error">{ __( 'Suspended' ) }</Text>;
		}

		if ( item.status === 'expired' ) {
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
		{ value: 'domain_activating', label: __( 'Activating' ) },
		{ value: 'google_pending_tos_acceptance', label: __( 'Finish setup' ) },
		{ value: 'suspended', label: __( 'Suspended' ) },
		{ value: 'expired', label: __( 'Expired' ) },
		{ value: 'domain_not_connected', label: __( 'Domain removed' ) },
		{ value: 'mx_records_missing', label: __( 'Not receiving email' ) },
	],
};

export const getFields = ( domainNames: string[], domainNameFilter?: string ): Field< Email >[] => [
	emailAddressField,
	getDomainNameField( domainNames, domainNameFilter ),
	typeField,
	...( isEnabled( 'emails/titan-tiers' ) ? [ planField ] : [] ),
	statusField,
];
