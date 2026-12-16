import { DotcomFeatures } from '@automattic/api-core';
import {
	sitePreviewLinksQuery,
	sitePreviewLinkCreateMutation,
	sitePreviewLinkDeleteMutation,
} from '@automattic/api-queries';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ToggleControl } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { DataForm } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { hasPlanFeature } from '../../../../utils/site-features';
import SitePreviewLink from '../site-preview-link';
import type { Site } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

interface SitePreviewLinksProps {
	site: Site;
	title?: string;
	description?: string;
}

export default function SitePreviewLinks( { site, title, description }: SitePreviewLinksProps ) {
	const linksPermitted = hasPlanFeature( site, DotcomFeatures.SITE_PREVIEW_LINKS );

	const { data: links = [] } = useQuery( {
		...sitePreviewLinksQuery( site.ID ),
		enabled: linksPermitted,
	} );
	const createMutation = useMutation(
		withSnackbar( sitePreviewLinkCreateMutation( site.ID ), {
			success: __( 'Preview link enabled.' ),
			error: __( 'Failed to enable preview link.' ),
		} )
	);
	const deleteMutation = useMutation(
		withSnackbar( sitePreviewLinkDeleteMutation( site.ID ), {
			success: __( 'Preview link disabled.' ),
			error: __( 'Failed to disable preview link.' ),
		} )
	);
	const { createSuccessNotice } = useDispatch( noticesStore );

	if ( ! linksPermitted ) {
		return null;
	}

	const handleChange = ( { enabled }: { enabled?: boolean } ) => {
		if ( enabled ) {
			createMutation.mutate( undefined );
		} else {
			links.forEach( ( { code } ) => {
				deleteMutation.mutate( code );
			} );
		}
	};

	const handleCopy = () => {
		createSuccessNotice( __( 'Copied the preview link to clipboard.' ), {
			type: 'snackbar',
		} );
	};

	const renderContent = () => {
		const isMutationPending = createMutation.isPending || deleteMutation.isPending;

		const fields: Field< { enabled: boolean } >[] = [
			{
				id: 'enabled',
				label: __( 'Enable preview link' ),
				Edit: ( { field, onChange, data, hideLabelFromVision } ) => {
					const { id, label, getValue } = field;
					return (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ hideLabelFromVision ? '' : label }
							checked={ getValue( { item: data } ) }
							disabled={ isMutationPending }
							onChange={ () => onChange( { [ id ]: ! getValue( { item: data } ) } ) }
						/>
					);
				},
			},
		];

		const form = {
			layout: { type: 'regular' as const },
			fields: [ 'enabled' ],
		};

		const data = { enabled: links.length > 0 };

		return (
			<Stack direction="column" gap="lg">
				<DataForm< { enabled: boolean } >
					data={ data }
					fields={ fields }
					form={ form }
					onChange={ handleChange }
				/>
				{ links.map( ( link ) => (
					<SitePreviewLink
						key={ link.code }
						label={ __( 'Preview link' ) }
						hideLabelFromVision
						{ ...link }
						siteUrl={ site.URL }
						disabled={ isMutationPending }
						onCopy={ handleCopy }
					/>
				) ) }
			</Stack>
		);
	};

	if ( title && description ) {
		return (
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						<SectionHeader level={ 3 } title={ title } description={ description } />
						{ renderContent() }
					</Stack>
				</CardBody>
			</Card>
		);
	}
	return renderContent();
}
