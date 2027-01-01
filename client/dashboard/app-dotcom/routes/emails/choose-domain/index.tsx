import { Domain, DomainSubtype, DomainSummary } from '@automattic/api-core';
import { domainQuery, domainsQuery } from '@automattic/api-queries';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import {
	__experimentalItem as Item,
	__experimentalItemGroup as ItemGroup,
	FlexBlock,
	SearchControl,
} from '@wordpress/components';
import { isRTL, __ } from '@wordpress/i18n';
import { chevronLeft, chevronRight, Icon } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import Breadcrumbs from '../../../../app/breadcrumbs';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { Text } from '../../../../components/text';
import AddNewDomain from '../../../../emails/components/add-new-domain';
import { MailboxProvider } from '../../../../emails/types';
import {
	hasEmailForwards,
	hasGSuiteWithUs,
	hasTitanMailWithUs,
	isGoogleWorkspaceSupportedDomain,
} from '../../../../utils/domain';
import { emailsAddMailboxRoute } from '../add-mailbox/domain/provider/interval/route';
import { emailsChooseEmailSolutionDomainRoute } from '../choose-email-solution/domain/route';
import { emailsChooseDomainRoute } from './route';

import './style.scss';

// When false, the user goes to the per-domain plans page instead.
function canBuyPlanDirectly( domain: Domain, provider: MailboxProvider ) {
	if ( provider === MailboxProvider.Google && ! isGoogleWorkspaceSupportedDomain( domain ) ) {
		return false;
	}

	return (
		domain.current_user_can_add_email &&
		! hasTitanMailWithUs( domain ) &&
		! hasGSuiteWithUs( domain ) &&
		! hasEmailForwards( domain )
	);
}

export default function EmailsChooseDomainScreen() {
	const router = useRouter();
	const queryClient = useQueryClient();
	const { provider, interval, tier } = emailsChooseDomainRoute.useSearch();

	const { data: allDomains, isLoading: isLoading } = useQuery( domainsQuery() );
	// Non-owners are allowed through: the next step explains what they can't buy via
	// EmailNonDomainOwnerNotice rather than hiding the domain outright.
	const eligibleDomains = ( allDomains ?? [] ).filter(
		( d ) => d.subtype.id !== DomainSubtype.DEFAULT_ADDRESS
	);

	const { recordTracksEvent } = useAnalytics();
	const searchRef = useRef< HTMLInputElement >( null );

	useEffect( () => {
		searchRef.current?.focus();
	}, [] );

	// Prepare domain lists and search state
	const firstTen = eligibleDomains.slice( 0, 10 );
	const remaining = eligibleDomains.slice( 10 );
	const [ search, setSearch ] = useState( '' );
	const filteredRemaining = useMemo( () => {
		const q = search.trim().toLowerCase();
		if ( ! q ) {
			return [] as DomainSummary[];
		}
		return eligibleDomains.filter( ( d ) => d.domain.toLowerCase().includes( q ) );
	}, [ eligibleDomains, search ] );

	const fetchDomain = async ( domainName: string ) => {
		try {
			return await queryClient.ensureQueryData( domainQuery( domainName ) );
		} catch {
			return undefined;
		}
	};

	const handleDomainClick = async ( d: DomainSummary ) => {
		recordTracksEvent( 'calypso_dashboard_emails_choose_domain_domain_click', {
			domain: d.domain,
		} );

		if ( provider && interval ) {
			const domain = await fetchDomain( d.domain );
			if ( domain && canBuyPlanDirectly( domain, provider ) ) {
				router.navigate( {
					to: emailsAddMailboxRoute.to,
					params: { domain: d.domain, provider, interval },
					search: { tier },
				} );
				return;
			}
		}

		router.navigate( {
			to: emailsChooseEmailSolutionDomainRoute.to,
			params: { domain: d.domain },
		} );
	};

	return (
		<PageLayout
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					description={ __( 'Select a domain to set up email for.' ) }
				/>
			}
			size="small"
		>
			<Text variant="body-lg">
				{ __( 'Which domain name would you like to add a mailbox for?' ) }
			</Text>
			<Stack direction="column" gap="xl">
				{ isLoading ? (
					<Text tone="muted">{ __( 'Loading domains…' ) }</Text>
				) : (
					<>
						<ItemGroup className="choose-domain__itemlist" isBordered isSeparated>
							{ remaining.length > 0 && (
								<Item>
									<SearchControl
										__nextHasNoMarginBottom
										className="searchbox"
										value={ search }
										onChange={ setSearch }
										placeholder={ __( 'Search' ) }
										ref={ searchRef }
									/>
								</Item>
							) }
							{ ! search.trim() &&
								firstTen.map( ( d ) => (
									<Item key={ d.blog_id + '-' + d.domain } onClick={ () => handleDomainClick( d ) }>
										<Stack gap="sm" align="center" justify="flex-start" style={ { width: '100%' } }>
											<FlexBlock>{ d.domain }</FlexBlock>
											<Icon
												className="choose-domain__icon"
												icon={ isRTL() ? chevronLeft : chevronRight }
											/>
										</Stack>
									</Item>
								) ) }
							{ remaining.length > 0 &&
								search.trim() &&
								filteredRemaining.map( ( d: DomainSummary ) => (
									<Item key={ d.blog_id + '-' + d.domain } onClick={ () => handleDomainClick( d ) }>
										<Stack gap="sm" align="center" justify="flex-start" style={ { width: '100%' } }>
											<FlexBlock>{ d.domain }</FlexBlock>
											<Icon
												className="choose-domain__icon"
												icon={ isRTL() ? chevronLeft : chevronRight }
											/>
										</Stack>
									</Item>
								) ) }
						</ItemGroup>
						<AddNewDomain origin="choose-domain" />
					</>
				) }
			</Stack>
		</PageLayout>
	);
}
