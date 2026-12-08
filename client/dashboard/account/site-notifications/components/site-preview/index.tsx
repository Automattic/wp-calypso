import { Site } from '@automattic/api-core';
import { __experimentalHStack as HStack } from '@wordpress/components';
import Grid from '../../../../components/grid';
import { SiteLink, SiteIconLink, Name, URL } from '../../../../sites/site-fields';
import { getSiteDisplayName } from '../../../../utils/site-name';

import './style.scss';

interface SitePreviewProps {
	site: Site;
}

export const SitePreview = ( { site }: SitePreviewProps ) => {
	return (
		<HStack className="site-preview" spacing={ 3 }>
			<SiteIconLink site={ site } size={ 44 } />
			<Grid
				columns={ 1 }
				templateRows="24px 1fr"
				style={ { width: '100%', justifyItems: 'start' } }
			>
				<div className="site-preview__name">
					<SiteLink site={ site }>
						<Name site={ site } value={ getSiteDisplayName( site ) } />
					</SiteLink>
				</div>
				<div className="site-preview__url">
					<URL site={ site } value={ site.URL } />
				</div>
			</Grid>
		</HStack>
	);
};
