import { localize } from 'i18n-calypso';
import { PureComponent } from 'react';
import importerConfig from 'calypso/lib/importer/importer-config';
import SiteImporter from './site-importer';

class ImporterWix extends PureComponent {
	static displayName = 'ImporterWix';

	render() {
		const importerData = importerConfig( {
			siteTitle: this.props.siteTitle,
		} ).wix;

		return <SiteImporter importerData={ importerData } { ...this.props } />;
	}
}

export default localize( ImporterWix );
