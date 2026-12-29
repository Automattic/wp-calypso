import { getDataCenterOptions } from '@automattic/api-core';
import { localizeUrl } from '@automattic/i18n-utils';
import { SelectControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import InlineSupportLink from '../../../../components/inline-support-link';
import { SectionHeader } from '../../../../components/section-header';

const AllDataCenterOptions = [
	{
		value: '',
		label: __( 'No preference' ),
	},
	...Object.entries( getDataCenterOptions() ).map( ( [ key, value ] ) => ( {
		value: key,
		label: value as string,
	} ) ),
];

interface DataCenterFormProps {
	value: string;
	onChange: ( value: string ) => void;
}

export function DataCenterForm( { value, onChange }: DataCenterFormProps ) {
	const { recordTracksEvent } = useAnalytics();

	return (
		<Stack direction="column" gap="lg">
			<SectionHeader
				level={ 3 }
				title={ __( 'Choose your data center' ) }
				description={ __(
					'If most of your visitors are in one region, choose the data center closest to them. You can’t change this later.'
				) }
			/>
			<SelectControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Primary data center' ) }
				help={ createInterpolateElement(
					__(
						'For redundancy, your site will be replicated in real-time to another region.<br /><learnMoreLink />'
					),
					{
						br: <br />,
						learnMoreLink: (
							<InlineSupportLink
								supportPostId={ 227309 }
								supportLink={ localizeUrl(
									'https://wordpress.com/support/choose-your-sites-primary-data-center/'
								) }
							/>
						),
					}
				) }
				options={ AllDataCenterOptions.map( ( option ) => ( {
					label: option.label,
					value: option.value,
				} ) ) }
				onChange={ ( value ) => {
					onChange( value );
					recordTracksEvent(
						'calypso_dashboard_hosting_feature_activation_modal_data_center_form_change',
						{ value }
					);
				} }
				value={ value }
			/>
		</Stack>
	);
}
