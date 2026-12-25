import {
	DomainSubtype,
	DomainTransferStatus,
	type Domain,
	DomainDiagnostics,
	type DomainMappingStatus,
} from '@automattic/api-core';
import { isSupportSession } from '@automattic/calypso-support-session';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { useState } from 'react';
import { getCurrentDashboard } from '../../../../app/routing';
import SummaryButton from '../../../../components/summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { hasEmailForwards, hasGSuiteWithUs, hasTitanMailWithUs } from '../../../../utils/domain';
import { redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import DomainConnectionSetupSummary from '../../../connection-setup/components/domain-connection-setup-summary';
import DomainDiagnosticsSettingsSummary from '../../../diagnostics/components/domain-diagnostics-summary';
import DnsSettingsSummary from '../../../dns/components/domain-dns-summary';
import DomainForwardingSettingsSummary from '../../../forwarding/components/domain-forwarding-summary';
import DomainGlueRecordsSettingsSummary from '../../../glue-records/components/domain-glue-records-summary';
import NameServersSettingsSummary from '../../../name-servers/components/domain-name-servers-summary';
import DomainSecuritySettingsSummary from '../../../security/components/domain-security-summary';
import { useTrackOverviewItem } from '../../hooks/use-track-overview-item';
import { shouldShowTransferInAction } from '../../utils/domain-actions';
import DomainEmailForwardingSettingsSummary from '../domain-email-forwarding-summary';
import DomainEmailsSettingsSummary from '../domain-emails-summary';
import DomainPrimaryAddressSummary from '../domain-primary-address-summary';
import DomainSiteSettingsSummary from '../domain-site-summary';
import { DomainOverviewSectionHeader } from '../overview-section-header';

function getStorageKey( domainName: string ) {
	return `dashboard-domain-overview-show-advanced:${ domainName }`;
}

function readShowAdvanced( domainName: string ) {
	try {
		return window.sessionStorage.getItem( getStorageKey( domainName ) ) === 'true';
	} catch {
		return false;
	}
}

// Kept for the session so the advanced rows stay open after visiting one of them and coming back.
function useShowAdvanced( domainName: string ) {
	const [ state, setState ] = useState( () => ( {
		domainName,
		showAdvanced: readShowAdvanced( domainName ),
	} ) );

	// The overview stays mounted when switching domains.
	if ( state.domainName !== domainName ) {
		setState( { domainName, showAdvanced: readShowAdvanced( domainName ) } );
	}

	const setShowAdvanced = ( showAdvanced: boolean ) => {
		setState( { domainName, showAdvanced } );
		try {
			if ( showAdvanced ) {
				window.sessionStorage.setItem( getStorageKey( domainName ), 'true' );
			} else {
				window.sessionStorage.removeItem( getStorageKey( domainName ) );
			}
		} catch {}
	};

	return [ state.domainName === domainName && state.showAdvanced, setShowAdvanced ] as const;
}

export default function DomainOverviewSettings( {
	domain,
	domainDiagnostics,
	domainMappingStatus,
	isDisabled,
}: {
	domain: Domain;
	domainDiagnostics: DomainDiagnostics | undefined;
	domainMappingStatus?: DomainMappingStatus;
	isDisabled?: boolean;
} ) {
	const trackItem = useTrackOverviewItem( domain );
	const [ showAdvanced, setShowAdvanced ] = useShowAdvanced( domain.domain );
	const buttonListItems = [
		<DomainSiteSettingsSummary
			key="site"
			domain={ domain }
			onClick={ () => trackItem( 'site' ) }
		/>,
		<DomainPrimaryAddressSummary
			key="primary-address"
			domain={ domain }
			isDisabled={ isDisabled }
			onClick={ ( state ) => trackItem( 'primary-address', { state } ) }
		/>,
		<DomainEmailsSettingsSummary
			key="emails"
			domain={ domain }
			onClick={ () => trackItem( 'emails' ) }
		/>,
	];
	const advancedButtonListItems = [];

	// Forwarding would conflict with the MX records of a paid mailbox, but keep the row
	// while the domain still has forwarders so they stay reachable.
	if (
		( ! hasTitanMailWithUs( domain ) && ! hasGSuiteWithUs( domain ) ) ||
		hasEmailForwards( domain )
	) {
		buttonListItems.push(
			<DomainEmailForwardingSettingsSummary
				key="email-forwarding"
				domain={ domain }
				onClick={ () => trackItem( 'email-forwarding' ) }
			/>
		);
	}

	const isManageable =
		( domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION ||
			domain.subtype.id === DomainSubtype.DOMAIN_REGISTRATION ) &&
		domain.transfer_status !== DomainTransferStatus.PENDING_ASYNC;
	const canManageDns = isManageable && domain.can_manage_dns_records;

	if ( domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION ) {
		buttonListItems.push(
			<DomainConnectionSetupSummary
				key="connection-setup"
				domain={ domain }
				domainMappingStatus={ domainMappingStatus }
				onClick={ () => trackItem( 'connection-setup' ) }
			/>
		);
	}

	if ( canManageDns ) {
		buttonListItems.push(
			<DomainForwardingSettingsSummary
				key="forwarding"
				domain={ domain }
				onClick={ () => trackItem( 'forwarding' ) }
			/>
		);
	}

	if (
		domain.subtype.id === DomainSubtype.DOMAIN_REGISTRATION &&
		! domain.is_gravatar_restricted_domain // TODO: should we show some notice for gravatar domains instead of just hiding the button?
	) {
		buttonListItems.push(
			<NameServersSettingsSummary
				key="name-servers"
				domain={ domain }
				isDisabled={ isDisabled }
				onClick={ () => trackItem( 'name-servers' ) }
			/>
		);
	}

	if ( canManageDns ) {
		buttonListItems.push(
			<DnsSettingsSummary key="dns" domain={ domain } onClick={ () => trackItem( 'dns' ) } />
		);
	}

	if (
		domain.is_mapped_to_atomic_site &&
		domain.primary_domain &&
		domainDiagnostics !== undefined
	) {
		buttonListItems.push(
			<DomainDiagnosticsSettingsSummary
				key="diagnostics"
				domain={ domain }
				domainDiagnostics={ domainDiagnostics }
				onClick={ () => trackItem( 'diagnostics' ) }
			/>
		);
	}

	if ( isManageable ) {
		advancedButtonListItems.push(
			<DomainSecuritySettingsSummary
				key="security"
				domain={ domain }
				isDisabled={ isDisabled }
				onClick={ () => trackItem( 'security' ) }
			/>
		);
	}

	// `current_user_can_manage` is always false in a support session, but support can still
	// manage glue records on the user's behalf.
	if (
		domain.subtype.id === DomainSubtype.DOMAIN_REGISTRATION &&
		( domain.current_user_can_manage || isSupportSession() ) &&
		domain.can_manage_dns_records
		// TODO: Add property that shows or hides this option depending on the availability of the feature
	) {
		advancedButtonListItems.push(
			<DomainGlueRecordsSettingsSummary
				key="glue-records"
				domainName={ domain.domain }
				isDisabled={ isDisabled }
				onClick={ () => trackItem( 'glue-records' ) }
			/>
		);
	}

	if ( shouldShowTransferInAction( domain ) ) {
		buttonListItems.push(
			<SummaryButton
				key="transfer-in"
				title={ __( 'Bring your domain to WordPress.com' ) }
				href={ addQueryArgs( wpcomLink( '/setup/domain/use-my-domain' ), {
					initialQuery: domain.domain,
					initialMode: 'transfer-domain',
					siteSlug: domain.site_slug,
					dashboard: getCurrentDashboard(),
					back_to: redirectToDashboardLink(),
				} ) }
				disabled={ isDisabled }
				onClick={ () => trackItem( 'transfer-in' ) }
			/>
		);
	}

	return (
		<Stack direction="column" gap="md">
			<DomainOverviewSectionHeader
				title={ __( 'Settings' ) }
				actions={
					advancedButtonListItems.length > 0 && (
						<Button
							__next40pxDefaultSize
							variant="link"
							aria-expanded={ showAdvanced }
							onClick={ () => {
								trackItem( 'advanced-toggle', { expanded: ! showAdvanced } );
								setShowAdvanced( ! showAdvanced );
							} }
						>
							{ showAdvanced ? __( 'Hide advanced settings' ) : __( 'Show advanced settings' ) }
						</Button>
					)
				}
			/>
			<SummaryButtonList>
				{ showAdvanced ? [ ...buttonListItems, ...advancedButtonListItems ] : buttonListItems }
			</SummaryButtonList>
		</Stack>
	);
}
