import {
	type DomainContactDetails,
	type DomainContactDetailsExtra,
	type WhoisContactExtra,
	type WhoisDataEntry,
	WhoisType,
	type Domain,
} from '@automattic/api-core';
import { bulkDomainsActionMutation, domainWhoisValidateMutation } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useDispatch } from '@wordpress/data';
import { __, sprintf, _n } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useMemo } from 'react';
import Breadcrumbs from '../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { getContactFormAgreements } from '../../../../components/domain-contact-details-form/agreements';
import {
	isCaDomain,
	mapWhoisExtraToCaContactExtra,
} from '../../../../components/domain-contact-details-form/ca-contact-fields';
import ContactForm from '../../../../components/domain-contact-details-form/contact-form';
import {
	isFrDomain,
	mapWhoisExtraToFrContactExtra,
} from '../../../../components/domain-contact-details-form/fr-contact-fields';
import {
	isUkDomain,
	mapWhoisExtraToUkContactExtra,
} from '../../../../components/domain-contact-details-form/uk-contact-fields';
import Notice from '../../../../components/notice';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { Text } from '../../../../components/text';
import { mostCommonValueInArray } from '../../../../utils/collection';
import { findRegistrantWhois } from '../../../../utils/domain';
import { domainsIndexRoute } from '../route';
import { domainsContactInfoRoute } from './route';

const aggregateWhoisDataWithMostCommonValues = (
	whoisData: WhoisDataEntry[]
): DomainContactDetails => {
	const result: DomainContactDetails = {
		optOutTransferLock: false,
		firstName: mostCommonValueInArray( whoisData.map( ( whois ) => whois.fname ) ),
		lastName: mostCommonValueInArray( whoisData.map( ( whois ) => whois.lname ) ),
		organization: mostCommonValueInArray( whoisData.map( ( whois ) => whois.org ) ),
		email: mostCommonValueInArray( whoisData.map( ( whois ) => whois.email ) ),
		phone: mostCommonValueInArray( whoisData.map( ( whois ) => whois.phone ) ),
		address1: mostCommonValueInArray( whoisData.map( ( whois ) => whois.sa1 ) ),
		address2: mostCommonValueInArray( whoisData.map( ( whois ) => whois.sa2 ) ),
		city: mostCommonValueInArray( whoisData.map( ( whois ) => whois.city ) ),
		state: mostCommonValueInArray( whoisData.map( ( whois ) => whois.state ) ),
		countryCode: mostCommonValueInArray( whoisData.map( ( whois ) => whois.country_code ) ),
		postalCode: mostCommonValueInArray( whoisData.map( ( whois ) => whois.pc ) ),
		fax: mostCommonValueInArray( whoisData.map( ( whois ) => whois.fax ) ),
	};

	return result;
};

const getFieldMapping = ( field: string ) => {
	const fieldMapping: Record< string, string > = {
		first_name: __( 'First name' ),
		last_name: __( 'Last name' ),
		organization: __( 'Organization' ),
		country_code: __( 'Country' ),
	};

	if ( fieldMapping[ field ] ) {
		return fieldMapping[ field ];
	}

	// Unrecognized field so we don't have a translation, but fallback to something readable in English at least.
	return field.replace( /_/, ' ' ).replace( /^(.)/, ( match ) => match.toUpperCase() );
};

export default function DomainsContactInfoScreen() {
	const { createErrorNotice } = useDispatch( noticesStore );
	const router = useRouter();

	const { selectedDomains } = domainsContactInfoRoute.useLoaderDeps() as {
		selectedDomains: string[];
	};

	const { domainDetails, whoisData } = domainsContactInfoRoute.useLoaderData() as {
		domainDetails: Domain[];
		whoisData: WhoisDataEntry[][];
	};

	const { initialData, key } = useMemo( () => {
		if ( ! whoisData?.length ) {
			const initialData = { optOutTransferLock: false };

			return { initialData, key: JSON.stringify( initialData ) };
		}

		const registrantWhois = whoisData
			.flat()
			.filter( ( whois ) => whois.type === WhoisType.REGISTRANT );

		const initialData = aggregateWhoisDataWithMostCommonValues( registrantWhois );

		// Only the matching TLD's domains carry these registrant details, so they
		// vote alone. The loader keeps `whoisData` in `selectedDomains` order,
		// which is what makes the index check work. Counting the rest in would let
		// their empty values win the majority and drop a prefill the matching
		// domains agreed on.
		const aggregateExtraForTld = (
			matchesTld: ( domainName: string ) => boolean
		): WhoisContactExtra | undefined => {
			const registrantWhois = whoisData
				.filter( ( _, index ) => matchesTld( selectedDomains[ index ] ) )
				.flat()
				.filter( ( whois ) => whois.type === WhoisType.REGISTRANT );

			if ( ! registrantWhois.length ) {
				return undefined;
			}

			// Follow the same most-common-value rule as every other field: when the
			// selected domains disagree on a value there is no single right answer,
			// so the majority one is offered and the registrant can correct it.
			const fieldNames = new Set(
				registrantWhois.flatMap( ( whois ) => Object.keys( whois.extra ?? {} ) )
			);
			const aggregated: WhoisContactExtra = {};
			for ( const fieldName of fieldNames ) {
				aggregated[ fieldName ] =
					mostCommonValueInArray(
						registrantWhois.map( ( whois ) => whois.extra?.[ fieldName ] ?? '' )
					) ?? '';
			}
			return aggregated;
		};

		const extra: DomainContactDetailsExtra = {};
		const ukExtra = mapWhoisExtraToUkContactExtra( aggregateExtraForTld( isUkDomain ) );
		if ( ukExtra ) {
			extra.uk = ukExtra;
		}
		const frExtra = mapWhoisExtraToFrContactExtra( aggregateExtraForTld( isFrDomain ) );
		if ( frExtra ) {
			extra.fr = frExtra;
		}
		const caExtra = mapWhoisExtraToCaContactExtra( aggregateExtraForTld( isCaDomain ) );
		if ( caExtra ) {
			extra.ca = caExtra;
		}
		if ( Object.keys( extra ).length > 0 ) {
			initialData.extra = extra;
		}

		return { initialData, key: JSON.stringify( initialData ) };
	}, [ whoisData, selectedDomains ] );

	const domainsWithUnmodifiableContactInfo = useMemo( () => {
		return domainDetails
			.map( ( domain ) => ( {
				domain: domain.domain,
				whois_update_unmodifiable_fields: domain.whois_update_unmodifiable_fields,
			} ) )
			.filter( ( domain ) => domain.whois_update_unmodifiable_fields.length > 0 );
	}, [ domainDetails ] );

	const {
		mutate: validateBulkDomains,
		mutateAsync: validateBulkDomainsAsync,
		isPending: isValidatePending,
	} = useMutation( domainWhoisValidateMutation( selectedDomains ) );

	const { mutate: bulkDomainsAction, isPending: isUpdatePending } = useMutation(
		withSnackbar( bulkDomainsActionMutation(), {
			success: __( 'Contact details saved.' ),
			error: { source: 'server' },
		} )
	);

	const handleSubmit = ( originalData: DomainContactDetails ) => {
		validateBulkDomains( originalData, {
			onSuccess: ( data ) => {
				if ( data.success ) {
					const { optOutTransferLock, ...whois } = originalData;

					bulkDomainsAction(
						{
							type: 'update-contact-info',
							domains: selectedDomains,
							transfer_lock: optOutTransferLock === false,
							whois,
						},
						{
							onSuccess: () => {
								router.navigate( { to: domainsIndexRoute.fullPath } );
							},
						}
					);
				} else {
					// eslint-disable-next-line no-restricted-syntax -- The same mutation also validates the form in the background through `mutateAsync()`, where fields show their own errors.
					createErrorNotice( data.messages_simple.join( ' ' ), {
						type: 'snackbar',
					} );
				}
			},
			onError: ( error: Error ) => {
				// eslint-disable-next-line no-restricted-syntax -- The same mutation also validates the form in the background through `mutateAsync()`, where fields show their own errors.
				createErrorNotice( error.message, {
					type: 'snackbar',
				} );
			},
		} );
	};

	const editingMessage =
		/* translators: %(domainCount)s: the formatted number of domains */
		_n(
			'Editing contact details for %(domainCount)s domain:',
			'Editing contact details for %(domainCount)s domains:',
			selectedDomains.length
		);

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Domain contact details' ) }
				/>
			}
		>
			<ContactForm
				key={ key }
				domainNames={ selectedDomains }
				agreements={ getContactFormAgreements(
					domainDetails.map( ( domain, index ) => ( {
						...domain,
						legal_agreements: findRegistrantWhois( whoisData?.[ index ] )?.legal_agreements,
					} ) )
				) }
				initialData={ initialData }
				beforeForm={
					<Notice
						variant="warning"
						title={ sprintf( editingMessage, {
							domainCount: formatNumber( selectedDomains.length ),
						} ) }
					>
						<ul style={ { paddingLeft: 0 } }>
							{ selectedDomains.map( ( domain ) => (
								<li key={ domain } style={ { listStylePosition: 'inside' } }>
									{ domain }
								</li>
							) ) }
						</ul>
						<Text>{ __( 'Updates may take a few minutes to appear.' ) }</Text>
						{ domainsWithUnmodifiableContactInfo.length > 0 && (
							<>
								<Text variant="heading-md">
									{ __( 'The following domain fields will not be updated:' ) }
								</Text>
								<ul style={ { paddingLeft: 0 } }>
									{ domainsWithUnmodifiableContactInfo.map( ( domain ) => (
										<li key={ domain.domain } style={ { listStylePosition: 'inside' } }>
											<strong>{ domain.domain }</strong>:
											{ domain.whois_update_unmodifiable_fields
												.map( ( field: string ) => getFieldMapping( field ) )
												.join( ', ' ) }
										</li>
									) ) }
								</ul>
							</>
						) }
					</Notice>
				}
				isSubmitting={ isValidatePending || isUpdatePending }
				onSubmit={ handleSubmit }
				validate={ validateBulkDomainsAsync }
			/>
		</PageLayout>
	);
}
