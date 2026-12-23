import { DomainSubtype } from '@automattic/api-core';
import { domainsQuery, userMailboxesQuery, userPurchasesQuery } from '@automattic/api-queries';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useMemo, useState } from 'react';
import { usePersistentView } from '../../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../../app/performance-tracking';
import { DataViews } from '../../../components/dataviews';
import { DataViewsCard } from '../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../components/dataviews-empty-state-layout';
import InlineSupportLink from '../../../components/inline-support-link';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import DkimMissingNotice from '../../../emails/dkim/components/dkim-missing-notice';
import { useDkimRecordChecks } from '../../../emails/dkim/hooks/use-dkim-record-checks';
import EmptyDomainsState from '../../../emails/email-list/components/empty-domains-state';
import {
	EmptyMailboxesStateContent,
	EmptyMailboxesSearchStateContent,
} from '../../../emails/email-list/components/empty-mailboxes-state';
import UnusedMailboxNotice from '../../../emails/email-list/components/unused-mailbox-notice';
import { useActions } from '../../../emails/email-list/dataviews/actions';
import { getFields } from '../../../emails/email-list/dataviews/fields';
import { DEFAULT_VIEW } from '../../../emails/email-list/dataviews/views';
import { hasSuspendedAccount } from '../../../emails/email-list/utils/has-suspended-account';
import { hasTitanAccount } from '../../../emails/email-list/utils/has-titan-account';
import { mapMailboxToEmail } from '../../../emails/email-list/utils/mailbox-to-email-mapper';
import { emailsAddForwarderRoute } from './add-forwarder/route';
import { emailsChooseDomainRoute } from './choose-domain/route';
import { emailsRoute } from './route';
import type { DomainWithUnusedMailboxes } from '../../../emails/email-list/components/unused-mailbox-notice';
import type { Email } from '../../../emails/types';

import './style.scss';

export default function EmailsScreen() {
	const navigate = useNavigate();
	const { data: allEmailAccounts } = useSuspenseQuery( userMailboxesQuery() );
	const { domainName: domainNameFilter }: { domainName?: string } = emailsRoute.useSearch();
	const { data: allDomains } = useSuspenseQuery( domainsQuery() );
	const domains = ( allDomains ?? [] ).filter(
		( d ) => d.subtype.id !== DomainSubtype.DEFAULT_ADDRESS
	);

	// Aggregate all domains into a single array
	const domainsWithEmails = useMemo( () => {
		const domainsWithEmailsList =
			allEmailAccounts?.map( ( mailbox ) => mailbox.domains[ 0 ].domain ) ?? [];
		return domains.filter( ( d ) => domainsWithEmailsList.includes( d.domain ) );
	}, [ allEmailAccounts, domains ] );

	const { data: purchases } = useQuery( {
		...userPurchasesQuery(),
		enabled: hasSuspendedAccount( allEmailAccounts ),
	} );

	const emails = useMemo( () => {
		if ( ! allEmailAccounts?.length ) {
			return [];
		}
		return allEmailAccounts.flatMap( ( account ) =>
			account.emails.map( ( box ) => mapMailboxToEmail( box, account, purchases ) )
		);
	}, [ allEmailAccounts, purchases ] );

	// Gather domains with unused mailbox warnings
	const domainsWithUnusedMailboxes: DomainWithUnusedMailboxes[] = useMemo( () => {
		if ( ! allEmailAccounts?.length ) {
			return [];
		}
		const unusedMailboxesByDomain = new Map< string, number >();
		for ( const account of allEmailAccounts ) {
			const hasUnusedWarning = ( account.warnings ?? [] ).some(
				( w ) => w.warning_slug === 'unused_mailboxes'
			);
			if ( hasUnusedWarning ) {
				const unusedCount = account.maximum_mailboxes - account.emails.length;
				unusedMailboxesByDomain.set( account.domains[ 0 ].domain, unusedCount );
			}
		}

		// Return only domains we show in the table (i.e., that actually have emails)
		return domainsWithEmails
			.filter( ( d ) => unusedMailboxesByDomain.has( d.domain ) )
			.map( ( d ) => ( {
				domain: d.domain,
				unusedCount: unusedMailboxesByDomain.get( d.domain ) ?? 0,
			} ) );
	}, [ domainsWithEmails, allEmailAccounts ] );

	const dkimRecordChecks = useDkimRecordChecks( hasTitanAccount( allEmailAccounts ) );

	const [ selection, setSelection ] = useState< Email[] >( [] );

	const searchParams = emailsRoute.useSearch();

	const { view, updateView, resetView } = usePersistentView( {
		slug: 'emails',
		defaultView: DEFAULT_VIEW,
		queryParams: searchParams,
		queryParamFilterFields: [ 'domainName' ],
	} );

	const actions = useActions();

	const mailboxDomainNames = useMemo(
		() => [ ...new Set( emails.map( ( email ) => email.domainName ) ) ],
		[ emails ]
	);

	const emailFields = getFields( mailboxDomainNames, domainNameFilter );

	const { data: filteredData, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( emails, view, emailFields );
	}, [ emails, view, emailFields ] );

	const hasNoDomains = domains.length === 0;
	const hasNoEmails = emails.length === 0;

	const renderContent = () => {
		if ( hasNoDomains && hasNoEmails ) {
			return (
				<>
					<EmptyDomainsState />
					<PerformanceTrackerStop />
				</>
			);
		}

		if ( hasNoEmails ) {
			return (
				<DataViewsEmptyStateLayout
					title={ __( 'Set up email for your domain' ) }
					description={ createInterpolateElement(
						__(
							'Create a mailbox or set up a forwarder for an email address using your domain. <learnMoreLink/>'
						),
						{
							learnMoreLink: <InlineSupportLink supportContext="emails" />,
						}
					) }
				>
					<PerformanceTrackerStop />
					<EmptyMailboxesStateContent />
				</DataViewsEmptyStateLayout>
			);
		}

		return (
			<DataViewsCard className="emails__dataviews">
				<PerformanceTrackerStop />
				<DataViews
					data={ filteredData }
					fields={ emailFields }
					view={ view }
					onChangeView={ updateView }
					onReset={ resetView }
					selection={ selection.map( ( item ) => item.id ) }
					onChangeSelection={ ( ids ) =>
						setSelection( emails.filter( ( email ) => ids.includes( email.id ) ) )
					}
					actions={ actions }
					defaultLayouts={ { table: {} } }
					paginationInfo={ paginationInfo }
					empty={
						<DataViewsEmptyStateLayout
							title={ __( 'No emails match your search' ) }
							description={ __( 'Try again, or continue with the options below.' ) }
							isBorderless
						>
							<EmptyMailboxesSearchStateContent />
						</DataViewsEmptyStateLayout>
					}
				/>
			</DataViewsCard>
		);
	};

	const showActions = ! hasNoDomains && ! hasNoEmails;

	return (
		<PageLayout
			header={
				<PageHeader
					actions={
						showActions ? (
							<>
								<Button
									className="emails__add-email-forwarder"
									variant="secondary"
									__next40pxDefaultSize
									onClick={ () => navigate( { to: emailsAddForwarderRoute.to } ) }
								>
									{ __( 'Add email forwarder' ) }
								</Button>
								<Button
									variant="primary"
									__next40pxDefaultSize
									onClick={ () => navigate( { to: emailsChooseDomainRoute.to } ) }
								>
									{ __( 'Add mailbox' ) }
								</Button>
							</>
						) : null
					}
				/>
			}
		>
			{ /* One notice at a time: free mailboxes come first. */ }
			{ domainsWithUnusedMailboxes.length ? (
				<UnusedMailboxNotice domains={ domainsWithUnusedMailboxes } />
			) : (
				<DkimMissingNotice { ...dkimRecordChecks } />
			) }
			{ renderContent() }
		</PageLayout>
	);
}
