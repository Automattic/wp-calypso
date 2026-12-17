import { siteSettingsMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { NavigationBlocker } from '../../../../app/navigation-blocker';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import type { Site, SiteSettings } from '@automattic/api-core';
import type { Field, FormField } from '@wordpress/dataviews';

const fields: Field< SiteSettings >[] = [
	{
		id: 'wpcom_locked_mode',
		label: __( 'Enable locked mode' ),
		Edit: 'checkbox',
	},
];

const form = {
	layout: { type: 'regular' as const },
	fields: [ { id: 'wpcom_locked_mode' } ] as FormField[],
};

export default function LockedModeForm( {
	site,
	settings,
}: {
	site: Site;
	settings: SiteSettings;
} ) {
	const mutation = useMutation(
		withSnackbar( siteSettingsMutation( site.ID ), {
			success: __( 'Locked mode saved.' ),
			error: __( 'Failed to save locked mode.' ),
		} )
	);

	const [ formData, setFormData ] = useState( {
		wpcom_locked_mode: !! settings?.wpcom_locked_mode,
	} );

	const isDirty = Object.entries( formData ).some(
		( [ key, value ] ) => !! settings[ key as keyof SiteSettings ] !== value
	);

	const { isPending } = mutation;

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		mutation.mutate( { ...formData } );
	};

	return (
		<Card>
			<CardBody>
				<form onSubmit={ handleSubmit }>
					<Stack direction="column" gap="lg">
						<SectionHeader
							title={ __( 'Locked mode' ) }
							description={ __(
								'Prevents new posts and pages from being created as well as existing posts and pages from being edited, and closes comments site wide.'
							) }
							level={ 3 }
						/>
						<NavigationBlocker shouldBlock={ isDirty } />
						<DataForm< SiteSettings >
							data={ formData }
							fields={ fields }
							form={ form }
							onChange={ ( edits: Partial< SiteSettings > ) => {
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
	);
}
