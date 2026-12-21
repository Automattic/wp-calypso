import { localize } from 'i18n-calypso';
import { PureComponent } from 'react';
import importerConfig from 'calypso/lib/importer/importer-config';
import FileImporter from './file-importer';

class ImporterBlogger extends PureComponent {
	static displayName = 'ImporterBlogger';

	render() {
		const importerData = importerConfig( {
			siteTitle: this.props.siteTitle,
		} ).blogger;

		return <FileImporter importerData={ importerData } { ...this.props } />;
	}
}

export default localize( ImporterBlogger );
