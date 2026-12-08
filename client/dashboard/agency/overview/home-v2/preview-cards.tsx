import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card, CardBody } from '../../../components/card';
import Grid from '../../../components/grid';
import { SectionHeader } from '../../../components/section-header';
import { Text } from '../../../components/text';
import PreviewDrawing from './preview-drawings';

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
		<VStack spacing={ 3 } className="a4a-home-preview">
			<SectionHeader level={ 3 } title={ __( 'Once you’re approved' ) } />
			<Grid className="a4a-home-preview__grid" gap="md">
				{ items.map( ( item ) => (
					<Card key={ item.id } className="a4a-home-preview-card">
						<CardBody>
							<PreviewDrawing id={ item.id } />
							<VStack spacing={ 2 }>
								<Text size={ 15 } weight={ 500 } lineHeight="20px">
									{ item.title }
								</Text>
								<Text size={ 13 } lineHeight="20px" variant="muted">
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
