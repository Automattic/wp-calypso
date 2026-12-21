import { isEmpty } from '@automattic/js-utils';
import { localize } from 'i18n-calypso';
import { Fragment } from 'react';

import './site-importer-importable-content.scss';

const SiteImporterImportableContent = ( { translate, importData = {} } ) => (
	<div className="site-importer__site-preview-import-content">
		{ ! isEmpty( importData.supported ) && (
			<Fragment>
				<p>{ translate( 'We will import:' ) }</p>
				<ul>
					{ importData.supported.map( ( supportedApp, index ) => (
						<li key={ index + supportedApp }>{ supportedApp }</li>
					) ) }
				</ul>
			</Fragment>
		) }
	</div>
);

export default localize( SiteImporterImportableContent );
