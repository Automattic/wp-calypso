import {
	rawUserPreferencesQuery,
	siteByIdQuery,
	sitesQuery,
	userPreferencesMutation,
	userSettingsMutation,
	userSettingsQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Button, CheckboxControl } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { DataForm, Field } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import PreferencesLoginSiteDropdown from '../../../../../account/components/site-dropdown';
import { useAnalytics } from '../../../../../app/analytics';
import { useAuth } from '../../../../../app/auth';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { NavigationBlocker } from '../../../../../app/navigation-blocker';
import { ButtonStack } from '../../../../../components/button-stack';
import { Card, CardBody } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { SectionHeader } from '../../../../../components/section-header';

import './style.scss';

type LandingPage = 'primary-site-dashboard' | 'sites' | 'reader';

interface DefaultLandingFormData {
	defaultLandingPage: LandingPage;
	showHomepage?: boolean;
}

interface PrimarySiteFormData {
	primarySiteId?: number;
}

function LandingPageCard() {
	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );
	const { recordTracksEvent } = useAnalytics();

	const { data: initialFormData } = useSuspenseQuery( {
		...rawUserPreferencesQuery(),
		select: ( preferences ): DefaultLandingFormData => {
			let defaultLandingPage: LandingPage = 'primary-site-dashboard';
			if ( preferences[ 'sites-landing-page' ]?.useSitesAsLandingPage ) {
				defaultLandingPage = 'sites';
			} else if ( preferences[ 'reader-landing-page' ]?.useReaderAsLandingPage ) {
				defaultLandingPage = 'reader';
			}
			return {
				defaultLandingPage,
				showHomepage: preferences[ 'logged-in-homepage' ]?.show,
			};
		},
	} );

	const { mutateAsync: saveUserPreferences, isPending } = useMutation( userPreferencesMutation() );

	const [ formData, setFormData ] = useState< DefaultLandingFormData >( initialFormData );

	const isDirty =
		initialFormData.defaultLandingPage !== formData.defaultLandingPage ||
		initialFormData.showHomepage !== formData.showHomepage;

	const fields: Field< DefaultLandingFormData >[] = [
		{
			id: 'defaultLandingPage',
			label: __( 'Page' ),
			Edit: 'radio',
			elements: [
				{ label: __( 'Open your primary site’s dashboard.' ), value: 'primary-site-dashboard' },
				{ label: __( 'See a list of all your sites.' ), value: 'sites' },
				{ label: __( 'View posts from sites you follow.' ), value: 'reader' },
			] satisfies { label: string; value: LandingPage }[],
		},
	];

	const form = {
		layout: { type: 'regular' as const },
		fields: [ 'defaultLandingPage' ],
	};

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		const updatedAt = Date.now();
		saveUserPreferences( {
			'sites-landing-page': {
				useSitesAsLandingPage: formData.defaultLandingPage === 'sites',
				updatedAt,
			},
			'reader-landing-page': {
				useReaderAsLandingPage: formData.defaultLandingPage === 'reader',
				updatedAt,
			},
			...( initialFormData.showHomepage !== undefined &&
				initialFormData.showHomepage !== formData.showHomepage && {
					'logged-in-homepage': {
						show: !! formData.showHomepage,
						updatedAt,
					},
				} ),
		} )
			.then( () => {
				if ( initialFormData.showHomepage !== formData.showHomepage ) {
					recordTracksEvent( 'calypso_dashboard_preferences_defaults_homepage_toggle', {
						show: !! formData.showHomepage,
						source: 'account_defaults',
					} );
				}
				createSuccessNotice( __( 'Default landing page saved.' ), {
					type: 'snackbar',
				} );
			} )
			.catch( () => {
				createErrorNotice( __( 'Failed to save default landing page.' ), {
					type: 'snackbar',
				} );
			} );
	};

	return (
		<Card>
			<CardBody>
				<form onSubmit={ handleSubmit } aria-label={ __( 'Landing page' ) }>
					<Stack direction="column" gap="xl">
						<Stack direction="column" gap="lg">
							<SectionHeader
								level={ 3 }
								title={ __( 'Landing page' ) }
								description={ __( 'Choose your destination after you log in.' ) }
							/>
							<NavigationBlocker shouldBlock={ isDirty } />
							<DataForm< DefaultLandingFormData >
								data={ formData }
								fields={ fields }
								form={ form }
								onChange={ ( edits: Partial< DefaultLandingFormData > ) => {
									setFormData( ( data ) => ( { ...data, ...edits } ) );
								} }
							/>
						</Stack>
						{ initialFormData.showHomepage !== undefined && (
							<CheckboxControl
								__nextHasNoMarginBottom
								label={ __( 'Show the WordPress.com homepage when signed in' ) }
								checked={ !! formData.showHomepage }
								onChange={ ( showHomepage ) => {
									setFormData( ( data ) => ( { ...data, showHomepage } ) );
								} }
							/>
						) }
						<ButtonStack>
							<Button
								__next40pxDefaultSize
								variant="primary"
								type="submit"
								isBusy={ isPending }
								disabled={ isPending || ! isDirty }
							>
								{ __( 'Save' ) }
							</Button>
						</ButtonStack>
					</Stack>
				</form>
			</CardBody>
		</Card>
	);
}

function PrimarySiteCard() {
	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );
	const { user } = useAuth();

	const { data: primarySiteId } = useSuspenseQuery( {
		...userSettingsQuery(),
		select: ( data ) => data.primary_site_ID,
	} );

	const { data: sites, isLoading: isSiteListLoading } = useQuery(
		sitesQuery( 'all', { site_visibility: 'visible', include_a8c_owned: false } )
	);

	// The site list is filtered, so the saved primary site can be absent from it.
	// Fetch it by ID so the dropdown always shows what is actually saved.
	const { data: primarySite } = useQuery( {
		...siteByIdQuery( primarySiteId ?? 0 ),
		enabled: !! primarySiteId,
	} );

	const siteOptions = useMemo( () => {
		const list = sites ?? [];
		if ( primarySite && ! list.some( ( site ) => site.ID === primarySite.ID ) ) {
			return [ primarySite, ...list ];
		}
		return list;
	}, [ sites, primarySite ] );

	const { mutateAsync: saveUserSettings, isPending } = useMutation( userSettingsMutation() );

	const [ formData, setFormData ] = useState< PrimarySiteFormData >( {
		primarySiteId,
	} );

	const isDirty = primarySiteId !== formData.primarySiteId;

	const fields: Field< PrimarySiteFormData >[] = [
		{
			id: 'primarySiteId',
			label: __( 'Site' ),
			isVisible: () => user.visible_site_count > 0,
			Edit: ( { field, onChange, data, hideLabelFromVision } ) => {
				const { id, getValue } = field;
				const value = getValue( { item: data } )?.toString( 10 ) ?? '';
				return (
					<PreferencesLoginSiteDropdown
						itemClassName="dashboard-preferences__primary-site-option"
						sites={ siteOptions }
						isLoading={ isSiteListLoading }
						value={ value }
						onChange={ ( newValue ) => {
							if ( newValue ) {
								onChange( { [ id ]: parseInt( newValue, 10 ) } );
							}
						} }
						label={ hideLabelFromVision ? '' : field.label }
						hideLabelFromVision={ hideLabelFromVision }
					/>
				);
			},
		},
	];

	const form = {
		layout: { type: 'regular' as const },
		fields: [ 'primarySiteId' ],
	};

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		saveUserSettings( {
			primary_site_ID: formData.primarySiteId,
		} )
			.then( () => {
				createSuccessNotice( __( 'Primary site saved.' ), {
					type: 'snackbar',
				} );
			} )
			.catch( () => {
				createErrorNotice( __( 'Failed to save primary site.' ), {
					type: 'snackbar',
				} );
			} );
	};

	return (
		<Card>
			<CardBody>
				<form onSubmit={ handleSubmit } aria-label={ __( 'Primary site' ) }>
					<Stack direction="column" gap="lg">
						<SectionHeader
							level={ 3 }
							title={ __( 'Primary site' ) }
							description={ __( 'Your go-to site, always within reach.' ) }
						/>
						<NavigationBlocker shouldBlock={ isDirty } />
						<DataForm< PrimarySiteFormData >
							data={ formData }
							fields={ fields }
							form={ form }
							onChange={ ( edits: Partial< PrimarySiteFormData > ) => {
								setFormData( ( data ) => ( { ...data, ...edits } ) );
							} }
						/>
						<ButtonStack>
							<Button
								__next40pxDefaultSize
								variant="primary"
								type="submit"
								isBusy={ isPending }
								disabled={ isPending || ! isDirty }
							>
								{ __( 'Save' ) }
							</Button>
						</ButtonStack>
					</Stack>
				</form>
			</CardBody>
		</Card>
	);
}

export default function PreferencesDefaultsScreen() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Account defaults' ) }
					description={ __( 'Set your starting point after you log in and primary site.' ) }
				/>
			}
		>
			<Stack direction="column" gap="lg">
				<LandingPageCard />
				<PrimarySiteCard />
			</Stack>
		</PageLayout>
	);
}
