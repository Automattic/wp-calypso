import { __experimentalText as Text } from '@wordpress/components';
import { sprintf, __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import ComboboxControl from '../../../components/combobox-control';
import SiteIcon from '../../../components/site-icon';
import { getSiteDisplayName } from '../../../utils/site-name';
import { getSiteDisplayUrl } from '../../../utils/site-url';
import type { Site } from '@automattic/api-core';

interface SiteOption {
	value: string;
	label: string;
	site: Site;
}

interface PreferencesLoginSiteDropdownProps {
	sites: Site[];
	value?: string;
	onChange: ( value: string ) => void;
	label?: string;
	hideLabelFromVision?: boolean;
	isLoading?: boolean;
	itemClassName?: string;
}

export default function PreferencesLoginSiteDropdown( {
	sites,
	value,
	onChange,
	itemClassName,
	label = '',
	hideLabelFromVision = false,
	isLoading = false,
}: PreferencesLoginSiteDropdownProps ) {
	// The label doubles as the search text, so include both the site name and URL.
	const options: SiteOption[] = useMemo(
		() =>
			sites.map( ( site: Site ) => {
				const name = getSiteDisplayName( site );
				const url = getSiteDisplayUrl( site );

				return {
					value: site.ID.toString(),
					label:
						name === url
							? name
							: sprintf(
									/* translators: 1: site title, 2: site URL, e.g. "My Site — example.com" */
									__( '%1$s — %2$s' ),
									name,
									url
								),
					site,
				};
			} ),
		[ sites ]
	);

	return (
		<ComboboxControl
			label={ label || __( 'Select site' ) }
			hideLabelFromVision={ hideLabelFromVision }
			value={ value }
			onChange={ onChange }
			options={ options }
			isLoading={ isLoading }
			itemClassName={ itemClassName }
			renderOption={ ( { site } ) => (
				<Stack gap="md" align="center" justify="flex-start">
					<SiteIcon site={ site } size={ 32 } />
					<Stack direction="column">
						<Text as="div" weight={ 500 } size={ 14 } lineHeight={ 1.5 } color="inherit">
							{ getSiteDisplayName( site ) }
						</Text>
						<Text as="div" size={ 12 } weight={ 300 } lineHeight={ 1.2 } color="inherit">
							{ getSiteDisplayUrl( site ) }
						</Text>
					</Stack>
				</Stack>
			) }
		/>
	);
}
