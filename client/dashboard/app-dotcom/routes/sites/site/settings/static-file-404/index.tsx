import { HostingFeatures } from '@automattic/api-core';
import {
	siteBySlugQuery,
	siteStaticFile404SettingQuery,
	siteStaticFile404SettingMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { NavigationBlocker } from '../../../../../../app/navigation-blocker';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../../../components/button-stack';
import { Card, CardBody } from '../../../../../../components/card';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import HostingFeatureGatedWithCallout from '../../../../../../sites/hosting-features/components/hosting-feature-gated-with-callout';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import type { Field } from '@wordpress/dataviews';

const fields: Field< { setting: string } >[] = [
	{
		id: 'setting',
		label: __( 'Server response' ),
		Edit: 'radio',
		elements: [
			{
				value: 'default',
				label: __( 'Default' ),
				description: __( 'Use the setting that WordPress.com has decided is the best option.' ),
			},
			{
				value: 'lightweight',
				label: __( 'Send a lightweight File-Not-Found page' ),
				description: __(
					'Let the server handle static file 404 requests. This option is more performant than the others because it doesn’t load the WordPress core code when handling nonexistent assets.'
				),
			},
			{
				value: 'wordpress',
				label: __( 'Delegate request to WordPress' ),
				description: __( 'Let WordPress handle static file 404 requests.' ),
			},
		],
	},
];

const form = {
	layout: { type: 'regular' as const, labelPosition: 'none' as const },
	fields: [ 'setting' ],
};

export default function SiteSettingsStaticFile404Screen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: currentSetting } = useQuery( {
		...siteStaticFile404SettingQuery( site.ID ),
		enabled: hasHostingFeature( site, HostingFeatures.STATIC_FILE_404 ),
	} );
	const mutation = useMutation(
		withSnackbar( siteStaticFile404SettingMutation( site.ID ), {
			success: __( 'Nonexistent assets settings saved.' ),
			error: __( 'Failed to save nonexistent asset settings.' ),
		} )
	);

	const [ formData, setFormData ] = useState< { setting: string } >( {
		setting: currentSetting ?? 'default',
	} );

	const isDirty = formData.setting !== currentSetting;
	const { isPending } = mutation;

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		mutation.mutate( formData.setting );
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Handling requests for nonexistent assets' ) }
					description={ __(
						'Choose how to handle requests for assets (like images, fonts, or JavaScript) that don’t exist on your site.'
					) }
				/>
			}
		>
			<HostingFeatureGatedWithCallout
				site={ site }
				feature={ HostingFeatures.STATIC_FILE_404 }
				upsellId="site-settings-static-file-404"
			>
				<Card>
					<CardBody>
						<form onSubmit={ handleSubmit }>
							<Stack direction="column" gap="lg">
								<NavigationBlocker shouldBlock={ isDirty } />
								<DataForm< { setting: string } >
									data={ formData }
									fields={ fields }
									form={ form }
									onChange={ ( edits: { setting?: string } ) => {
										setFormData( ( data ) => ( { ...data, ...edits } ) );
									} }
								/>
								<ButtonStack justify="flex-start">
									<Button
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
			</HostingFeatureGatedWithCallout>
		</PageLayout>
	);
}
