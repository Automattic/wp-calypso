import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card, CardBody } from '../../../components/card';
import Grid from '../../../components/grid';
import { SectionHeader } from '../../../components/section-header';
import { Text } from '../../../components/text';

export interface PreviewItem {
	id: string;
	title: string;
	description: string;
}

/**
 * What approval opens, shown as context rather than steps: no buttons, muted, so an
 * agency under review sees what's coming without anything it can't act on yet.
 */
export default function PreviewCards( { items }: { items: PreviewItem[] } ) {
	return (
		<VStack spacing={ 3 }>
			<SectionHeader level={ 3 } title={ __( 'Once you’re approved' ) } />
			<Grid templateColumns="repeat( auto-fit, minmax( min( 100%, 180px ), 1fr ) )" gap="md">
				{ items.map( ( item ) => (
					<Card key={ item.id } className="a4a-home-preview-card">
						<CardBody>
							<VStack spacing={ 1 }>
								<Text size={ 13 } weight={ 500 } lineHeight="20px" variant="muted">
									{ item.title }
								</Text>
								<Text size={ 12 } lineHeight="16px" variant="muted">
									{ item.description }
								</Text>
							</VStack>
						</CardBody>
					</Card>
				) ) }
			</Grid>
		</VStack>
	);
}
