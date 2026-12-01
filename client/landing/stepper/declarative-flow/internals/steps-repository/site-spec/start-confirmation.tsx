import { Step } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';

/**
 * Asks before the site-spec step starts work on the site its URL names, for a visit that none of
 * Calypso's flows handed over in this tab: an opened link, a bookmark, another tab.
 */
export default function StartConfirmation( {
	siteIdentifier,
	onConfirm,
}: {
	siteIdentifier: string;
	onConfirm: () => void;
} ) {
	const { __ } = useI18n();

	return (
		<Step.CenteredColumnLayout
			columnWidth={ 6 }
			topBar={ <Step.TopBar /> }
			heading={
				<Step.Heading
					text={ __( 'Build this site with AI?' ) }
					subText={ sprintf(
						/* translators: %s is the address of the customer's site, e.g. example.wordpress.com */
						__( 'This will change the content and design of %s.' ),
						// Site slugs use `::` for subdirectory sites.
						siteIdentifier.replace( /::/g, '/' )
					) }
				/>
			}
		>
			<HStack justify="center" spacing={ 4 }>
				<Button __next40pxDefaultSize variant="primary" onClick={ onConfirm }>
					{ __( 'Start building' ) }
				</Button>
				<Button __next40pxDefaultSize variant="secondary" href="/sites">
					{ __( 'Back to my sites' ) }
				</Button>
			</HStack>
		</Step.CenteredColumnLayout>
	);
}
