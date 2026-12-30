import { localize, fixMe } from 'i18n-calypso';
import DocumentHead from 'calypso/components/data/document-head';
import EmptyContent from 'calypso/components/empty-content';
import Main from 'calypso/components/main';
import { preventWidows } from 'calypso/lib/formatting';

const NoPermissionsError = ( { title, translate } ) => (
	<Main>
		{ title && <DocumentHead title={ title } /> }
		<EmptyContent
			title={ preventWidows(
				fixMe( {
					text: "You don't have permission to manage plugins.",
					newCopy: translate( "You don't have permission to manage plugins." ),
					oldCopy: translate( "Oops! You don't have permission to manage plugins." ),
				} )
			) }
			line={ preventWidows(
				translate( "If you think you should, contact this site's administrator." )
			) }
		/>
	</Main>
);

export default localize( NoPermissionsError );
