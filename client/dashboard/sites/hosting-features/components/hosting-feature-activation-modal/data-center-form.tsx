import { getDataCenterOptions } from '@automattic/api-core';
import { localizeUrl } from '@automattic/i18n-utils';
import { SelectControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { Card, CardBody } from '../../../../components/card';
import InlineSupportLink from '../../../../components/inline-support-link';
import { Text } from '../../../../components/text';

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
	tracksLocation: 'modal' | 'callout';
}

export function DataCenterForm( { value, onChange, tracksLocation }: DataCenterFormProps ) {
	const { recordTracksEvent } = useAnalytics();
	return (
		<>
			<Text>
				{ __(
					'If most of your visitors are in one region, choose the data center closest to them. You can’t change this later.'
				) }
			</Text>
			<Card size="small">
				<CardBody>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Pick your primary data center' ) }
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
								`calypso_dashboard_hosting_feature_activation_${ tracksLocation }_data_center_form_change`,
								{ value }
							);
						} }
						value={ value }
					/>
				</CardBody>
			</Card>
		</>
	);
}
