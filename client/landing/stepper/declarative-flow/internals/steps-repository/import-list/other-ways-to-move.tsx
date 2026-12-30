import config from '@automattic/calypso-config';
import { SummaryButton } from '@automattic/components';
import { Step } from '@automattic/onboarding';
import { Button } from '@wordpress/components';
import { chevronDown, Icon, layout, wordpress } from '@wordpress/icons';
import { Menu, Stack, Text } from '@wordpress/ui';
import { useTranslate } from 'i18n-calypso';
import DocumentHead from 'calypso/components/data/document-head';
import { getImportersAsImporterOption } from 'calypso/lib/importer/importer-config';
import { MigrationStepLayout } from '../../components/brand-panel/migration';
import { hasFileImporter } from '../import/helper';
import type { ManualPlatform } from 'calypso/landing/stepper/declarative-flow/migration/static-import';
import type { ImporterPlatform } from 'calypso/lib/importer/types';
import type { ReactNode } from 'react';

const PLATFORMS_IN_SENTENCE: ImporterPlatform[] = [ 'wordpress', 'medium', 'substack' ];

/**
 * The rest of the importers, in a menu that opens from the sentence naming the common ones.
 */
const MorePlatforms = ( {
	children,
	onSelect,
}: {
	children?: ReactNode;
	onSelect: ( platform: ImporterPlatform ) => void;
} ) => {
	const platforms = [
		...getImportersAsImporterOption( 'primary' ),
		...getImportersAsImporterOption( 'secondary' ),
	].filter(
		( { value } ) => hasFileImporter( value ) && ! PLATFORMS_IN_SENTENCE.includes( value )
	);

	return (
		<Menu.Root>
			<Menu.Trigger render={ <Button className="other-ways-to-move__more" variant="link" /> }>
				{ children }
				<Icon icon={ chevronDown } size={ 20 } />
			</Menu.Trigger>
			<Menu.Popup>
				{ platforms.map( ( { value, label } ) => (
					<Menu.Item key={ value } onClick={ () => onSelect( value ) }>
						<Menu.ItemLabel>{ label }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			</Menu.Popup>
		</Menu.Root>
	);
};

interface Props {
	onBack?: () => void;
	onMoveSite: ( manualPlatform: ManualPlatform ) => void;
	onImportPosts: ( platform: ImporterPlatform ) => void;
}

export const OtherWaysToMove = ( { onBack, onMoveSite, onImportPosts }: Props ) => {
	const translate = useTranslate();
	const title = translate( 'Other ways to move your site' );

	const importLink = ( platform: ImporterPlatform ) => (
		<Button variant="link" onClick={ () => onImportPosts( platform ) } />
	);

	return (
		<>
			<DocumentHead title={ title } />
			<MigrationStepLayout
				topBar={ <Step.TopBar leftElement={ <Step.BackButton onClick={ onBack } /> } /> }
			>
				<Stack className="other-ways-to-move" direction="column" gap="2xl">
					<Step.Heading text={ title } align="left" />
					<Stack direction="column" gap="md">
						<SummaryButton
							title={ translate( 'Move my existing WordPress site' ) }
							description={ translate(
								'Brings everything, including themes and plugins. Requires installing our migration plugin.'
							) }
							decoration={
								<Icon className="other-ways-to-move__logo is-wordpress" icon={ wordpress } />
							}
							onClick={ () => onMoveSite( 'wordpress' ) }
						/>
						{ config.isEnabled( 'migration/non-wordpress-source' ) && (
							<SummaryButton
								title={ translate( 'Rebuild my site from its web address' ) }
								description={ translate(
									'Recreates the pages and design. Works with Wix, Squarespace, Lovable and more.'
								) }
								decoration={ <Icon className="other-ways-to-move__logo" icon={ layout } /> }
								onClick={ () => onMoveSite( 'static' ) }
							/>
						) }
					</Stack>
					<Stack direction="column" gap="md">
						<Text
							variant="heading-md"
							render={ <h2>{ translate( 'Only need your posts?' ) }</h2> }
						/>
						<Text render={ <p /> }>
							{ translate(
								'Import from {{wordpress}}WordPress{{/wordpress}}, {{medium}}Medium{{/medium}}, {{substack}}Substack{{/substack}} or {{more}}more platforms{{/more}}',
								{
									components: {
										wordpress: importLink( 'wordpress' ),
										medium: importLink( 'medium' ),
										substack: importLink( 'substack' ),
										more: <MorePlatforms onSelect={ onImportPosts } />,
									},
								}
							) }
						</Text>
					</Stack>
				</Stack>
			</MigrationStepLayout>
		</>
	);
};
