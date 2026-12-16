import { validateAgencyLeadMatchingContact } from '@automattic/api-core';
import {
	activeAgencyQuery,
	agencyLeadMatchingMutation,
	agencyLeadMatchingQuery,
	agencyProfileMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button, ToggleControl } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { Fragment, useMemo, useState } from 'react';
import { getAvailabilityUpdate } from '../../../../../agency/partner-directory/lead-matching/availability';
import ContactOptionsPreview from '../../../../../agency/partner-directory/lead-matching/contact-options-preview';
import {
	REQUIRED_LEAD_MATCHING_FIELDS,
	getAnsweredRequiredFieldCount,
	getLeadMatchingFormData,
	getLeadMatchingProfile,
	type LeadMatchingFormData,
} from '../../../../../agency/partner-directory/lead-matching/form-data';
import LeadMatchingSectionFields from '../../../../../agency/partner-directory/lead-matching/section-fields';
import {
	LEAD_MATCHING_SECTIONS,
	getLeadMatchingSectionTitle,
} from '../../../../../agency/partner-directory/lead-matching/sections';
import { PARTNER_DIRECTORY_LEAD_MATCHING_ROUTE } from '../../../../../agency/partner-directory/paths';
import { useAnalytics } from '../../../../../app/analytics';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { NavigationBlocker } from '../../../../../app/navigation-blocker';
import { ButtonStack } from '../../../../../components/button-stack';
import { Card, CardBody } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { SectionHeader } from '../../../../../components/section-header';
import type { Agency, AgencyLeadMatchingProfile } from '@automattic/api-core';

// Answers are sets: the saved profile can list them in another order.
const toComparable = ( formData: LeadMatchingFormData ) =>
	JSON.stringify(
		Object.entries( formData )
			.sort( ( [ a ], [ b ] ) => a.localeCompare( b ) )
			.map( ( [ key, value ] ) => [ key, Array.isArray( value ) ? [ ...value ].sort() : value ] )
	);

/**
 * Every lead matching question on one page, with one Save that goes back to
 * the Lead matching tab.
 */
export default function AgencyPartnerDirectoryLeadMatchingPreferences() {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const { data: leadMatching } = useQuery( agencyLeadMatchingQuery( agency?.id ?? 0 ) );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 3 } /> }
					title={ __( 'Lead matching preferences' ) }
					description={ __(
						'Tell us about your agency and your ideal clients so we can match you with the best leads. All questions are required unless marked optional.'
					) }
				/>
			}
		>
			{ agency && leadMatching && (
				<LeadMatchingPreferencesForm
					agency={ agency }
					profile={ leadMatching.lead_matching_profile }
				/>
			) }
		</PageLayout>
	);
}

function LeadMatchingPreferencesForm( {
	agency,
	profile,
}: {
	agency: Agency;
	profile: AgencyLeadMatchingProfile | null;
} ) {
	const agencyId = agency.id;
	const savedAvailability = agency.profile?.listing_details?.is_available ?? true;
	const [ savedProfile, setSavedProfile ] = useState( profile );
	const savedFormData = useMemo( () => getLeadMatchingFormData( savedProfile ), [ savedProfile ] );

	const { recordTracksEvent } = useAnalytics();
	const navigate = useNavigate();
	const { createSuccessNotice, createErrorNotice, createWarningNotice, removeNotice } =
		useDispatch( noticesStore );

	const [ formData, setFormData ] = useState< LeadMatchingFormData >( savedFormData );
	const [ isAvailable, setIsAvailable ] = useState( savedAvailability );
	const [ contactErrors, setContactErrors ] = useState< { phone?: string; bookingLink?: string } >(
		{}
	);

	const { mutateAsync: saveAvailability, isPending: isSavingAvailability } = useMutation(
		agencyProfileMutation( agencyId )
	);
	const { mutateAsync: savePreferences, isPending: isSavingPreferences } = useMutation(
		agencyLeadMatchingMutation( agencyId, savedProfile )
	);
	const isSubmitting = isSavingAvailability || isSavingPreferences;

	const onFieldsChange = ( fields: Partial< LeadMatchingFormData > ) =>
		setFormData( ( state ) => ( { ...state, ...fields } ) );

	const onAvailabilityChange = ( checked: boolean ) => {
		setIsAvailable( checked );
		recordTracksEvent( 'calypso_a4a_partner_directory_lead_matching_availability_toggle', {
			agency_id: agencyId,
			is_available: checked,
		} );
	};

	const hasAvailabilityChange = isAvailable !== savedAvailability;
	const hasAnswerChanges = toComparable( formData ) !== toComparable( savedFormData );

	// Leaving after a save skips the unsaved-changes prompt: the saved data
	// can reach the form after this navigation starts.
	const backToLeadMatching = () =>
		navigate( { to: PARTNER_DIRECTORY_LEAD_MATCHING_ROUTE, ignoreBlocker: true } );

	const onSubmit = async () => {
		recordTracksEvent( 'calypso_a4a_partner_directory_lead_matching_submit', {
			agency_id: agencyId,
			completed_fields: getAnsweredRequiredFieldCount( formData ),
			total_fields: REQUIRED_LEAD_MATCHING_FIELDS.length,
		} );

		const trackResult = ( outcome: 'success' | 'error' ) =>
			recordTracksEvent(
				outcome === 'success'
					? 'calypso_a4a_partner_directory_lead_matching_submit_success'
					: 'calypso_a4a_partner_directory_lead_matching_submit_error',
				{ agency_id: agencyId, source: 'manual' }
			);

		if ( ! hasAvailabilityChange && ! hasAnswerChanges ) {
			backToLeadMatching();
			return;
		}

		const payload = getLeadMatchingProfile( formData, savedProfile, isAvailable );
		const errors = validateAgencyLeadMatchingContact( payload.contact );
		setContactErrors( errors );

		// The availability lives on the public profile, so it saves there
		// first; the preferences are only sent when an answer changed.
		if ( hasAvailabilityChange ) {
			const update = getAvailabilityUpdate( agency.profile, isAvailable );
			try {
				if ( ! update ) {
					throw new Error( 'The agency has no public profile.' );
				}
				await saveAvailability( update );
			} catch {
				trackResult( 'error' );
				createErrorNotice( __( 'Failed to save availability.' ), {
					type: 'snackbar',
				} );
				return;
			}
		}

		if ( hasAnswerChanges ) {
			try {
				const response = await savePreferences( payload );
				const savedData = getLeadMatchingFormData( response.lead_matching_profile );
				const ignoredFields = response.ignored_contact_fields ?? [];
				setSavedProfile( response.lead_matching_profile );
				if ( ignoredFields.includes( 'phone' ) ) {
					savedData.phoneNumber = formData.phoneNumber;
					savedData.phoneCountryCode = formData.phoneCountryCode;
				}
				if ( ignoredFields.includes( 'booking_link' ) ) {
					savedData.bookingLink = formData.bookingLink;
				}
				setFormData( savedData );
				if ( ignoredFields.length ) {
					createWarningNotice(
						sprintf(
							/* translators: %s is a list of contact fields that were not saved. */
							__(
								'Preferences saved, but these contact fields were not saved: %s. Check them and try again.'
							),
							ignoredFields
								.map( ( field ) =>
									field === 'phone' ? __( 'Phone number' ) : __( 'Booking link' )
								)
								.join( ', ' )
						),
						{ id: 'lead-matching-contact-warning', type: 'snackbar' }
					);
					recordTracksEvent( 'calypso_a4a_partner_directory_lead_matching_submit_partial', {
						agency_id: agencyId,
						source: 'manual',
						ignored_contact_fields: ignoredFields,
					} );
					return;
				}
			} catch {
				trackResult( 'error' );
				createErrorNotice( __( 'Failed to save lead matching preferences.' ), {
					type: 'snackbar',
				} );
				return;
			}
		}

		removeNotice( 'lead-matching-contact-warning' );
		trackResult( 'success' );
		createSuccessNotice( __( 'Lead matching preferences saved.' ), {
			type: 'snackbar',
		} );
		backToLeadMatching();
	};

	return (
		<Stack direction="column" gap="xl">
			<NavigationBlocker
				shouldBlock={ ( hasAvailabilityChange || hasAnswerChanges ) && ! isSubmitting }
			/>
			{ LEAD_MATCHING_SECTIONS.map( ( section ) => (
				<Fragment key={ section }>
					<Card>
						<CardBody>
							<Stack direction="column" gap="lg">
								<SectionHeader level={ 3 } title={ getLeadMatchingSectionTitle( section ) } />
								{ section === 'availability' ? (
									<ToggleControl
										__nextHasNoMarginBottom
										label={ __( 'Accepting new clients' ) }
										help={ __( 'Agencies not accepting new clients are not eligible for leads.' ) }
										checked={ isAvailable }
										onChange={ onAvailabilityChange }
									/>
								) : (
									<LeadMatchingSectionFields
										section={ section }
										formData={ formData }
										onChange={ onFieldsChange }
									/>
								) }
							</Stack>
						</CardBody>
					</Card>
					{ section === 'availability' && (
						<ContactOptionsPreview
							key={ agencyId }
							countryCode={ agency.profile?.company_details?.country }
							formData={ formData }
							onChange={ onFieldsChange }
							errors={ contactErrors }
						/>
					) }
				</Fragment>
			) ) }

			<ButtonStack justify="flex-start">
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ onSubmit }
					isBusy={ isSubmitting }
					disabled={ isSubmitting }
				>
					{ __( 'Save preferences' ) }
				</Button>
				<RouterLinkButton
					__next40pxDefaultSize
					variant="tertiary"
					to={ PARTNER_DIRECTORY_LEAD_MATCHING_ROUTE }
					disabled={ isSubmitting }
				>
					{ __( 'Cancel' ) }
				</RouterLinkButton>
			</ButtonStack>
		</Stack>
	);
}
