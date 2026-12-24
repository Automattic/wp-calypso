import { HostingFeatures } from '@automattic/api-core';
import {
	siteDefensiveModeSettingsQuery,
	siteDefensiveModeSettingsMutation,
	siteBySlugQuery,
	siteSettingsQuery,
} from '@automattic/api-queries';
import { useQuery, useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { useState } from 'react';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { useIntlLocale } from '../../../../../../app/locale';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../../../components/button-stack';
import { Card, CardBody } from '../../../../../../components/card';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import Notice, { NoticeActionButton } from '../../../../../../components/notice';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import { SectionHeader } from '../../../../../../components/section-header';
import { Text } from '../../../../../../components/text';
import { TextBlur } from '../../../../../../components/text-blur';
import HostingFeatureGatedWithCallout from '../../../../../../sites/hosting-features/components/hosting-feature-gated-with-callout';
import { formatDate, formatDateWithOffset } from '../../../../../../utils/datetime';
import { wpcomLink } from '../../../../../../utils/link';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import type { DefensiveModeSettingsUpdate, SiteSettings } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

const availableTtls = [
	{
		label: __( '1 hour' ),
		value: '3600',
	},
	{
		label: __( '12 hours' ),
		value: '43200',
	},
	{
		label: __( '24 hours' ),
		value: '86400',
	},
	{
		label: __( '2 days' ),
		value: '172800',
	},
	{
		label: __( '7 days' ),
		value: '604800',
	},
];

const fields: Field< { ttl: string } >[] = [
	{
		id: 'ttl',
		label: __( 'Duration' ),
		Edit: 'select',
		elements: availableTtls,
	},
];

const form = {
	layout: { type: 'regular' as const },
	fields: [ 'ttl' ],
};

function formatEnabledUntil( date: Date, locale: string, siteSettings?: SiteSettings ) {
	const options: Intl.DateTimeFormatOptions = {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
	};
	if ( ! siteSettings ) {
		return formatDate( date, locale, options );
	}
	const timezoneString = siteSettings.timezone_string || undefined;
	return timezoneString
		? formatDate( date, locale, { ...options, timeZone: timezoneString } )
		: formatDateWithOffset( date, siteSettings.gmt_offset ?? 0, locale, options );
}

export default function SiteSettingsDefensiveModeScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data } = useQuery( {
		...siteDefensiveModeSettingsQuery( site.ID ),
		enabled: hasHostingFeature( site, HostingFeatures.DEFENSIVE_MODE ),
	} );
	const { data: siteSettings, isLoading: isLoadingSiteSettings } = useQuery( {
		...siteSettingsQuery( site.ID ),
		enabled: !! data?.enabled,
	} );
	const locale = useIntlLocale();
	const mutation = useMutation(
		withSnackbar( siteDefensiveModeSettingsMutation( site.ID ), {
			success: ( _data, variables ) =>
				variables.active ? __( 'Defensive mode enabled.' ) : __( 'Defensive mode disabled.' ),
			error: __( 'Failed to save defensive mode settings.' ),
		} )
	);

	const [ formData, setFormData ] = useState< { ttl: string } >( {
		ttl: availableTtls[ 0 ].value,
	} );

	const { isPending } = mutation;

	const handleSubmit = ( data: DefensiveModeSettingsUpdate ) => {
		mutation.mutate( data );
	};

	const renderEnabled = () => {
		if ( ! data ) {
			return null;
		}

		const { enabled_by_a11n, enabled_until } = data;

		// enabled_until < 0 indicates defensive mode is enabled indefinitely.
		const date = enabled_until > 0 ? new Date( enabled_until * 1000 ) : null;
		const enabledUntil = date && formatEnabledUntil( date, locale, siteSettings );

		const handleDisable = () => {
			handleSubmit( {
				active: false,
			} );
		};

		return (
			<Notice
				variant="success"
				title={ __( 'Defensive mode is enabled' ) }
				actions={
					! enabled_by_a11n && (
						<NoticeActionButton
							variant="solid"
							type="submit"
							loading={ isPending }
							disabled={ isPending }
							onClick={ handleDisable }
						>
							{ __( 'Disable' ) }
						</NoticeActionButton>
					)
				}
			>
				<Stack direction="column" gap="sm">
					{ enabled_by_a11n && (
						<Text render={ <p /> }>
							{ createInterpolateElement(
								__(
									'We’ve enabled defensive mode to protect your site. <link>Contact a Happiness Engineer</link> if you need assistance.'
								),
								{
									link: <Link openInNewTab href={ wpcomLink( '/support/contact' ) } />,
								}
							) }
						</Text>
					) }

					{ enabledUntil && (
						<Text render={ <p /> }>
							<TextBlur isBlurred={ isLoadingSiteSettings }>
								{ sprintf(
									// translators: %s: timestamp, e.g. May 27, 2025 11:02 AM
									__( 'This will be automatically disabled on %s.' ),
									enabledUntil
								) }
							</TextBlur>
						</Text>
					) }
				</Stack>
			</Notice>
		);
	};

	const renderDisabled = () => {
		const handleEnable = ( event: React.FormEvent ) => {
			event.preventDefault();
			handleSubmit( {
				active: true,
				ttl: Number( formData.ttl ),
			} );
		};

		return (
			<Stack direction="column" gap="2xl">
				<Notice>{ __( 'Defensive mode is disabled.' ) }</Notice>
				<Card>
					<CardBody>
						<form onSubmit={ handleEnable }>
							<Stack direction="column" gap="lg">
								<SectionHeader title={ __( 'Enable defensive mode' ) } level={ 3 } />
								<DataForm< { ttl: string } >
									data={ formData }
									fields={ fields }
									form={ form }
									onChange={ ( edits: { ttl?: string } ) => {
										setFormData( ( data ) => ( { ...data, ...edits } ) );
									} }
								/>
								<ButtonStack justify="flex-start">
									<Button
										__next40pxDefaultSize
										variant="primary"
										type="submit"
										isBusy={ isPending }
										disabled={ isPending }
									>
										{ __( 'Enable' ) }
									</Button>
								</ButtonStack>
							</Stack>
						</form>
					</CardBody>
				</Card>
			</Stack>
		);
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Defensive mode' ) }
					description={ createInterpolateElement(
						__(
							'Extra protection against spam bots and attacks. Visitors will see a quick loading page while we run additional security checks. <learnMoreLink />'
						),
						{
							learnMoreLink: <InlineSupportLink supportContext="hosting-defensive-mode" />,
						}
					) }
				/>
			}
		>
			<HostingFeatureGatedWithCallout
				site={ site }
				feature={ HostingFeatures.DEFENSIVE_MODE }
				upsellId="site-settings-defensive-mode"
			>
				{ data?.enabled ? renderEnabled() : renderDisabled() }
			</HostingFeatureGatedWithCallout>
		</PageLayout>
	);
}
